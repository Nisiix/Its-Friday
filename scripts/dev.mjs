import {spawn} from 'node:child_process';
const preview=process.argv.includes('--preview-test'),test=preview||process.argv.includes('--test');
const children=[];function start(args){const child=spawn(process.execPath,args,{stdio:'inherit',windowsHide:true});children.push(child);child.on('error',()=>stop(1));child.on('exit',code=>stop(code??0));return child;}
function stop(code=0){for(const p of children)p.kill();process.exitCode=code;}
process.on('SIGINT',()=>stop());process.on('SIGTERM',()=>stop());
if(test)start(['tests/server.mjs']);else start(['node_modules/wrangler/bin/wrangler.js','dev','--port','8787']);
start(['node_modules/vite/bin/vite.js',...(preview?['preview','--host','127.0.0.1','--port','5173']:[]),'--config','apps/web/vite.config.ts']);
