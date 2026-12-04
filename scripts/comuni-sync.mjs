import { readFile,writeFile,mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { readSheet } from 'read-excel-file/node';
const source='https://www.istat.it/storage/codici-unita-amministrative/Elenco-comuni-italiani.xlsx';
const response=await fetch(source,{signal:AbortSignal.timeout(60000)});
if(!response.ok)throw Error(`ISTAT ${response.status}`);
const bytes=Buffer.from(await response.arrayBuffer()), rows=await readSheet(bytes);
const normalize=s=>String(s??'').toLowerCase().replace(/\s+/g,' ').trim();
const headerIndex=rows.findIndex(row=>row.some(v=>normalize(v).includes('codice comune formato alfanumerico')));
if(headerIndex<0)throw Error('Intestazioni ISTAT mancanti');
const header=rows[headerIndex].map(normalize), index=(match)=>{const i=header.findIndex(v=>match(v));if(i<0)throw Error('Colonna ISTAT mancante');return i;};
const code=index(v=>v.includes('codice comune formato alfanumerico')),name=index(v=>v==='denominazione in italiano'),alias=index(v=>v.includes('denominazione altra lingua')),region=index(v=>v==='denominazione regione'),province=index(v=>v.includes('sigla automobilistica'));
const items=rows.slice(headerIndex+1).filter(r=>r[code]!==null&&r[name]).map(r=>({code:String(r[code]).padStart(6,'0'),name:String(r[name]),aliases:r[alias]?[String(r[alias])]:[],province:String(r[province]??''),region:String(r[region]??'')}));
if(items.length<5000||items.some(r=>!/^\d{6}$/.test(r.code))||new Set(items.map(r=>r.code)).size!==items.length)throw Error('Dataset ISTAT non valido');
const checksum=createHash('sha256').update(bytes).digest('hex');
let previous=[];try{previous=JSON.parse(await readFile('packages/comuni/comuni.json','utf8')).items;}catch{}
const payload={source,retrievedAt:new Date().toISOString(),checksum,attribution:'ISTAT — Elenco dei comuni italiani',items};
await mkdir('packages/comuni',{recursive:true});await writeFile('packages/comuni/comuni.json',JSON.stringify(payload));
console.log(`${items.length} comuni; aggiunti ${items.filter(n=>!previous.some(p=>p.code===n.code)).length}; rimossi ${previous.filter(p=>!items.some(n=>n.code===p.code)).length}; sha256 ${checksum}`);
