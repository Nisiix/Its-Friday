import{access,writeFile}from'node:fs/promises';import{randomBytes}from'node:crypto';import{spawn}from'node:child_process';
try{await access('.dev.vars');}catch{await writeFile('.dev.vars',`PREVIEW_SIGNING_KEY="${randomBytes(32).toString('base64url')}"\n`,{mode:0o600});console.log('Chiave locale generata in .dev.vars (escluso da Git).');}
const child=spawn(process.execPath,['node_modules/wrangler/bin/wrangler.js','d1','migrations','apply','DB','--local'],{stdio:'inherit',windowsHide:true});child.on('exit',code=>process.exitCode=code??1);
