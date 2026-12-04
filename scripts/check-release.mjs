import {readdir,readFile,stat} from 'node:fs/promises';
const root='apps/web/dist',revision=(await readFile('.build-revision','utf8')).trim();
for(const locale of ['it','en','de','fr','es'])for(const theme of ['light','dark'])for(const file of ['tutorial.mp4','poster.png','captions.vtt','transcript.txt','manifest.json']){
  const path=`${root}/tutorial/${revision}/${locale}/${theme}/${file}`,meta=await stat(path);if(!meta.size||meta.size>25*1024*1024)throw Error(`Asset non valido: ${path}`);
  if(file==='manifest.json'){const m=JSON.parse(await readFile(path,'utf8'));if(m.revision!==revision||m.locale!==locale||m.theme!==theme)throw Error(`Revisione non coerente: ${path}`);}
}
async function check(path){for(const entry of await readdir(path,{withFileTypes:true})){const p=`${path}/${entry.name}`;if(entry.isDirectory())await check(p);else{if(/\.env|\.dev.vars|wrangler|fixtures|CLOUDFLARE-SVILUPPATORE/.test(entry.name))throw Error(`File privato negli asset: ${p}`);if((await stat(p)).size>25*1024*1024)throw Error(`Asset troppo grande: ${p}`);}}}
await check(root);console.log(`Rilascio ${revision}: dieci tutorial e asset verificati.`);
