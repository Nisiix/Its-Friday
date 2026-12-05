import {test} from 'node:test';
import assert from 'node:assert/strict';
import {database} from './sqlite.ts';
import {Repository} from '../../apps/api/src/repository.ts';
import {createHandler} from '../../apps/api/src/http.ts';
import {command,current} from '../../apps/api/src/domain.ts';

test('venue suggestions match normalized names within one town, require membership and keep branches distinct',async()=>{
 const {db}=database(),repo=new Repository(db);
 const identity={sub:'suggest-author',email:'author@example.it',name:'A',emailVerified:true,authoritativeEmail:true};
 const p=await repo.profile(identity),s=await repo.create(p,'Test',false,'suggest-create');
 const next=structuredClone(s);
 next.venues.push(...[
  {id:'branch-one',name:'Caffè Roma',municipalityCode:'058091',municipalityName:'Roma',street:'Via Uno'},
  {id:'branch-two',name:'CAFFE ROMA',municipalityCode:'058091',municipalityName:'Roma',street:'Via Due'},
  {id:'branch-milan',name:'Caffè Roma',municipalityCode:'015146',municipalityName:'Milano',street:'Via Tre'}
 ].map(v=>({...v,delivery:[]})));
 await repo.save(s,next,p.id,'test','suggest-seed','seed',{});
 const handler=createHandler(async r=>r.headers.has('Other')?{...identity,sub:'outsider'}:identity);
 const env={DB:db,APP_ENV:'local',APP_ORIGIN:'http://localhost:5173'} as any;
 const path=`http://localhost:5173/v1/groups/${s.group.id}/venue-suggestions?q=caffe&municipalityCode=058091`;
 const response=await handler(new Request(path),env,{waitUntil:()=>{}}),items=await response.json() as any[];
 assert.equal(response.status,200);assert.equal(items.length,2);
 assert.notEqual(items[0].id,items[1].id);assert.ok(items.every(v=>v.municipalityCode==='058091'&&!('orders'in v)));
 assert.equal((await handler(new Request(path,{headers:{Other:'1'}}),env,{waitUntil:()=>{}})).status,404);
});

test('job migration creates a usable ready-outbox index without changing existing records',()=>{
 const {raw}=database();
 const plan=raw.prepare('EXPLAIN QUERY PLAN SELECT group_id FROM sheet_outbox WHERE due_at<=? AND lease_until<? AND uncertain=0 ORDER BY due_at,group_id LIMIT 3').all(Date.now(),Date.now());
 assert.ok(JSON.stringify(plan).includes('outbox_ready'));
 assert.equal(raw.prepare('SELECT count(*) n FROM mutation_guards').get()!.n,0);
});

test('minimal receipts replay the original acknowledgements after withdrawal and late poll resolution',async()=>{
 const {db,raw}=database(),now=Date.parse('2026-12-04T10:00:00Z'),repo=new Repository(db,String(now));
 const p=await repo.profile({sub:'receipts',email:'r@example.it',name:'R',emailVerified:true,authoritativeEmail:true});
 const s=await repo.create(p,'Receipts',false,'receipts-create');
 const run=async(action:string,key:string,payload:Record<string,unknown>)=>repo.mutate(s.group.id,p.id,action,key,payload,(s,n)=>command(s,p.id,action,payload,n));
 await run('configure','receipt-config',{start:true});
 const state=await repo.load(s.group.id,p.id),venue={name:'Name not duplicated',municipalityCode:'058091',municipalityName:'Roma',delivery:[]};
 const o=await run('order','receipt-order',{turnId:current(state)!.id,venue,mealDate:'2026-12-04',cutoffAt:'2026-12-04T12:00:00Z'}) as any;
 const payload={orderId:o.id,itemsText:'Private dishes',priceCents:950},meal=await run('meal','receipt-meal',payload);
 await run('withdraw','receipt-withdraw',{orderId:o.id});
 const replay=await repo.mutate(s.group.id,p.id,'meal','receipt-meal',payload,()=>assert.fail('replayed command must not execute'));
 assert.deepEqual(replay,meal);
 assert.equal(JSON.stringify(raw.prepare("SELECT result FROM command_receipts WHERE action IN ('order','meal')").all()).includes('Private dishes'),false);
 assert.equal(JSON.stringify(raw.prepare("SELECT result FROM command_receipts WHERE action IN ('order','meal')").all()).includes('Name not duplicated'),false);
 const waiting=await repo.load(s.group.id,p.id),pollPayload={turnId:current(waiting)!.id,options:[venue,{...venue,name:'Two'}],mealDate:'2026-12-04',voteCutoffAt:'2026-12-04T10:30:00Z',cutoffAt:'2026-12-04T12:00:00Z'};
 const poll=await run('poll','receipt-poll',pollPayload) as any;
 const late=new Repository(db,String(now+3*3600000));
 await late.mutate(s.group.id,p.id,'resolve','receipt-resolve',{},(s,n)=>command(s,p.id,'resolve',{pollId:poll.id,optionId:poll.options[0].id,mealDate:'2026-12-05',cutoffAt:'2026-12-05T12:00:00Z'},n));
 assert.deepEqual(await late.mutate(s.group.id,p.id,'poll','receipt-poll',pollPayload,()=>assert.fail('must replay')),poll);
 assert.equal((await late.load(s.group.id)).polls[0].recoveredLate,true);
 assert.equal(JSON.stringify(raw.prepare("SELECT result FROM command_receipts WHERE action='resolve'").get()).includes('Name not duplicated'),false);
});
