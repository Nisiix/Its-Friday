import{spawn}from'node:child_process';import{mkdir,cp,copyFile,readFile,writeFile,stat}from'node:fs/promises';import{resolve}from'node:path';
import{checkAndroid,buildAndroid}from'./android.mjs';
const debug=process.argv.includes('--debug');
async function node(args){await new Promise((ok,no)=>{const child=spawn(process.execPath,args,{stdio:'inherit',windowsHide:true});child.on('error',no);child.on('exit',c=>c?no(Error(`${args[0]}: codice ${c}`)):ok());});}
try{
 const{config}=await checkAndroid(debug);
 if(process.argv.includes('--check')){console.log('Prerequisiti della build unica disponibili.');process.exit(0);}
 await node(['scripts/render-icons.mjs']);
 await node(['scripts/build.mjs']);
 await node(['node_modules/@playwright/test/cli.js','test','--config','playwright.pwa.config.ts']);
 await node(['tutorial/build.mjs']);
 await node(['scripts/check-release.mjs']);
 await node(['node_modules/@playwright/test/cli.js','test','--config','playwright.media.config.ts']);
 const revision=(await readFile('.build-revision','utf8')).trim(),output=resolve(`release/${revision}-android${config.versionCode}${debug?'-debug':''}`);
 await mkdir(output,{recursive:true});
 await node(['node_modules/wrangler/bin/wrangler.js','deploy','--dry-run','--env','production','--outdir',`${output}/worker`]);
 await buildAndroid(debug);
 await cp('apps/web/dist',`${output}/web`,{recursive:true});await mkdir(`${output}/android`,{recursive:true});
 const artifacts=debug?['apk/debug/app-debug.apk']:['bundle/release/app-release.aab','apk/release/app-release.apk'];
 for(const artifact of artifacts){const source=`android/app/build/outputs/${artifact}`;if(!(await stat(source)).size)throw Error('Artefatto Android vuoto');await copyFile(source,`${output}/android/${artifact.split('/').at(-1)}`);}
 await writeFile(`${output}/release.json`,JSON.stringify({revision,android:{applicationId:config.applicationId,versionCode:config.versionCode,versionName:config.versionName,debug,origin:config.origin},web:'web',worker:'worker',artifacts:artifacts.map(p=>'android/'+p.split('/').at(-1))},null,2));
 console.log(`Build web e Android completata: ${output}. Nessuna pubblicazione eseguita.`);
}catch(error){console.error(error.message);process.exitCode=1;}
