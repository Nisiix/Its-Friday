import { ENTITY_KEYS, type EntityKey, type Group, type GroupState, type Identity, type Profile } from '../../../packages/contracts/src/models.ts';
import type { OrderMode } from '../../../packages/contracts/src/index.ts';
import { advance, createState, fail, id, iso, member } from './domain.ts';

export const SQL_NOW = "(CAST(strftime('%s','now') AS INTEGER)*1000+CAST(substr(strftime('%f','now'),4,3) AS INTEGER))";
export const tables: Record<EntityKey, string> = { members:'members', subgroups:'subgroups', invites:'invites', rounds:'rounds', turns:'turns', venues:'venues', orders:'orders', mealRequests:'meal_requests', reviews:'reviews', polls:'polls', pollVotes:'poll_votes' };
const json = JSON.stringify;
export async function digest(value: string) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))].map(n => n.toString(16).padStart(2,'0')).join(''); }
export function canonical(value: unknown): string { if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`; if (value && typeof value === 'object') return `{${Object.entries(value).sort(([a],[b]) => a.localeCompare(b)).map(([k,v]) => `${json(k)}:${canonical(v)}`).join(',')}}`; return json(value) ?? 'null'; }

export class Repository {
  readonly db:D1Database;readonly clockSql:string;private at?:number;
  constructor(db: D1Database, clockSql = SQL_NOW) {this.db=db;this.clockSql=clockSql;}
  /** One clock read per instance (one instance per request). save() still compares the live clock with the deadline in SQL; a lost race clears this so the retry reads the time again. */
  async now(): Promise<number> { return this.at ??= (await this.db.prepare(`SELECT ${this.clockSql} AS now`).first<{now:number}>())!.now; }
  async profile(identity: Identity,initial:Partial<Pick<Profile,'locale'|'theme'>>={}): Promise<Profile> {
    const read=()=>this.db.prepare('SELECT body FROM profiles WHERE google_sub=?').bind(identity.sub).first<{body:string}>(),found=await read();if(found)return JSON.parse(found.body);
    const body: Profile = { id: id(), name: identity.name, email: identity.email, locale: initial.locale??'it', theme: initial.theme??'system', preferences: [], avatarUrl: identity.picture, createdAt: iso(await this.now()) };
    await this.db.prepare('INSERT INTO profiles(id,google_sub,email,body) VALUES(?,?,?,?) ON CONFLICT(google_sub) DO NOTHING').bind(body.id,identity.sub,identity.email,json(body)).run();
    return JSON.parse((await read())!.body);
  }
  async updateProfile(uid: string, patch: Partial<Profile>): Promise<Profile> {
    const row = await this.db.prepare('SELECT body FROM profiles WHERE id=?').bind(uid).first<{body:string}>(); if (!row) fail('NOT_FOUND',404);
    await this.db.prepare('UPDATE profiles SET body=json_patch(body,?) WHERE id=?').bind(json(patch),uid).run();return JSON.parse((await this.db.prepare('SELECT body FROM profiles WHERE id=?').bind(uid).first<{body:string}>())!.body);
  }
  async listGroups(uid: string): Promise<Group[]> { const rows = await this.db.prepare('SELECT g.body,g.revision FROM groups g JOIN members m ON m.group_id=g.id WHERE m.id=? AND m.active=1 ORDER BY json_extract(g.body,\'$.name\')').bind(uid).all<{body:string;revision:number}>(); return rows.results.map(r => ({...JSON.parse(r.body),revision:r.revision})); }
  async create(profile: Profile, name: string, allow: boolean, key: string, mode: OrderMode = 'random', mealDays: number[] = []): Promise<GroupState> {
    const hash=await digest(canonical({name:name.trim(),allow,mode,...(mealDays.length?{mealDays}:{})})),gid = await digest(`${profile.id}:create:${key}`), existing = await this.db.prepare('SELECT id FROM groups WHERE id=?').bind(gid).first();
    if (existing) { const state=await this.load(gid,profile.id);await this.receipt(gid,profile.id,'create',key,hash);return state; }
    const s = createState(profile,name,allow,await this.now(),mode,mode==='admin'?[]:mealDays); s.group.id=gid;
    await this.db.batch([this.db.prepare('INSERT INTO groups(id,revision,body) VALUES(?,0,?)').bind(gid,json(s.group)), this.db.prepare('INSERT INTO members(id,group_id,body) VALUES(?,?,?)').bind(profile.id,gid,json(s.members[0])),this.db.prepare('INSERT INTO command_receipts(group_id,actor_id,action,key,hash,result,created_at) VALUES(?,?,?,?,?,?,?)').bind(gid,profile.id,'create',key,hash,json({groupId:gid}),s.group.createdAt)]); return s;
  }
  // orderIds undefined: full aggregate (writes). Otherwise a read slice: current turn/round/poll/order plus the listed orders, enough for view(), orderDetail() and an advance() that changes nothing.
  async load(gid: string, uid?: string, orderIds?: string[]): Promise<GroupState> {
    if (uid) { const m=await this.db.prepare('SELECT id FROM members WHERE group_id=?1 AND id=?2 AND active=1').bind(gid,uid).first(); if (!m) fail('NOT_FOUND',404); }
    const turn="(SELECT body FROM turns WHERE group_id=g.id AND id=json_extract(g.body,'$.currentTurnId'))",poll=`json_extract(${turn},'$.pollId')`,ids=`(SELECT value FROM json_each(?2) UNION SELECT json_extract(${turn},'$.activeOrderId'))`;
    const last=(t:string)=>`(SELECT id FROM ${t} WHERE group_id=g.id ORDER BY json_extract(body,'$.index') DESC LIMIT 1)`;
    const slice:Record<EntityKey,string>={members:'1',subgroups:'1',invites:'0',venues:'0',rounds:`id IN(json_extract(${turn},'$.roundId'),${last('rounds')})`,turns:`id IN(json_extract(g.body,'$.currentTurnId'),${last('turns')})`,orders:`id IN ${ids}`,mealRequests:`order_id IN ${ids}`,reviews:`order_id IN ${ids}`,polls:`id=${poll} OR id IN(SELECT json_extract(body,'$.pollId') FROM orders WHERE group_id=g.id AND id IN ${ids})`,pollVotes:`json_extract(body,'$.pollId')=${poll}`};
    const aggregate=ENTITY_KEYS.map(k=>`'${k}',json((SELECT json_group_array(json(body)) FROM ${tables[k]} WHERE group_id=g.id AND ${orderIds?slice[k]:'1'}))`).join(',');
    const row=await this.db.prepare(`SELECT g.body,g.revision,json_object(${aggregate}) AS entities FROM groups g WHERE g.id=?1`).bind(...(orderIds?[gid,json(orderIds)]:[gid])).first<{body:string;revision:number;entities:string}>();if(!row)fail('NOT_FOUND',404);
    const state={group:{...JSON.parse(row!.body),revision:row!.revision},...JSON.parse(row!.entities)} as GroupState;
    for (const k of ['rounds','turns','orders','polls'] as const) state[k].sort((a,b)=>('index' in a && 'index' in b ? Number(a.index)-Number(b.index) : String('createdAt' in a?a.createdAt:'id' in a?a.id:'').localeCompare(String('createdAt' in b?b.createdAt:'id' in b?b.id:''))));
    return state;
  }
  /** Read path: a slice when nothing is due, otherwise the full refresh first. */
  async current(gid:string,uid:string,orderIds:string[]=[]):Promise<GroupState>{
    const s=await this.load(gid,uid,orderIds),probe=structuredClone(s);member(s,uid);advance(probe,await this.now());
    if(json(probe)!==json(s)){await this.refreshed(gid,uid);return this.load(gid,uid,orderIds);}return s;
  }
  async importGroup(s:GroupState,uid:string,key:string,payload:unknown):Promise<Group>{
    const gid=await digest(`${uid}:import:${key}`),hash=await digest(canonical(payload));s.group.id=gid;
    const previous=await this.receipt(gid,uid,'import',key,hash);if(previous!==undefined)return (await this.load(gid,uid)).group;
    const statements=[this.db.prepare('INSERT INTO groups(id,revision,body) VALUES(?,0,?)').bind(gid,json(s.group))];
    for(const k of ENTITY_KEYS)if(s[k].length)statements.push(this.db.prepare(`INSERT INTO ${tables[k]}(id,group_id,body) SELECT json_extract(value,'$.id'),?,value FROM json_each(?)`).bind(gid,json(s[k])));
    statements.push(this.db.prepare('INSERT INTO command_receipts(group_id,actor_id,action,key,hash,result,created_at) VALUES(?,?,?,?,?,?,?)').bind(gid,uid,'import',key,hash,json({groupId:gid}),s.group.createdAt));
    statements.push(this.db.prepare('INSERT INTO audit_events(id,group_id,actor_id,action,created_at) VALUES(?,?,?,?,?)').bind(id(),gid,uid,'import',s.group.createdAt));
    try{await this.db.batch(statements);}catch(e){const replay=await this.receipt(gid,uid,'import',key,hash);if(replay===undefined)throw e;}
    return (await this.load(gid,uid)).group;
  }
  async receipt(gid:string,uid:string,action:string,key:string,hash:string): Promise<unknown|undefined> {
    const row=await this.db.prepare('SELECT hash,result FROM command_receipts WHERE group_id=? AND actor_id=? AND action=? AND key=?').bind(gid,uid,action,key).first<{hash:string;result:string}>();
    if (!row) return undefined; if (row.hash!==hash) fail('IDEMPOTENCY_CONFLICT',409);
    const result=JSON.parse(row.result);
    if(!result.$entity)return result; // Existing receipts remain readable after migration.
    const entities:Record<string,string>={order:'orders',meal:'meal_requests',review:'reviews',poll:'polls',resolve:'orders'};
    const table=entities[action];
    if(!table)fail('RECEIPT_UNAVAILABLE',409);
    const entity=await this.db.prepare(`SELECT body FROM ${table} WHERE group_id=? AND id=?`).bind(gid,result.id).first<{body:string}>();
    if(!entity)fail('RECEIPT_UNAVAILABLE',409);
    const body=JSON.parse(entity!.body);
    // Rebuild the original acknowledgement from immutable entity fields, not its later lifecycle state.
    if(action==='meal')body.state='valid';
    if(action==='order'||action==='resolve'){body.state='active';delete body.withdrawnAt;delete body.repaid;}
    if(action==='poll'){
      body.state='open';body.counts=body.options.map(()=>0);body.eligible=result.eligible;
      body.mealDate=result.mealDate;body.cutoffAt=result.cutoffAt;
      delete body.orderId;delete body.resolution;delete body.recoveredLate;
    }
    return body;
  }
  async save(before:GroupState,after:GroupState, uid:string|undefined, action:string, key:string, hash:string, result:unknown, deadline?:string):Promise<void> {
    const gid=before.group.id, guard=id(), rev=before.group.revision;
    const membership=uid ? 'AND EXISTS(SELECT 1 FROM members WHERE group_id=? AND id=? AND active=1)' : '';
    const args:unknown[]=[guard,gid,rev]; if(uid) args.push(gid,uid); args.push(deadline?Date.parse(deadline):Number.MAX_SAFE_INTEGER);
    const statements=[this.db.prepare(`INSERT INTO mutation_guards(id,ok,accepted_at) SELECT ?,CASE WHEN EXISTS(SELECT 1 FROM groups WHERE id=? AND revision=? ${membership}) AND ${this.clockSql}<? THEN 1 ELSE 0 END,strftime('%Y-%m-%dT%H:%M:%fZ',(${this.clockSql})/1000.0,'unixepoch')`).bind(...args)];
    after.group.revision=rev+1;
    statements.push(this.db.prepare('UPDATE groups SET revision=?,body=? WHERE id=?').bind(rev+1,json(after.group),gid));
    for(const k of ENTITY_KEYS){
      const old=new Map((before[k] as Array<{id:string}>).map(v=>[v.id,json(v)])), fresh=after[k] as Array<{id:string}>;
      const changed:Array<{body:{id:string};stamp:boolean}>=[];
      for(const row of fresh){const body=json(row);if(old.get(row.id)!==body)changed.push({body:row,stamp:(k==='mealRequests'||k==='reviews')&&!old.has(row.id)});old.delete(row.id);}
      if(changed.length)statements.push(this.db.prepare(`INSERT INTO ${tables[k]}(id,group_id,body) SELECT json_extract(value,'$.body.id'),?,CASE WHEN json_extract(value,'$.stamp')=1 THEN json_set(json_extract(value,'$.body'),'$.sentAt',(SELECT accepted_at FROM mutation_guards WHERE id=?)) ELSE json_extract(value,'$.body') END FROM json_each(?) WHERE 1 ORDER BY CAST(key AS INTEGER) ON CONFLICT(group_id,id) DO UPDATE SET body=excluded.body`).bind(gid,guard,json(changed)));
      if(old.size)statements.push(this.db.prepare(`DELETE FROM ${tables[k]} WHERE group_id=? AND id IN(SELECT value FROM json_each(?))`).bind(gid,json([...old.keys()])));
    }
    if(uid){
      const entity=result as Record<string,unknown>|null;
      const reference=['order','meal','review','poll','resolve'].includes(action)&&typeof entity?.id==='string';
      const stored=reference?{$entity:1,id:entity!.id,...(action==='poll'?{eligible:entity!.eligible,mealDate:entity!.mealDate,cutoffAt:entity!.cutoffAt}:{})}:result??{};
      const stamp=!reference&&(action==='meal'||action==='review');
      statements.push(this.db.prepare(`INSERT INTO command_receipts(group_id,actor_id,action,key,hash,result,created_at) VALUES(?,?,?,?,?,${stamp?"json_set(?,'$.sentAt',(SELECT accepted_at FROM mutation_guards WHERE id=?))":'?'},(SELECT accepted_at FROM mutation_guards WHERE id=?))`).bind(gid,uid,action,key,hash,json(stored),...(stamp?[guard]:[]),guard));
    }
    statements.push(this.db.prepare('INSERT INTO sheet_outbox(group_id,revision) VALUES(?,?) ON CONFLICT(group_id) DO UPDATE SET revision=excluded.revision,due_at=0').bind(gid,rev+1));
    statements.push(this.db.prepare('INSERT INTO audit_events(id,group_id,actor_id,action,created_at) SELECT ?,?,?,?,accepted_at FROM mutation_guards WHERE id=?').bind(id(),gid,uid??'scheduler',action,guard));
    statements.push(this.db.prepare('DELETE FROM mutation_guards WHERE id=?').bind(guard));
    if(statements.length>45) fail('BATCH_LIMIT',503);
    await this.db.batch(statements);
  }
  async refreshed(gid:string,uid:string):Promise<GroupState>{
    for(let i=0;i<3;i++){ const before=await this.load(gid,uid), after=structuredClone(before); advance(after,await this.now()); if(json(before)===json(after)) return before;
      try{await this.save(before,after,uid,'advance',id(),'auto',{});return after;}catch(e){if(!String(e).includes('CHECK constraint')) throw e;this.at=undefined;}
    }return fail('CONCURRENT_CHANGE',409);
  }
  async mutate(gid:string,uid:string,action:string,key:string,payload:unknown,mutate:(s:GroupState,now:number)=>unknown,deadline?:(s:GroupState)=>string|undefined):Promise<unknown>{
    const hash=await digest(canonical(payload));
    for(let i=0;i<3;i++){const before=await this.refreshed(gid,uid);member(before,uid);const found=await this.receipt(gid,uid,action,key,hash);if(found!==undefined)return found;
      const after=structuredClone(before), result=mutate(after,await this.now());
      try{await this.save(before,after,uid,action,key,hash,result,deadline?.(before));return await this.receipt(gid,uid,action,key,hash);}catch(e){if(!String(e).includes('CHECK constraint')&&!String(e).includes('UNIQUE constraint'))throw e;this.at=undefined;}
    }return fail('CONCURRENT_CHANGE',409);
  }
}
