import type {GroupState,Profile,VenueSnapshot} from '../../../packages/contracts/src/models.ts';
import {validateMealDays,validateMealDate,validatePriceCents,validateReview} from '../../../packages/contracts/src/index.ts';
import {createState,orderMode,fail,id,text,validateVenue} from './domain.ts';

export const BACKUP_MAX_BYTES=1_000_000;
const keys=['members','subgroups','rounds','turns','venues','orders','mealRequests','reviews','polls'] as const;
type Key=typeof keys[number];
type Row=Record<string,any>;
function object(v:unknown):Row{if(!v||typeof v!=='object'||Array.isArray(v))fail('INVALID_BACKUP');return v as Row;}
function integer(v:unknown,min=0){if(!Number.isSafeInteger(v)||Number(v)<min)fail('INVALID_BACKUP');return Number(v);}
function choice<T extends string>(v:unknown,values:readonly T[]):T{if(!values.includes(v as T))fail('INVALID_BACKUP');return v as T;}
function instant(v:unknown):string{if(typeof v!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(v)||!Number.isFinite(Date.parse(v))||Number(v.slice(11,13))>23)fail('INVALID_BACKUP');validateMealDate(v.slice(0,10));return new Date(v).toISOString();}
function boolean(v:unknown){if(typeof v!=='boolean')fail('INVALID_BACKUP');return v;}
function snapshot(raw:unknown):VenueSnapshot{
  const v=object(raw);if(!Array.isArray(v.delivery)||v.delivery.length!==7)fail('INVALID_BACKUP');
  const delivery=v.delivery.map((raw:unknown)=>{const day=object(raw),state=choice(day.state,['known','closed','unknown']);
    if(!Array.isArray(day.intervals)||day.intervals.length>10)fail('INVALID_BACKUP');
    const intervals=day.intervals.map((raw:unknown)=>{const span=object(raw);for(const field of ['from','to'])if(typeof span[field]!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(span[field]))fail('INVALID_BACKUP');return {from:span.from as string,to:span.to as string};});
    if(state!=='known'&&intervals.length)fail('INVALID_BACKUP');return {state,intervals};});
  if(v.postalCode!==undefined&&!/^\d{5}$/.test(v.postalCode))fail('INVALID_BACKUP');
  return validateVenue({name:text(v.name,160),municipalityCode:text(v.municipalityCode,6),municipalityName:text(v.municipalityName),menuUrl:v.menuUrl,delivery,
    street:v.street===undefined?undefined:text(v.street,300),postalCode:v.postalCode,city:v.city===undefined?undefined:text(v.city,160),readAt:v.readAt===undefined?undefined:instant(v.readAt),source:v.source===undefined?undefined:text(v.source,80)});
}

export function exportBackup(s:GroupState,now:number){
  if(keys.reduce((n,k)=>n+s[k].length,0)>2000)fail('BACKUP_TOO_LARGE',413);
  const data={group:s.group,...Object.fromEntries(keys.map(k=>[k,k==='polls'?s.polls.map(({eligible,...p})=>({...p,eligible:[]})):s[k]]))};
  const backup={format:'its-friday-group',version:1,exportedAt:new Date(now).toISOString(),data};
  if(new TextEncoder().encode(JSON.stringify(backup)).length>BACKUP_MAX_BYTES)fail('BACKUP_TOO_LARGE',413);
  return backup;
}

export function importBackup(raw:unknown,profile:Profile,name:string,now:number):GroupState{
  if(new TextEncoder().encode(JSON.stringify(raw)).length>BACKUP_MAX_BYTES)fail('BACKUP_TOO_LARGE',413);
  const backup=object(raw);if(backup.format!=='its-friday-group'||backup.version!==1)fail('INVALID_BACKUP');instant(backup.exportedAt);
  const data=object(backup.data),g=object(data.group),rows={} as Record<Key,Row[]>,maps={} as Record<Key,Map<string,string>>;
  let total=0;
  for(const key of keys){if(!Array.isArray(data[key]))fail('INVALID_BACKUP');total+=data[key].length;if(total>2000)fail('BACKUP_TOO_LARGE',413);
    rows[key]=data[key].map(object);maps[key]=new Map();for(const row of rows[key]){const old=text(row.id,128);if(maps[key].has(old))fail('INVALID_BACKUP');maps[key].set(old,id());}}
  const ref=(key:Key,value:unknown)=>maps[key].get(text(value,128))??fail('INVALID_BACKUP');
  const optional=(key:Key,value:unknown)=>value===undefined?undefined:ref(key,value);
  const mode=(v:unknown)=>choice(v,['user','subgroup']);
  const sequence=(v:unknown,m:'user'|'subgroup')=>{if(!Array.isArray(v)||v.length>2000||new Set(v).size!==v.length)fail('INVALID_BACKUP');return v.map(x=>ref(m==='user'?'members':'subgroups',x));};
  const s=createState(profile,name,boolean(g.allowTurnPass),now,orderMode(g.orderMode),g.mealDays===undefined?[]:validateMealDays(g.mealDays));
  s.group.rotationMode=mode(g.rotationMode);s.group.sequence=sequence(g.sequence,s.group.rotationMode);
  s.subgroups=rows.subgroups.map(r=>({id:ref('subgroups',r.id),name:text(r.name),active:boolean(r.active)}));
  // Imported names are historical attribution, never credentials or automatic membership.
  s.members.push(...rows.members.map(r=>({id:ref('members',r.id),name:text(r.name),role:'member' as const,active:false,historical:true,subgroupId:r.subgroupId==null?null:ref('subgroups',r.subgroupId)})));
  s.rounds=rows.rounds.map(r=>({id:ref('rounds',r.id),index:integer(r.index,1),mode:mode(r.mode),sequence:sequence(r.sequence,mode(r.mode)),startedAt:instant(r.startedAt)}));
  s.turns=rows.turns.map(r=>({id:ref('turns',r.id),roundId:ref('rounds',r.roundId),position:integer(r.position),index:integer(r.index,1),mode:mode(r.mode),assigneeId:ref(r.mode==='user'?'members':'subgroups',r.assigneeId),assigneeName:text(r.assigneeName),status:(s=>s==='passed'||s==='skipped'?s:'completed' as const)(choice(r.status,['waiting','polling','collecting','completed','passed','skipped'])),revision:0,openedAt:instant(r.openedAt),endedAt:r.endedAt===undefined?new Date(now).toISOString():instant(r.endedAt),activeOrderId:optional('orders',r.activeOrderId),pollId:optional('polls',r.pollId),passedBy:optional('members',r.passedBy),...(r.mealDate===undefined?{}:{mealDate:validateMealDate(r.mealDate)})}));
  if(new Set(s.turns.map(t=>t.index)).size!==s.turns.length)fail('INVALID_BACKUP');
  s.venues=rows.venues.map(r=>({...snapshot(r),id:ref('venues',r.id)}));
  s.orders=rows.orders.map(r=>({id:ref('orders',r.id),turnId:ref('turns',r.turnId),venueId:ref('venues',r.venueId),venue:snapshot(r.venue),authorId:ref('members',r.authorId),authorName:text(r.authorName),assigneeName:text(r.assigneeName),mode:mode(r.mode),mealDate:validateMealDate(r.mealDate),cutoffAt:instant(r.cutoffAt),state:choice(r.state,['active','withdrawn']),createdAt:instant(r.createdAt),withdrawnAt:r.withdrawnAt===undefined?undefined:instant(r.withdrawnAt),pollId:optional('polls',r.pollId),...(r.payment?.mode==='one'?{payment:{mode:'one' as const,payerId:ref('members',r.payment.payerId),payerName:text(r.payment.payerName)}}:{}),imported:true}));
  s.mealRequests=rows.mealRequests.map(r=>({id:ref('mealRequests',r.id),orderId:ref('orders',r.orderId),authorId:ref('members',r.authorId),authorName:text(r.authorName),itemsText:text(r.itemsText,1000),priceCents:validatePriceCents(r.priceCents),state:choice(r.state,['valid','cancelled']),sentAt:instant(r.sentAt)}));
  s.reviews=rows.reviews.map(r=>({id:ref('reviews',r.id),orderId:ref('orders',r.orderId),authorId:ref('members',r.authorId),authorName:text(r.authorName),...validateReview(r.stars,r.note),sentAt:instant(r.sentAt)}));
  s.polls=rows.polls.map(r=>{
    if(!Array.isArray(r.options)||r.options.length<2||r.options.length>3||!Array.isArray(r.counts)||r.counts.length!==r.options.length)fail('INVALID_BACKUP');
    const original=choice(r.state,['open','decision','resolved','cancelled']);
    return {id:ref('polls',r.id),turnId:ref('turns',r.turnId),authorId:ref('members',r.authorId),options:r.options.map((o:unknown)=>({id:id(),venue:snapshot(object(o).venue)})),eligible:[],subgroupId:r.subgroupId==null?null:ref('subgroups',r.subgroupId),voteCutoffAt:instant(r.voteCutoffAt),cutoffAt:instant(r.cutoffAt),mealDate:validateMealDate(r.mealDate),state:original==='open'||original==='decision'?'cancelled' as const:original,counts:r.counts.map((v:unknown)=>integer(v)),createdAt:instant(r.createdAt),orderId:optional('orders',r.orderId),recoveredLate:r.recoveredLate===undefined?undefined:boolean(r.recoveredLate),resolution:original==='open'||original==='decision'?'backup_import':r.resolution===undefined?undefined:text(r.resolution,80)};
  });
  for(const order of s.orders)validatePriceCents(s.mealRequests.filter(r=>r.orderId===order.id&&r.state==='valid').reduce((n,r)=>n+r.priceCents,0));
  s.rounds.sort((a,b)=>a.index-b.index);s.turns.sort((a,b)=>a.index-b.index);
  return s;
}
