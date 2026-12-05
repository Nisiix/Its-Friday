import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { fileURLToPath } from 'node:url';
import { readFileSync,copyFileSync,mkdirSync } from 'node:fs';
const root=fileURLToPath(new URL('.',import.meta.url));
mkdirSync(new URL('./public',import.meta.url),{recursive:true});copyFileSync(new URL('../../packages/comuni/comuni.json',import.meta.url),new URL('./public/comuni.json',import.meta.url));copyFileSync(new URL('../../packages/comuni/coordinate.json',import.meta.url),new URL('./public/comuni-coordinate.json',import.meta.url));
let revision='local';try{revision=readFileSync(new URL('../../.build-revision',import.meta.url),'utf8').trim();}catch{}
export default defineConfig({root,base:'/',plugins:[vue()],define:{__BUILD_REVISION__:JSON.stringify(revision)},build:{outDir:'dist',emptyOutDir:true},server:{host:'127.0.0.1',port:5173,strictPort:true,proxy:{'/v1':'http://127.0.0.1:8787'}}});
