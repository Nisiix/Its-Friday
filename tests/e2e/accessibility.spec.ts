import {test,expect} from '@playwright/test';
import {login,setTheme} from './helpers.ts';

test.beforeEach(async({request})=>{
 await request.post('http://127.0.0.1:8787/__fixture/reset');
 await request.post('http://127.0.0.1:8787/__fixture/prepare');
});

test('theme text and control boundaries keep sufficient contrast in both themes',async({page})=>{
 await login(page);await page.locator('.dock').getByRole('link',{name:'Impostazioni',exact:true}).click();
 for(const theme of ['light','dark']){
  await setTheme(page,theme as 'light'|'dark');
  const ratios=await page.evaluate(()=>{
   const style=getComputedStyle(document.documentElement);
   const luminance=(color:string)=>{const raw=color.trim().replace('#',''),hex=raw.length===3?[...raw].map(c=>c+c).join(''):raw;const rgb=[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;};
   const ratio=(a:string,b:string)=>{const x=luminance(style.getPropertyValue(a)),y=luminance(style.getPropertyValue(b));return(Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
   return {text:['--bg','--surface','--soft','--tile','--mint','--butter'].flatMap(bg=>['--text','--muted','--link','--error','--positive'].map(fg=>({fg,bg,value:ratio(fg,bg)}))),button:ratio('--accent-ink','--accent'),dock:ratio('--dock-dim','--dock'),borders:['--bg','--surface','--soft'].map(bg=>({bg,value:ratio('--border',bg)}))};
  });
  for(const item of ratios.text)expect(item.value,`${theme} ${item.fg}/${item.bg}`).toBeGreaterThanOrEqual(4.5);
  expect(ratios.button).toBeGreaterThanOrEqual(4.5);expect(ratios.dock,`${theme} menu`).toBeGreaterThanOrEqual(4.5);
  for(const item of ratios.borders)expect(item.value,`${theme} border/${item.bg}`).toBeGreaterThanOrEqual(3);
 }
});

test('help and settings reflow at large text sizes without horizontal page scroll',async({page})=>{
 await page.setViewportSize({width:640,height:900});await login(page);
 await page.evaluate(()=>document.documentElement.style.fontSize='32px');
 for(const name of ['Impostazioni','Aiuto','Gruppo']){
  await page.locator('.dock').getByRole('link',{name,exact:true}).click();
  await expect(page.locator('main h1').first()).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 }
 await page.screenshot({path:test.info().outputPath('large-text.png'),fullPage:true});
});
