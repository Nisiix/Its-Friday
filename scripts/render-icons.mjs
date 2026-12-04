import{chromium}from'@playwright/test';import{readFile,mkdir}from'node:fs/promises';
const root='apps/web/public/icons';await mkdir(root,{recursive:true});const svg=await readFile(`${root}/icon.svg`,'utf8'),browser=await chromium.launch();
try{const page=await browser.newPage();for(const n of [180,192,512]){await page.setViewportSize({width:n,height:n});await page.setContent(`<style>html,body{margin:0}svg{display:block;width:${n}px;height:${n}px}</style>${svg}`);await page.screenshot({path:`${root}/icon-${n}.png`});}}finally{await browser.close();}
