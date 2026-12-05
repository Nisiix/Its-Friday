import {chromium,expect} from '@playwright/test';
import {mkdir,readFile,writeFile,copyFile,stat} from 'node:fs/promises';
import {spawn} from 'node:child_process';import{resolve}from'node:path';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';import{existsSync}from'node:fs';
import {catalogues} from '../packages/contracts/src/catalogues.ts';
import {signPreview} from '../apps/api/src/preview.ts';
const require=createRequire(import.meta.url),revision=(await readFile('.build-revision','utf8')).trim();
const ffmpeg=require('@ffmpeg-installer/ffmpeg').path,ffprobe=require('@ffprobe-installer/ffprobe').path;
const children=[],jobs=[];let browser;
const headless=chromium.executablePath().replace(/chromium-(\d+)[\\/]chrome-win64[\\/]chrome\.exe$/,'chromium_headless_shell-$1/chrome-headless-shell-win64/chrome-headless-shell.exe');
const renderBrowser=process.env.HYPERFRAMES_BROWSER_PATH??(existsSync(headless)?headless:chromium.executablePath());
function child(args,options={}){return spawn(process.execPath,args,{stdio:'inherit',windowsHide:true,...options});}
async function ready(url){for(let i=0;i<100;i++){try{const r=await fetch(url);if(r.ok)return;}catch{}await new Promise(r=>setTimeout(r,200));}throw Error(`Server non pronto: ${url}`);}
async function fixture(path,data={}){return(await fetch(`http://127.0.0.1:8787/__fixture/${path}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})).json();}
const escape=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
try{
 children.push(child(['tests/server.mjs']),child(['node_modules/vite/bin/vite.js','preview','--config','apps/web/vite.config.ts','--host','127.0.0.1','--port','5173']));await ready('http://127.0.0.1:8787/v1/health');await ready('http://127.0.0.1:5173');
 browser=await chromium.launch();
 for(const locale of ['it','en','de','fr','es'])for(const theme of ['light','dark']){
  console.log(`Tutorial ${locale}/${theme}`);await fixture('reset');const fixed=Date.parse('2026-12-04T10:00:00Z');await fixture('time',{now:fixed});const seeded=await fixture('prepare');
  const context=await browser.newContext({locale,viewport:{width:1280,height:900},colorScheme:theme});const page=await context.newPage();await page.clock.install({time:new Date(fixed)});await page.addInitScript(({locale,theme})=>{localStorage.setItem('friday-language',locale);localStorage.setItem('friday-theme',theme);},{locale,theme});
  await page.route('https://accounts.google.com/gsi/client',route=>route.fulfill({contentType:'application/javascript',body:"window.google={accounts:{id:{initialize(o){window.cb=o.callback},renderButton(el){let b=document.createElement('button');b.textContent='Google';b.onclick=()=>window.cb({credential:'fixture-a'});el.append(b)}}}};"}));
  const data={name:'Pizzeria Pepe Nero',menuUrl:'https://www.justeat.it/restaurants-pizzeria-pepe-nero-roma/menu',street:"Via Sant'Elpidio a Mare 64",postalCode:'00132',city:'Roma',delivery:Array.from({length:7},()=>({state:'known',intervals:[{from:'11:00',to:'14:30'},{from:'18:30',to:'21:30'}]})),readAt:new Date(fixed).toISOString()};
  const receipt=await signPreview(data,seeded.a,'fixture-signing-key-not-valid-outside-tests');await page.route('**/v1/groups/*/venue-preview',route=>route.fulfill({json:{status:'partial',data,receipt}}));
  const c=catalogues[locale],out=resolve(`apps/web/dist/tutorial/${revision}/${locale}/${theme}`),composition=resolve(`tutorial/.generated/${locale}-${theme}`);await mkdir(out,{recursive:true});await mkdir(composition,{recursive:true});
  const shot=async n=>{await page.evaluate(()=>document.fonts.ready);await page.screenshot({animations:'disabled',path:`${composition}/scene-${n}.png`});};
  await page.goto('http://127.0.0.1:5173/#/accedi');await page.getByRole('button',{name:'Google',exact:true}).click();await page.getByRole('button',{name:c.choose,exact:true}).waitFor();await shot(0);
  await page.getByRole('button',{name:c.choose,exact:true}).click();await page.getByRole('combobox',{name:c.town,exact:true}).fill('Roma');await page.getByRole('option',{name:/^Roma \(RM\)/}).click();await page.getByLabel(c.menu,{exact:true}).fill(data.menuUrl);await page.getByLabel(c.venueName,{exact:true}).click();await page.getByText("Via Sant'Elpidio a Mare 64, 00132 Roma",{exact:true}).waitFor();await page.getByLabel(c.venueName,{exact:true}).fill(data.name);await page.getByLabel(c.mealDate,{exact:true}).fill('2026-12-04');await page.getByLabel(c.deadline,{exact:true}).fill('2026-12-04T12:30');await page.locator('dialog').evaluate(el=>el.scrollTop=el.scrollHeight);await shot(1);await page.getByRole('button',{name:c.publish,exact:true}).click();await page.getByRole('link',{name:c.sendMeal,exact:true}).click();await page.getByLabel(c.items,{exact:true}).fill('Margherita e acqua');await page.getByLabel(c.price,{exact:true}).fill('9,50');await page.getByRole('button',{name:c.sendMeal,exact:true}).click();await page.getByRole('heading',{name:c.mealSent,exact:true}).waitFor();await shot(2);
  await page.getByLabel(c.note,{exact:true}).fill(c.step3body);await page.getByRole('button',{name:c.sendReview,exact:true}).click();await page.getByText(c.step3body,{exact:true}).first().waitFor();await shot(3);await page.getByRole('link',{name:c.mine,exact:true}).click();await page.getByText(c.step3body,{exact:true}).waitFor();await shot(4);await context.close();
  const starts=[0,8,18,30,38],durations=[8,10,12,8,7],captions=[c.step1,c.choose,c.yourMeal,c.review,c.mine];
  await copyFile(`${composition}/scene-0.png`,`${out}/poster.png`);await copyFile(resolve('node_modules/hyperframes/dist/vendor/npm/gsap@3.14.2/dist/gsap.min.js'),`${composition}/gsap.min.js`);
  const html=`<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><script src="gsap.min.js"></script><style>*{box-sizing:border-box}html,body{margin:0;width:1280px;height:960px;overflow:hidden;background:${theme==='dark'?'#17191c':'#fdfdfb'};font:24px sans-serif}.scene{position:absolute;inset:0;opacity:0}.scene img{width:1280px;height:900px;object-fit:contain;object-position:top}.caption{position:absolute;bottom:0;left:0;right:0;height:60px;background:#ff8000;color:#27231f;display:grid;place-items:center;font-weight:bold}</style></head><body><div id="root" data-composition-id="main" data-start="0" data-duration="45" data-width="1280" data-height="960">${captions.map((caption,i)=>`<section class="scene clip" id="scene${i}" data-start="${starts[i]}" data-duration="${durations[i]}" data-track-index="${i}"><img src="scene-${i}.png" alt=""><div class="caption">${escape(caption)}</div></section>`).join('')}</div><script>window.__timelines=window.__timelines||{};const tl=gsap.timeline({paused:true});${starts.map((start,i)=>`tl.set('#scene${i}',{opacity:1},${start}).set('#scene${i}',{opacity:0},${start+durations[i]});`).join('')}window.__timelines.main=tl;tl.seek(0);</script></body></html>`;
  await writeFile(`${composition}/index.html`,html);
  const hh=s=>`00:${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}.000`;await writeFile(`${out}/captions.vtt`,`WEBVTT\n\n${captions.map((c,i)=>`${i+1}\n${hh(starts[i])} --> ${hh(starts[i]+durations[i])}\n${c}\n`).join('\n')}`);await writeFile(`${out}/transcript.txt`,captions.map((c,i)=>`${starts[i]}–${starts[i]+durations[i]}s: ${c}`).join('\n'));
  const hash=createHash('sha256');hash.update(html);for(let n=0;n<5;n++)hash.update(await readFile(`${composition}/scene-${n}.png`));jobs.push({out,composition,locale,theme,captureHash:hash.digest('hex')});
 }
 await browser.close();browser=undefined;
 for(const {out,composition,locale,theme,captureHash} of jobs){
  try{const previous=JSON.parse(await readFile(`${out}/manifest.json`,'utf8'));if(previous.revision===revision&&previous.captureHash===captureHash&&(await stat(`${out}/tutorial.mp4`)).size>0){console.log(`Tutorial ${locale}/${theme}: render già verificato per le stesse catture`);continue;}}catch{}
  for(let attempt=0;;attempt++){
  const code=await new Promise((resolveRun,reject)=>{const p=child([resolve('node_modules/hyperframes/bin/hyperframes.mjs'),'render','--output',`${out}/tutorial.mp4`,'--fps','15','--workers','1','--crf','25','--low-memory-mode','--no-browser-gpu','--no-page-side-compositing'],{cwd:composition,env:{...process.env,HYPERFRAMES_FFMPEG_PATH:ffmpeg,HYPERFRAMES_FFPROBE_PATH:ffprobe,HYPERFRAMES_BROWSER_PATH:renderBrowser}});p.on('exit',resolveRun);p.on('error',reject);});
  if(code===0)break;
  if(process.platform!=='win32'||typeof code!=='number'||(code>>>0)<0x80000000||attempt>0)throw Error(`HyperFrames ${locale}/${theme}: ${code}`);
  console.warn(`Crash nativo del renderer ${locale}/${theme}: nuovo tentativo singolo`);
  }
  const probe=spawn(ffprobe,['-v','error','-show_entries','format=duration','-of','json',`${out}/tutorial.mp4`],{windowsHide:true});let info='';for await(const chunk of probe.stdout)info+=chunk;const duration=Number(JSON.parse(info).format.duration);if(Math.abs(duration-45)>1||(await stat(`${out}/tutorial.mp4`)).size>25*1024*1024)throw Error('Tutorial non valido');await writeFile(`${out}/manifest.json`,JSON.stringify({revision,locale,theme,duration,captureHash}));
 }
}finally{await browser?.close();for(const p of children)p.kill();}
