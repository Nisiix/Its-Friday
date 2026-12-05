import type { Env } from './env.ts';
import type { GroupState, Identity, Profile, VenueSnapshot } from '../../../packages/contracts/src/models.ts';
import { DomainError, LOCALES, normalizeSearch } from '../../../packages/contracts/src/index.ts';
import { advance, command, creator, fail, orderMode, id, member, orderDetail, safeUrl, text, view } from './domain.ts';
import { canonical, digest, Repository, SQL_NOW } from './repository.ts';
import { identity as googleIdentity, limited, verifyLoginNonce } from './auth.ts';
import { beginVerification, connection, link, syncOne } from './sheets.ts';
import municipalities from '../../../packages/comuni/comuni.json' with {type:'json'};
import {BACKUP_MAX_BYTES,exportBackup,importBackup} from './backup.ts';
import {addPersonal,deletePersonal,summary,updatePersonal,validatePersonal} from './personal.ts';

const communes=new Map(municipalities.items.map(c=>[c.code,c]));
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
async function body(request:Request,limit=64000):Promise<Record<string,unknown>>{if(request.method==='GET'||request.method==='DELETE')return {};if(Number(request.headers.get('Content-Length')??0)>limit)fail('BODY_TOO_LARGE',413);let raw='',size=0;const reader=request.body?.getReader(),decoder=new TextDecoder();if(reader){try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>limit)fail('BODY_TOO_LARGE',413);raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();}finally{await reader.cancel();}}try{const p=JSON.parse(raw||'{}');if(!p||Array.isArray(p)||typeof p!=='object')fail('INVALID_INPUT');return p;}catch{return fail('INVALID_INPUT');}}
function key(request:Request):string{const k=request.headers.get('Idempotency-Key');if(!k||!/^[a-zA-Z0-9_-]{8,128}$/.test(k))fail('IDEMPOTENCY_REQUIRED');return k!;}
export function commandDeadline(s:GroupState,action:string,p:Record<string,unknown>):string|undefined{
  if(action==='meal'||action==='withdraw')return s.orders.find(o=>o.id===p.orderId)?.cutoffAt;
  if(action==='vote')return s.polls.find(v=>v.id===p.pollId)?.voteCutoffAt;
  if(action==='cancelPoll'){const poll=s.polls.find(v=>v.id===p.pollId);return poll?.state==='open'?poll.voteCutoffAt:undefined;}
  if(action==='resolve')return String(p.cutoffAt??s.polls.find(v=>v.id===p.pollId)?.cutoffAt);
  if(action==='poll')return String(p.voteCutoffAt);
  if(action==='order')return String(p.cutoffAt);
}
type HistoryRow={id:string;mealDate:string;name:string;municipality:string;state:string;reviews:number;mine:number};
const HISTORY_PAGE=30;
/** History page: light rows for filter/sort, full details only for the page. Cursor = last row's sort key, so new orders do not shift pages. */
export async function history(repo:Repository,gid:string,uid:string,params:URLSearchParams,size=HISTORY_PAGE){
  const mine=params.get('mine')==='1',q=normalizeSearch(params.get('q')??''),sort=({most:'most',mostReviews:'most',fewest:'fewest',fewestReviews:'fewest'} as Record<string,string>)[params.get('sort')??'']??'recent';
  const sign=sort==='most'?-1:sort==='fewest'?1:0,cmp=(a:{reviews:number;mealDate:string;id:string},b:typeof a)=>sign*(a.reviews-b.reviews)||b.mealDate.localeCompare(a.mealDate)||b.id.localeCompare(a.id);
  let after:{reviews:number;mealDate:string;id:string}|undefined;const raw=params.get('cursor');
  if(raw){try{const [reviews,mealDate,id]=JSON.parse(atob(raw.replace(/-/g,'+').replace(/_/g,'/')));if(typeof reviews!=='number'||typeof mealDate!=='string'||typeof id!=='string')throw 0;after={reviews,mealDate,id};}catch{fail('INVALID_CURSOR');}}
  const rows=(await repo.db.prepare("SELECT o.id,json_extract(o.body,'$.mealDate') AS mealDate,json_extract(o.body,'$.venue.name') AS name,json_extract(o.body,'$.venue.municipalityName') AS municipality,json_extract(o.body,'$.state') AS state,(SELECT count(*) FROM reviews r WHERE r.group_id=o.group_id AND r.order_id=o.id) AS reviews,EXISTS(SELECT 1 FROM reviews r WHERE r.group_id=o.group_id AND r.order_id=o.id AND json_extract(r.body,'$.authorId')=?2) AS mine FROM orders o WHERE o.group_id=?1").bind(gid,uid).all<HistoryRow>()).results;
  const list=rows.filter(r=>(mine?r.mine:r.state==='active')&&normalizeSearch(`${r.name} ${r.municipality}`).includes(q)&&(!after||cmp(r,after)>0)).sort(cmp),page=list.slice(0,size);
  const s=await repo.current(gid,uid,page.map(r=>r.id)),now=await repo.now(),last=page.at(-1);
  return {items:page.flatMap(r=>s.orders.filter(o=>o.id===r.id).map(o=>orderDetail(s,o,uid,now))),nextCursor:list.length>size&&last?btoa(JSON.stringify([last.reviews,last.mealDate,last.id])).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''):null};
}
export function createHandler(verify:typeof googleIdentity=googleIdentity,clockSql:()=>string=()=>SQL_NOW){
  return async function handle(request:Request,env:Env,ctx:Pick<ExecutionContext,'waitUntil'>):Promise<Response>{
    const requestId=id(),started=Date.now();let responseStatus=503;
    const respond=(value:unknown,status=200)=>{responseStatus=status;return json(value,status);};const url=new URL(request.url),path=url.pathname.replace(/\/$/,'');
    try{
      if(!path.startsWith('/v1')){const response=await env.ASSETS.fetch(request);responseStatus=response.status;return response;}
      const origin=request.headers.get('Origin');if(origin&&origin!==env.APP_ORIGIN&&!(env.APP_ENV==='local'&&origin==='http://localhost:5173'))fail('ORIGIN_NOT_ALLOWED',403);
      if(request.method==='OPTIONS'){responseStatus=204;return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':origin??env.APP_ORIGIN,'Access-Control-Allow-Headers':'Authorization,Content-Type,Idempotency-Key','Access-Control-Allow-Methods':'GET,POST,PATCH,PUT,DELETE,OPTIONS',Vary:'Origin'}});}
      if(path==='/v1/health')return respond({ok:true});
      if(path==='/v1/public-config')return respond({googleClientId:env.GOOGLE_CLIENT_ID,privacyController:env.PRIVACY_CONTROLLER??'',privacyContact:env.PRIVACY_CONTACT??'',privacyPolicy:env.PRIVACY_POLICY??''});
      if(path==='/v1/auth/challenge'&&request.method==='POST'){
        await limited(env,`auth:${request.headers.get('CF-Connecting-IP')??'local'}`,20);const nonce=id();await env.DB.prepare('INSERT INTO auth_challenges(hash,expires_at) VALUES(?,?)').bind(await digest(nonce),Date.now()+300000).run();return respond({nonce});
      }
      const auth=await verify(request,env),repo=new Repository(env.DB,clockSql()),p=await body(request,path==='/v1/groups/import'?BACKUP_MAX_BYTES+10000:64000),profile=await repo.profile(auth,{locale:LOCALES.includes(p.initialLocale as never)?p.initialLocale as Profile['locale']:undefined,theme:['system','light','dark'].includes(String(p.initialTheme))?p.initialTheme as Profile['theme']:undefined}),uid=profile.id;
      await limited(env,`api:${uid}`,180);
      if(path==='/v1/session/google'&&request.method==='POST'){if(verify===googleIdentity)await verifyLoginNonce(request,env,p.nonce);const updated=await repo.updateProfile(uid,{avatarUrl:auth.picture??'',name:auth.name});return respond({profile:updated,groups:await repo.listGroups(uid)});}
      if(path==='/v1/me')return respond({profile,groups:await repo.listGroups(uid)});
      if(path==='/v1/me/orders'){if(request.method==='GET')return respond(await summary(env.DB,uid,url.searchParams));if(request.method==='POST')return respond(await addPersonal(env.DB,uid,key(request),validatePersonal(p,communes)),201);}
      const personal=path.match(/^\/v1\/me\/orders\/([^/]+)$/);if(personal&&request.method==='PUT')return respond(await updatePersonal(env.DB,uid,personal[1],validatePersonal(p,communes)));if(personal&&request.method==='DELETE'){await deletePersonal(env.DB,uid,personal[1]);return respond({ok:true});}
      if(path==='/v1/me/profile'){
        if(request.method==='GET')return respond(profile);
        if(request.method==='PATCH'){
          const patch:Partial<Profile>={};if(p.locale!==undefined){if(!LOCALES.includes(p.locale as never))fail('INVALID_INPUT');patch.locale=p.locale as Profile['locale'];}
          if(p.theme!==undefined){if(!['system','light','dark'].includes(String(p.theme)))fail('INVALID_INPUT');patch.theme=p.theme as Profile['theme'];}
          if(p.preferences!==undefined){if(!Array.isArray(p.preferences)||p.preferences.length>6||p.preferences.some(x=>!['pizza','sandwich','asian','sushi','poke','other'].includes(x)))fail('INVALID_INPUT');patch.preferences=[...new Set(p.preferences)] as string[];}
          return respond(await repo.updateProfile(uid,patch));
        }
      }
      if(path==='/v1/groups'&&request.method==='POST'){const state=await repo.create(profile,text(p.name),p.allowTurnPass===true,key(request),orderMode(p.orderMode));return respond(state.group,201);}
      if(path==='/v1/groups/import'&&request.method==='POST'){
        const state=importBackup(p.backup,profile,text(p.name),await repo.now());
        return respond(await repo.importGroup(state,uid,key(request),p),201);
      }
      if(path==='/v1/invites/redeem'&&request.method==='POST'){
        key(request);if(!auth.authoritativeEmail)fail('EMAIL_VERIFICATION_REQUIRED',403);
        const hash=await digest(text(p.token,150)),found=await env.DB.prepare('SELECT group_id FROM invites WHERE hash=?').bind(hash).first<{group_id:string}>();if(!found)fail('INVITE_INVALID',404);
        const before=await repo.load(found!.group_id),invite=before.invites.find(i=>i.hash===hash)!;if(invite.email!==auth.email.toLowerCase()||Date.parse(invite.expiresAt)<=await repo.now())fail('INVITE_INVALID',403);
        if(invite.redeemedBy){if(invite.redeemedBy===uid)return respond({groupId:before.group.id});fail('INVITE_USED',409);}
        const after=structuredClone(before);after.invites.find(i=>i.hash===hash)!.redeemedBy=uid;const m=after.members.find(m=>m.id===uid);if(m)m.active=true;else after.members.push({id:uid,name:profile.name,role:'member',subgroupId:null,active:true});
        try{await repo.save(before,after,undefined,'redeem',key(request),hash,{groupId:before.group.id});}catch{return fail('CONCURRENT_CHANGE',409);}return respond({groupId:before.group.id});
      }
      const match=path.match(/^\/v1\/groups\/([a-zA-Z0-9_-]+)(.*)$/);if(!match)fail('NOT_FOUND',404);
      const gid=match![1],tail=match![2];
      if(request.method==='GET'){
        if(tail===''||tail==='/turn'){const s=await repo.current(gid,uid),now=await repo.now(),f=(await env.DB.prepare("SELECT EXISTS(SELECT 1 FROM orders WHERE group_id=?1) AS o,EXISTS(SELECT 1 FROM meal_requests WHERE group_id=?1 AND json_extract(body,'$.authorId')=?2) AS m,EXISTS(SELECT 1 FROM reviews WHERE group_id=?1 AND json_extract(body,'$.authorId')=?2) AS r").bind(gid,uid).first<{o:number;m:number;r:number}>())!;return respond({...view(s,uid,now),progress:{orders:!!f.o,mealRequest:!!f.m,review:!!f.r}});}
        if(tail==='/orders')return respond(await history(repo,gid,uid,url.searchParams));
        const one=tail.match(/^\/orders\/([^/]+)$/);if(one){const s=await repo.current(gid,uid,[one[1]]),o=s.orders.find(o=>o.id===one[1])??fail('NOT_FOUND',404);return respond(orderDetail(s,o,uid,await repo.now()));}
      }
      const s=await repo.refreshed(gid,uid);member(s,uid);const now=await repo.now();
      if(request.method==='GET'){
        if(tail==='/venue-suggestions'){
          const q=normalizeSearch(url.searchParams.get('q')??''),town=url.searchParams.get('municipalityCode');
          if(q.length<2||!/^\d{6}$/.test(town??''))return respond([]);
          return respond(s.venues.filter(v=>v.municipalityCode===town&&normalizeSearch(v.name).includes(q)).sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id)).slice(0,12));
        }
        if(tail==='/backup'){creator(s,uid);return respond(exportBackup(s,now));}
        if(tail==='/me/reviews')return respond(s.reviews.filter(r=>r.authorId===uid).map(r=>({...r,order:s.orders.find(o=>o.id===r.orderId)})).sort((a,b)=>b.order!.mealDate.localeCompare(a.order!.mealDate)));
        const venues=tail.match(/^\/venues(?:\/([^/]+))?$/);if(venues){const all=s.venues.filter(v=>!venues[1]||v.id===venues[1]).map(v=>{const orders=s.orders.filter(o=>o.venueId===v.id&&o.state==='active'),reviews=s.reviews.filter(r=>orders.some(o=>o.id===r.orderId));return {...v,orders:orders.map(o=>orderDetail(s,o,uid,now)),orderCount:orders.length,reviewCount:reviews.length,average:reviews.length?reviews.reduce((n,r)=>n+r.stars,0)/reviews.length:null};});if(venues[1]&&!all.length)fail('NOT_FOUND',404);return respond(venues[1]?all[0]:all);}
        if(tail==='/workspace'){creator(s,uid);return respond({connection:await connection(env,gid),serviceEmail:env.GOOGLE_SERVICE_ACCOUNT_JSON?JSON.parse(env.GOOGLE_SERVICE_ACCOUNT_JSON).client_email:null,syncEnabled:env.SHEETS_SYNC_ENABLED==='true'});}
        const poll=tail.match(/^\/polls\/([^/]+)$/);if(poll){const v=view(s,uid,now).poll;if(v?.id===poll[1])return respond(v);const history=s.polls.find(v=>v.id===poll[1]);if(!history)fail('NOT_FOUND',404);const {eligible:_,...safe}=history!;return respond(safe);}
      }
      const operationKey=key(request);
      if(tail==='/workspace/verify'&&request.method==='POST')return respond(await beginVerification(env,s,uid,auth,p));
      if(tail==='/workspace'&&request.method==='PUT')return respond(await link(env,s,uid,auth,p));
      if(tail==='/workspace/retry'&&request.method==='POST'){creator(s,uid);const r=await env.DB.prepare('SELECT uncertain,lease_until FROM sheet_outbox WHERE group_id=?').bind(gid).first<{uncertain:number;lease_until:number}>();if(r?.uncertain)fail('SHEETS_UNCERTAIN',409);await env.DB.prepare('UPDATE sheet_outbox SET due_at=0,lease=NULL,lease_until=0 WHERE group_id=? AND lease_until<?').bind(gid,Date.now()).run();ctx.waitUntil(syncOne(env,gid));return respond({pending:true});}
      let action='',payload={...p};
      if(tail===''&&request.method==='PATCH')action='configure';
      if(tail==='/subgroups'&&request.method==='POST')action='subgroup';
      const sub=tail.match(/^\/(subgroups|members)\/([^/]+)$/);if(sub&&request.method==='PATCH'){action=sub[1]==='subgroups'?'subgroup':'member';payload.id=sub[2];}
      if(tail==='/invites'&&request.method==='POST'){if(!env.PREVIEW_SIGNING_KEY)fail('PREVIEW_NOT_CONFIGURED',503);const hmac=await crypto.subtle.importKey('raw',new TextEncoder().encode(env.PREVIEW_SIGNING_KEY),{name:'HMAC',hash:'SHA-256'},false,['sign']);const token=Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',hmac,new TextEncoder().encode(`${gid}:${uid}:${operationKey}`)))).map(n=>n.toString(16).padStart(2,'0')).join('');payload.hash=await digest(token);action='invite';const result=await repo.mutate(gid,uid,action,operationKey,p,(s,n)=>command(s,uid,action,payload,n));return respond({...result as object,token},201);}
      const turn=tail.match(/^\/turns\/([^/]+)\/(orders|pass|polls)$/);if(turn&&request.method==='POST'){action=turn[2]==='orders'?'order':turn[2]==='polls'?'poll':'pass';payload.turnId=turn[1];}
      const ord=tail.match(/^\/orders\/([^/]+)(?:\/(meal-requests|reviews))?$/);if(ord){payload.orderId=ord[1];if(request.method==='DELETE'&&!ord[2])action='withdraw';if(request.method==='POST'&&ord[2])action=ord[2]==='reviews'?'review':'meal';}
      const poll=tail.match(/^\/polls\/([^/]+)(?:\/(votes|resolve))?$/);if(poll){payload.pollId=poll[1];if(request.method==='DELETE')action='cancelPoll';if(request.method==='POST')action=poll[2]==='votes'?'vote':poll[2]==='resolve'?'resolve':'';}
      if(!action)fail('NOT_FOUND',404);
      const replay=await repo.receipt(gid,uid,action,operationKey,await digest(canonical(p)));if(replay!==undefined)return respond(replay,['order','meal','review','poll'].includes(action)?201:200);
      const venue=async(raw:unknown)=>{const v=raw as Record<string,unknown>;if(!v||typeof v!=='object')fail('INVALID_INPUT');const c=communes.get(String(v.municipalityCode));if(!c)fail('INVALID_MUNICIPALITY');const u=safeUrl(v.menuUrl);if(!u)fail('MENU_LINK_REQUIRED');const previous=v.reuseVenueId?s.venues.find(x=>x.id===v.reuseVenueId&&x.municipalityCode===c!.code&&x.menuUrl===u):undefined;if(v.reuseVenueId&&!previous)fail('INVALID_VENUE');const merged={...previous};if(merged.city&&normalizeSearch(merged.city)!==normalizeSearch(c!.name)&&v.branchVerified!==true)fail('BRANCH_CONFIRMATION_REQUIRED');return {...merged,name:text(v.name,160),menuUrl:u,municipalityCode:c!.code,municipalityName:c!.name,reuseVenueId:previous?.id};};
      if(action==='order')payload.venue=await venue(p.venue);
      if(action==='poll'){if(!Array.isArray(p.options)||p.options.length<2||p.options.length>3)fail('POLL_OPTIONS_REQUIRED');payload.options=await Promise.all((p.options as unknown[]).map(venue));}
      const result=await repo.mutate(gid,uid,action,operationKey,p,(s,n)=>command(s,uid,action,payload,n),s=>commandDeadline(s,action,payload));
      return respond(result,['order','meal','review','poll'].includes(action)?201:200);
    }catch(error){const domain=error instanceof DomainError;return respond({error:{code:domain?error.code:'SERVICE_UNAVAILABLE',requestId}},domain?error.status:503);}
    finally{console.log(JSON.stringify({requestId,durationMs:Date.now()-started,status:responseStatus,method:['GET','POST','PATCH','PUT','DELETE','OPTIONS'].includes(request.method)?request.method:'OTHER',endpoint:path.startsWith('/v1/groups')?'groups':path.startsWith('/v1/invites')?'invites':path.startsWith('/v1/auth')||path==='/v1/session/google'?'auth':path.startsWith('/v1/me')?'profile':path.startsWith('/v1')?'public':'assets'}));}
  };
}
export async function scheduled(env:Env){
  const repo=new Repository(env.DB),rows=await env.DB.prepare("SELECT DISTINCT t.group_id FROM turns t WHERE json_extract(t.body,'$.status') IN ('waiting','polling','collecting') AND ((json_extract(t.body,'$.status')='collecting' AND EXISTS(SELECT 1 FROM orders o WHERE o.group_id=t.group_id AND o.id=json_extract(t.body,'$.activeOrderId') AND julianday(json_extract(o.body,'$.cutoffAt'))<=julianday('now'))) OR (json_extract(t.body,'$.status')='polling' AND EXISTS(SELECT 1 FROM polls p WHERE p.group_id=t.group_id AND p.id=json_extract(t.body,'$.pollId') AND json_extract(p.body,'$.state')='open' AND julianday(json_extract(p.body,'$.voteCutoffAt'))<=julianday('now')))) LIMIT 12").all<{group_id:string}>();
  for(const row of rows.results){try{const before=await repo.load(row.group_id),after=structuredClone(before);advance(after,await repo.now());if(JSON.stringify(before)!==JSON.stringify(after))await repo.save(before,after,undefined,'advance',id(),'auto',{});}catch{/* Next request or scheduled run safely retries. */}}
  const due=await env.DB.prepare('SELECT group_id FROM sheet_outbox WHERE due_at<=? AND lease_until<? AND uncertain=0 ORDER BY due_at,group_id LIMIT 3').bind(Date.now(),Date.now()).all<{group_id:string}>();for(const r of due.results)await syncOne(env,r.group_id);
  await env.DB.batch([env.DB.prepare('DELETE FROM auth_challenges WHERE expires_at<?').bind(Date.now()),env.DB.prepare('DELETE FROM rate_limits WHERE window<?').bind(Math.floor(Date.now()/60000)-1440)]);
}
