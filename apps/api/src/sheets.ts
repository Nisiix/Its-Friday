import { importPKCS8, SignJWT } from 'jose';
import type { GroupState, Identity } from '../../../packages/contracts/src/models.ts';
import type { Env } from './env.ts';
import { creator, fail, id, text } from './domain.ts';
import { digest, Repository } from './repository.ts';
interface Account {client_email:string;private_key:string}
interface Connection {spreadsheetId:string;title:string;domain:string;revision:number;state:string;lastRevision:number;lastSync?:string;error?:string}
const sheets=['Ordini','Richieste di ordine','Recensioni','Sondaggio corrente','Storico sondaggi','_ItsFriday'];
async function assertManagedFile(env:Env,sid:string,gid:string,titles:string[]){
  if(!titles.some(t=>sheets.includes(t)&&t!=='_ItsFriday'))return;
  const marker=await googleFetch(env,`spreadsheets/${sid}/values/${encodeURIComponent('_ItsFriday!A2:C2')}`);
  if(!marker.ok)fail('SHEETS_FILE_IN_USE',422);
  const data=await marker.json() as {values?:unknown[][]};
  if(data.values?.[0]?.[0]!==gid||data.values?.[0]?.[2]!==1&&data.values?.[0]?.[2]!=='1')fail('SHEETS_FILE_IN_USE',422);
}
let cached:{email:string;token:string;expires:number}|undefined;
function account(env:Env):Account{try{const a=JSON.parse(env.GOOGLE_SERVICE_ACCOUNT_JSON??'{}');if(!a.client_email||!a.private_key)fail('SHEETS_NOT_CONFIGURED',503);return a;}catch{return fail('SHEETS_NOT_CONFIGURED',503);}}
export async function googleFetch(env:Env,path:string,init:RequestInit={},drive=false):Promise<Response>{
  const a=account(env);
  if(!cached||cached.email!==a.client_email||cached.expires<Date.now()){
    const key=await importPKCS8(a.private_key,'RS256');
    const assertion=await new SignJWT({scope:'https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive.metadata.readonly'}).setProtectedHeader({alg:'RS256'}).setIssuer(a.client_email).setAudience('https://oauth2.googleapis.com/token').setIssuedAt().setExpirationTime('1h').sign(key);
    const response=await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion}),signal:AbortSignal.timeout(10000)});
    const data=await response.json() as {access_token?:string};if(!response.ok||!data.access_token)fail('SHEETS_ACCESS',503);
    cached={email:a.client_email,token:data.access_token!,expires:Date.now()+3300000};
  }
  return fetch(`${drive?'https://www.googleapis.com/drive/v3/':'https://sheets.googleapis.com/v4/'}${path}`,{...init,headers:{Authorization:`Bearer ${cached.token}`,'Content-Type':'application/json',...init.headers},signal:init.signal??AbortSignal.timeout(15000)});
}
export function spreadsheetId(value:unknown):string{const raw=text(value,300);const match=raw.match(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);const result=match?.[1]??raw;if(!/^[a-zA-Z0-9_-]{20,150}$/.test(result))fail('INVALID_SPREADSHEET');return result;}
async function fileCheck(env:Env,sid:string,domain:string,identity:Identity){
  if(identity.hd?.toLowerCase()!==domain.toLowerCase())fail('WORKSPACE_NOT_VERIFIED',403);
  let allowed:Array<{domain:string;driveIds:string[];folderIds:string[]}>;try{allowed=JSON.parse(env.WORKSPACE_DESTINATIONS??'[]');}catch{return fail('SHEETS_NOT_CONFIGURED',503);}
  const policy=allowed.find(a=>a.domain.toLowerCase()===domain.toLowerCase());if(!policy)fail('DESTINATION_NOT_ALLOWED',403);
  const response=await googleFetch(env,`files/${sid}?supportsAllDrives=true&fields=id,name,mimeType,driveId,parents,owners(emailAddress),capabilities(canEdit)`,{},true);
  if(!response.ok)fail('SHEETS_ACCESS',422);
  const file=await response.json() as {name:string;mimeType:string;driveId?:string;parents?:string[];owners?:Array<{emailAddress:string}>;capabilities?:{canEdit:boolean}};
  if(file.mimeType!=='application/vnd.google-apps.spreadsheet'||!file.capabilities?.canEdit)fail('SHEETS_ACCESS',422);
  if(file.driveId ? !policy!.driveIds.includes(file.driveId) : !file.parents?.some(v=>policy!.folderIds.includes(v))||!file.owners?.some(o=>o.emailAddress.toLowerCase().endsWith(`@${domain}`)))fail('DESTINATION_NOT_ALLOWED',403);
  return file;
}
export async function connection(env:Env,gid:string):Promise<Connection|null>{const r=await env.DB.prepare('SELECT c.body,o.revision,o.uncertain,o.error FROM sheet_connections c LEFT JOIN sheet_outbox o ON o.group_id=c.group_id WHERE c.group_id=?').bind(gid).first<{body:string;revision:number;uncertain:number;error:string|null}>();if(!r)return null;const c=JSON.parse(r.body) as Connection;return {...c,state:r.uncertain?'uncertain':r.error?'error':r.revision>c.lastRevision?'pending':c.state,error:r.error??undefined};}
export async function beginVerification(env:Env,s:GroupState,uid:string,identity:Identity,p:Record<string,unknown>){
  creator(s,uid);const sid=spreadsheetId(p.spreadsheet),domain=text(p.domain,253).toLowerCase();const file=await fileCheck(env,sid,domain,identity);
  if(await env.DB.prepare('SELECT group_id FROM sheet_connections WHERE spreadsheet_id=? AND group_id<>?').bind(sid,s.group.id).first())fail('FILE_ALREADY_LINKED',409);
  const code=id(),vid=id();
  const body={sid,domain,title:file.name,hash:await digest(code),expires:Date.now()+600000,groupRevision:s.group.revision};
  await env.DB.prepare('INSERT INTO sheet_verifications(id,group_id,actor_id,body) VALUES(?,?,?,?)').bind(vid,s.group.id,uid,JSON.stringify(body)).run();
  return {verificationId:vid,code,cell:'_ItsFriday!A1',serviceEmail:account(env).client_email,title:file.name,expiresAt:new Date(body.expires).toISOString()};
}
export async function link(env:Env,s:GroupState,uid:string,identity:Identity,p:Record<string,unknown>){
  creator(s,uid);const row=await env.DB.prepare('SELECT body FROM sheet_verifications WHERE id=? AND group_id=? AND actor_id=?').bind(String(p.verificationId),s.group.id,uid).first<{body:string}>();if(!row)fail('VERIFICATION_EXPIRED',409);
  const v=JSON.parse(row!.body);if(v.expires<Date.now())fail('VERIFICATION_EXPIRED',409);await fileCheck(env,v.sid,v.domain,identity);
  const proof=await googleFetch(env,`spreadsheets/${v.sid}/values/${encodeURIComponent('_ItsFriday!A1')}`);
  if(!proof.ok)fail('PROOF_REQUIRED',422);const data=await proof.json() as {values?:string[][]};if(await digest(data.values?.[0]?.[0]??'')!==v.hash)fail('PROOF_REQUIRED',422);
  const metadata=await googleFetch(env,`spreadsheets/${v.sid}?fields=sheets(properties(title))`);if(!metadata.ok)fail('SHEETS_ACCESS',422);
  await assertManagedFile(env,v.sid,s.group.id,(await metadata.json() as {sheets:Array<{properties:{title:string}}>}).sheets.map(s=>s.properties.title));
  const write=await googleFetch(env,`spreadsheets/${v.sid}/values/${encodeURIComponent('_ItsFriday!B1')}?valueInputOption=RAW`,{method:'PUT',body:JSON.stringify({values:[['ItsFriday verified']]})});if(!write.ok)fail('SHEETS_ACCESS',422);
  const prev=await connection(env,s.group.id);if(prev&&p.expectedRevision!==prev.revision)fail('CONCURRENT_CHANGE',409);
  const activeJob=await env.DB.prepare('SELECT uncertain,lease_until FROM sheet_outbox WHERE group_id=?').bind(s.group.id).first<{uncertain:number;lease_until:number}>();if(prev?.spreadsheetId===v.sid&&activeJob&&(activeJob.uncertain||activeJob.lease_until>Date.now()))fail('SHEETS_BUSY',409);
  const next:Connection={spreadsheetId:v.sid,title:v.title,domain:v.domain,revision:(prev?.revision??0)+1,state:'pending',lastRevision:-1};
  const guard=id();await env.DB.batch([
    env.DB.prepare('INSERT INTO mutation_guards(id,ok,accepted_at) SELECT ?,CASE WHEN EXISTS(SELECT 1 FROM groups WHERE id=? AND revision=?) AND EXISTS(SELECT 1 FROM sheet_verifications WHERE id=?) AND COALESCE((SELECT revision FROM sheet_connections WHERE group_id=?),0)=? THEN 1 ELSE 0 END,?').bind(guard,s.group.id,s.group.revision,String(p.verificationId),s.group.id,prev?.revision??0,new Date().toISOString()),
    env.DB.prepare('INSERT INTO sheet_connections(group_id,spreadsheet_id,revision,body) VALUES(?,?,?,?) ON CONFLICT(group_id) DO UPDATE SET spreadsheet_id=excluded.spreadsheet_id,revision=excluded.revision,body=excluded.body').bind(s.group.id,v.sid,next.revision,JSON.stringify(next)),
    env.DB.prepare('DELETE FROM sheet_verifications WHERE id=?').bind(String(p.verificationId)),
    env.DB.prepare('INSERT INTO sheet_outbox(group_id,revision) VALUES(?,?) ON CONFLICT(group_id) DO UPDATE SET revision=excluded.revision,due_at=0,uncertain=0,lease=NULL,lease_until=0').bind(s.group.id,s.group.revision),
    env.DB.prepare('DELETE FROM mutation_guards WHERE id=?').bind(guard)
  ]);return next;
}
const cell=(v:unknown)=>({userEnteredValue:typeof v==='number'?{numberValue:v}:{stringValue:String(v??'')}});
export function projection(s:GroupState):Record<string,unknown[][]>{
  const orders=new Map(s.orders.map(o=>[o.id,o]));const polls=s.polls;const latest=polls.find(p=>p.id===s.turns.find(t=>t.id===s.group.currentTurnId)?.pollId)??polls.at(-1);
  return {
    Ordini:[['ID ordine','ID gruppo','Data pranzo','Locale','Comune','Menu','Scelto da','Turno','Scadenza UTC','Stato'],...s.orders.map(o=>[o.id,s.group.id,o.mealDate,o.venue.name,o.venue.municipalityName,o.venue.menuUrl,o.authorName,o.assigneeName,o.cutoffAt,o.state])],
    'Richieste di ordine':[['ID richiesta','ID gruppo','ID ordine','Data pranzo','Locale','ID utente','Nome','Cosa ordina','Prezzo','Stato','Data invio'],...s.mealRequests.map(r=>[r.id,s.group.id,r.orderId,orders.get(r.orderId)?.mealDate,orders.get(r.orderId)?.venue.name,r.authorId,r.authorName,r.itemsText,r.priceCents/100,r.state,r.sentAt])],
    Recensioni:[['ID recensione','ID ordine','Locale','Autore','Stelle','Nota','Data','Scelta ritirata'],...s.reviews.map(r=>[r.id,r.orderId,orders.get(r.orderId)?.venue.name,r.authorName,r.stars,r.note,r.sentAt,orders.get(r.orderId)?.state==='withdrawn'?'Sì':''])],
    'Sondaggio corrente':[['ID sondaggio','Locale','Voti','Stato','ID votante'],...(latest?latest.options.map((o,i)=>[latest.id,o.venue.name,latest.counts[i],latest.state,'']):[]),...s.pollVotes.filter(v=>v.pollId===latest?.id).map(v=>[v.pollId,v.optionId,'','',v.authorId])],
    'Storico sondaggi':[['ID sondaggio','Alternativa 1','Alternativa 2','Alternativa 3','Conteggi','Esito','ID ordine'],...polls.filter(p=>!['open','decision'].includes(p.state)).map(p=>[p.id,...Array.from({length:3},(_,i)=>p.options[i]?.venue.name??''),JSON.stringify(p.counts),p.resolution??p.state,p.orderId])],
    _ItsFriday:[['groupId','revision','schema'],[s.group.id,s.group.revision,1]]
  };
}
export async function syncOne(env:Env,gid:string){
  if(env.SHEETS_SYNC_ENABLED!=='true')return;const c=await connection(env,gid);if(!c)return;
  const lease=id(),now=Date.now();const row=await env.DB.prepare('UPDATE sheet_outbox SET lease=?,lease_until=? WHERE group_id=? AND lease_until<? AND due_at<=? AND uncertain=0 RETURNING revision').bind(lease,now+240000,gid,now,now).first<{revision:number}>();if(!row)return;
  let writing=false;
  try{
    const state=await new Repository(env.DB).load(gid), data=projection(state);
    const meta=await googleFetch(env,`spreadsheets/${c.spreadsheetId}?fields=sheets(properties(sheetId,title,gridProperties))`);if(!meta.ok)throw Error(meta.status===403||meta.status===404?'SHEETS_ACCESS':'SHEETS_RETRY');
    const existing=(await meta.json() as {sheets:Array<{properties:{sheetId:number;title:string;gridProperties:{rowCount:number;columnCount:number}}}>}).sheets;
    await assertManagedFile(env,c.spreadsheetId,gid,existing.map(s=>s.properties.title));
    const requests:unknown[]=[];let nextId=Math.max(0,...existing.map(s=>s.properties.sheetId))+1;
    for(const name of sheets){const found=existing.find(s=>s.properties.title===name)?.properties,sheetId=found?.sheetId??nextId++,rows=data[name],n=Math.max(100,rows.length+20),columns=Math.max(...rows.map(r=>r.length));
      if(!found)requests.push({addSheet:{properties:{sheetId,title:name,gridProperties:{rowCount:n,columnCount:columns,frozenRowCount:1}}}});
      else if(found.gridProperties.rowCount<n||found.gridProperties.columnCount<columns)requests.push({updateSheetProperties:{properties:{sheetId,gridProperties:{rowCount:Math.max(n,found.gridProperties.rowCount),columnCount:Math.max(columns,found.gridProperties.columnCount)}},fields:'gridProperties.rowCount,gridProperties.columnCount'}});
      requests.push({updateCells:{range:{sheetId},fields:'userEnteredValue'}});
      requests.push({updateCells:{start:{sheetId,rowIndex:0,columnIndex:0},rows:rows.map(r=>({values:r.map(cell)})),fields:'userEnteredValue'}});
      if(name==='Richieste di ordine')requests.push({repeatCell:{range:{sheetId,startRowIndex:1,startColumnIndex:8,endColumnIndex:9},cell:{userEnteredFormat:{numberFormat:{type:'CURRENCY',pattern:'€ #,##0.00'}}},fields:'userEnteredFormat.numberFormat'}});
    }
    const still=await env.DB.prepare('SELECT lease FROM sheet_outbox WHERE group_id=? AND lease=? AND lease_until>?').bind(gid,lease,Date.now()).first();const active=await connection(env,gid);if(!still||active?.revision!==c.revision)return;
    // Persist uncertainty before network: a crash cannot silently start a second writer.
    await env.DB.prepare('UPDATE sheet_outbox SET uncertain=1 WHERE group_id=? AND lease=?').bind(gid,lease).run();
    writing=true;const result=await googleFetch(env,`spreadsheets/${c.spreadsheetId}:batchUpdate`,{method:'POST',body:JSON.stringify({requests}),signal:AbortSignal.timeout(190000)});if(!result.ok){if([400,401,403,404,429].includes(result.status))writing=false;throw Error(result.status===403?'SHEETS_ACCESS':'SHEETS_RETRY');}
    const updated={...c,state:'updated',lastRevision:state.group.revision,lastSync:new Date().toISOString(),error:undefined};
    await env.DB.batch([
      env.DB.prepare('UPDATE sheet_connections SET body=? WHERE group_id=? AND revision=?').bind(JSON.stringify(updated),gid,c.revision),
      env.DB.prepare('UPDATE sheet_outbox SET uncertain=0,lease=NULL,lease_until=0,attempts=0,error=NULL,due_at=CASE WHEN revision=? THEN ? ELSE 0 END WHERE group_id=? AND lease=?').bind(state.group.revision,Date.now()+86400000,gid,lease)
    ]);
  }catch(e){const code=e instanceof Error?e.message:'SHEETS_RETRY';await env.DB.prepare('UPDATE sheet_outbox SET attempts=attempts+1,error=?,due_at=?,lease_until=?,uncertain=? WHERE group_id=? AND lease=?').bind(['SHEETS_ACCESS','SHEETS_RETRY'].includes(code)?code:'SHEETS_UNCERTAIN',Date.now()+300000,writing?Date.now()+240000:0,writing?1:0,gid,lease).run();}
}
