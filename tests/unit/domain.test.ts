import assert from 'node:assert/strict';import {test} from 'node:test';
import {advance,command,createState,current,view} from '../../apps/api/src/domain.ts';
import type {Profile} from '../../packages/contracts/src/models.ts';
const start=Date.parse('2026-12-07T10:00:00Z');
export const profile=(id='a'):Profile=>({id,name:id.toUpperCase(),email:`${id}@example.it`,locale:'it',theme:'system',preferences:[],createdAt:new Date(start).toISOString()});
export const venue={name:'Pepe Nero',municipalityCode:'058091',municipalityName:'Roma',delivery:Array.from({length:7},()=>({state:'unknown' as const,intervals:[]}))};
function state(){const s=createState(profile(),'Milano',false,start);s.members.push({...s.members[0],id:'b',name:'B',role:'member'},{...s.members[0],id:'c',name:'C',role:'member'});command(s,'a','configure',{sequence:['a','b','c'],start:true},start);return s;}
function publish(s:ReturnType<typeof state>,uid='a',cutoff='2026-12-07T11:00:00Z'){return command(s,uid,'order',{turnId:current(s)!.id,venue,mealDate:'2026-12-08',cutoffAt:cutoff},start) as any;}

test('poll rejects repeated restaurants, including renamed copies of the same menu',()=>{
 const s=state(),payload={turnId:current(s)!.id,options:[venue,{...venue,name:'Pepe Néro'}, {...venue,name:'Tre'}],voteCutoffAt:'2026-12-07T10:30:00Z',cutoffAt:'2026-12-07T11:00:00Z',mealDate:'2026-12-08'};
 assert.throws(()=>command(s,'a','poll',payload,start),{message:'DISTINCT_OPTIONS_REQUIRED'});
 payload.options=[{...venue,menuUrl:'https://www.justeat.it/restaurants-pizza/menu'},{...venue,name:'Nome diverso',menuUrl:'https://www.justeat.it/restaurants-pizza/menu'},{...venue,name:'Tre'}] as any;
 assert.throws(()=>command(s,'a','poll',payload,start),{message:'DISTINCT_OPTIONS_REQUIRED'});
 assert.equal(s.polls.length,0);
});
test('creator cannot be removed or demoted and can cancel an orphaned poll without selecting its winner',()=>{
 const s=state();command(s,'a','member',{id:'b',role:'admin'},start);
 assert.throws(()=>command(s,'b','member',{id:'a',active:false},start),{message:'OWNERSHIP_TRANSFER_REQUIRED'});
 assert.throws(()=>command(s,'b','member',{id:'a',role:'member'},start),{message:'OWNERSHIP_TRANSFER_REQUIRED'});
 command(s,'a','pass',{turnId:current(s)!.id,revision:0},start);
 const p=command(s,'b','poll',{turnId:current(s)!.id,options:[venue,{...venue,name:'Due'},{...venue,name:'Tre'}],voteCutoffAt:'2026-12-07T10:30:00Z',cutoffAt:'2026-12-07T11:00:00Z',mealDate:'2026-12-08'},start) as any;
 assert.throws(()=>command(s,'a','cancelPoll',{pollId:p.id},start),{message:'FORBIDDEN'});
 command(s,'a','member',{id:'b',active:false},start);
 assert.throws(()=>command(s,'a','resolve',{pollId:p.id,optionId:p.options[0].id},start+1800001),{message:'FORBIDDEN'});
 command(s,'a','cancelPoll',{pollId:p.id},start+1800001);
 assert.equal(s.orders.length,0);assert.equal(p.state,'cancelled');assert.equal(current(s)?.assigneeId,'c');
});
test('poll accepts two or three alternatives, rejects other sizes and resolves a two-option vote',()=>{
 const payload={turnId:current(state())!.id,voteCutoffAt:'2026-12-07T10:30:00Z',cutoffAt:'2026-12-07T11:00:00Z',mealDate:'2026-12-08'};
 for(const count of [0,1,4]){const s=state();assert.throws(()=>command(s,'a','poll',{...payload,turnId:current(s)!.id,options:Array.from({length:count},(_,i)=>({...venue,name:String(i)}))},start),{message:'POLL_OPTIONS_REQUIRED'});}
 const s=state(),p=command(s,'a','poll',{...payload,turnId:current(s)!.id,options:[venue,{...venue,name:'Due'}]},start) as any;
 assert.deepEqual(p.counts,[0,0]);command(s,'b','vote',{pollId:p.id,optionId:p.options[1].id},start);advance(s,start+1800000);assert.equal(s.orders[0].venue.name,'Due');
});
test('A → B → C; inactivity never consumes a waiting position',()=>{const s=state();publish(s);advance(s,Date.parse('2026-12-07T11:00:00Z'));assert.equal(current(s)?.assigneeId,'b');advance(s,start+10*86400000);assert.equal(current(s)?.assigneeId,'b');});
test('only assigned person publishes; membership and review permissions are independent',()=>{const s=state();assert.throws(()=>publish(s,'b'),{message:'FORBIDDEN'});const o=publish(s);command(s,'b','meal',{orderId:o.id,itemsText:'Calzone',priceCents:800},start+1);assert.equal(view(s,'a',start).currentOrder!.participantCount,1);assert.equal(view(s,'a',start).currentOrder!.myMealRequest,null);assert.deepEqual(view(s,'a',start).currentOrder!.mealRequests!.map(m=>[m.authorName,m.itemsText,m.priceCents]),[[s.members.find(m=>m.id==='b')!.name,'Calzone',800]]);assert.equal(view(s,'b',start).currentOrder!.mealRequests,undefined);assert.throws(()=>command(s,'b','meal',{orderId:o.id,itemsText:'Pizza',priceCents:1},start+2),{message:'MEAL_REQUEST_ALREADY_EXISTS'});command(s,'c','review',{orderId:o.id,stars:5,note:'Buono'},start+86400000);assert.equal(s.reviews.length,1);});
test('withdraw cancels meals, preserves reviews, rejects stale withdrawals',()=>{const s=state();const o=publish(s,'a','2026-12-08T12:00:00Z');command(s,'a','meal',{orderId:o.id,itemsText:'Pizza',priceCents:950},start);command(s,'a','review',{orderId:o.id,stars:4,note:'Bene'},start+86400000);command(s,'a','withdraw',{orderId:o.id},start+86400000+1);assert.equal(s.mealRequests[0].state,'cancelled');assert.equal(s.reviews[0].orderId,o.id);const other=publish(s);assert.notEqual(other.id,o.id);assert.throws(()=>command(s,'a','withdraw',{orderId:o.id},start),{message:'COLLECTION_CLOSED'});});
test('after the cutoff a meal request cannot be sent and the order cannot be withdrawn',()=>{const s=state(),cutoff='2026-12-08T12:00:00Z',o=publish(s,'a',cutoff),late=Date.parse(cutoff);command(s,'a','meal',{orderId:o.id,itemsText:'Pizza',priceCents:950},late-1);assert.throws(()=>command(s,'b','meal',{orderId:o.id,itemsText:'Pasta',priceCents:800},late),{message:'COLLECTION_CLOSED'});assert.throws(()=>command(s,'a','withdraw',{orderId:o.id},late),{message:'COLLECTION_CLOSED'});assert.equal(s.mealRequests[0].state,'valid');});
test('voluntary pass works without creator override; stale turn and single assignee rejected',()=>{const s=state(),t=current(s)!;command(s,'a','pass',{turnId:t.id,revision:t.revision},start);assert.equal(current(s)?.assigneeId,'b');assert.throws(()=>command(s,'a','pass',{turnId:current(s)!.id,revision:0},start),{message:'FORBIDDEN'});assert.throws(()=>command(s,'a','pass',{turnId:t.id,revision:0},start),{message:'STALE_TURN'});const single=createState(profile(),'One',false,start);command(single,'a','configure',{start:true},start);assert.throws(()=>command(single,'a','pass',{turnId:current(single)!.id,revision:0},start),{message:'TURN_NOT_PASSABLE'});});
test('changes freeze until next round and excluded assignees are skipped',()=>{const s=state();command(s,'a','configure',{sequence:['c','b','a']},start);command(s,'a','pass',{turnId:current(s)!.id,revision:0},start);assert.equal(current(s)?.assigneeId,'b');command(s,'a','member',{id:'b',active:false},start);assert.equal(current(s)?.assigneeId,'c');command(s,'c','pass',{turnId:current(s)!.id,revision:0},start);assert.equal(current(s)?.assigneeId,'c');});
test('poll unique winner creates one order even when recovery is late',()=>{const s=state();const p=command(s,'a','poll',{turnId:current(s)!.id,options:[venue,{...venue,name:'Due'},{...venue,name:'Tre'}],voteCutoffAt:'2026-12-07T10:30:00Z',cutoffAt:'2026-12-07T11:00:00Z',mealDate:'2026-12-08'},start) as any;command(s,'b','vote',{pollId:p.id,optionId:p.options[1].id},start+1);advance(s,start+7200000);advance(s,start+7200001);assert.equal(s.orders.length,1);assert.equal(s.orders[0].venue.name,'Due');assert.equal(current(s)?.assigneeId,'b');assert.equal(s.mealRequests.length,0);});
test('poll tie author chooses among tied leaders; zero vote author chooses any',()=>{const s=state();const p=command(s,'a','poll',{turnId:current(s)!.id,options:[venue,{...venue,name:'Due'},{...venue,name:'Tre'}],voteCutoffAt:'2026-12-07T10:30:00Z',cutoffAt:'2026-12-07T11:00:00Z',mealDate:'2026-12-08'},start) as any;command(s,'a','vote',{pollId:p.id,optionId:p.options[0].id},start);command(s,'b','vote',{pollId:p.id,optionId:p.options[1].id},start);advance(s,start+1800000);assert.equal(p.state,'decision');assert.throws(()=>command(s,'b','resolve',{pollId:p.id,optionId:p.options[0].id},start+1800001),{message:'FORBIDDEN'});assert.throws(()=>command(s,'a','resolve',{pollId:p.id,optionId:p.options[2].id},start+1800001),{message:'INVALID_OPTION'});command(s,'a','resolve',{pollId:p.id,optionId:p.options[1].id},start+1800001);assert.equal(s.orders[0].venue.name,'Due');});
test('admin order mode: only the creator chooses the venue, others still add meals and reviews',()=>{
 const s=createState(profile(),'Milano',false,start,'admin');s.members.push({...s.members[0],id:'b',name:'B',role:'admin'});command(s,'a','configure',{start:true},start);
 assert.equal(current(s)?.assigneeId,'a');assert.equal(view(s,'b',start).canPropose,false);assert.equal(view(s,'a',start).canPass,false);
 assert.throws(()=>command(s,'b','order',{turnId:current(s)!.id,venue,mealDate:'2026-12-08',cutoffAt:'2026-12-07T11:00:00Z'},start),/FORBIDDEN/);
 const o=command(s,'a','order',{turnId:current(s)!.id,venue,mealDate:'2026-12-08',cutoffAt:'2026-12-07T11:00:00Z'},start) as any;
 command(s,'b','meal',{orderId:o.id,itemsText:'Margherita',priceCents:700},start);
 advance(s,Date.parse('2026-12-07T11:00:01Z'));assert.equal(current(s)?.assigneeId,'a');
 command(s,'b','review',{orderId:o.id,stars:4,note:'Buona'},Date.parse('2026-12-08T13:00:00Z'));
 assert.throws(()=>command(s,'b','configure',{orderMode:'random'},start),/FORBIDDEN/);assert.throws(()=>command(s,'a','configure',{orderMode:'boh'},start),/INVALID_INPUT/);
});
test('switching to admin mode hands a waiting turn to the creator, and back to the rotation afterwards',()=>{
 const s=state();publish(s);advance(s,Date.parse('2026-12-07T11:00:01Z'));assert.equal(current(s)?.assigneeId,'b');
 command(s,'a','configure',{orderMode:'admin'},start);assert.equal(current(s)?.assigneeId,'a');assert.deepEqual(s.group.sequence,['a','b','c']);
 command(s,'a','configure',{orderMode:'random'},start);publish(s);advance(s,Date.parse('2026-12-07T11:00:01Z'));assert.equal(current(s)?.assigneeId,'a');
});
test('who pays: a poll keeps its choice until the winning order, and a departed payer is not proposed again',()=>{
 const s=state();
 assert.throws(()=>command(s,'a','poll',{turnId:current(s)!.id,options:[venue,{...venue,name:'Due'}],voteCutoffAt:'2026-12-07T10:30:00Z',cutoffAt:'2026-12-07T11:00:00Z',mealDate:'2026-12-08',payment:{mode:'one'}},start),{message:'INVALID_PAYER'});
 assert.throws(()=>command(s,'a','poll',{turnId:current(s)!.id,options:[venue,{...venue,name:'Due'}],voteCutoffAt:'2026-12-07T10:30:00Z',cutoffAt:'2026-12-07T11:00:00Z',mealDate:'2026-12-08',payment:{mode:'all'}},start),{message:'INVALID_INPUT'});
 const p=command(s,'a','poll',{turnId:current(s)!.id,options:[venue,{...venue,name:'Due'}],voteCutoffAt:'2026-12-07T10:30:00Z',cutoffAt:'2026-12-07T11:00:00Z',mealDate:'2026-12-08',payment:{mode:'one',payerId:'c',payerName:'Altro nome'}},start) as any;
 assert.deepEqual(p.payment,{mode:'one',payerId:'c',payerName:'C'});
 command(s,'b','vote',{pollId:p.id,optionId:p.options[1].id},start);advance(s,start+1800001);
 assert.deepEqual(s.orders[0].payment,{mode:'one',payerId:'c',payerName:'C'});assert.deepEqual(s.group.payment,s.orders[0].payment);
 assert.ok(view(s,'c',start+1800001).currentOrder?.mealRequests);assert.equal(view(s,'b',start+1800001).currentOrder?.mealRequests,undefined);
 command(s,'a','member',{id:'c',active:false},start+1800001);
 advance(s,start+3600001);assert.equal(publish(s,current(s)!.assigneeId,'2026-12-08T11:00:00Z').payment.mode,'each');
});
test('who pays: a poll payer who leaves before the vote closes is replaced silently by each paying their own',()=>{
 const s=state();
 const p=command(s,'a','poll',{turnId:current(s)!.id,options:[venue,{...venue,name:'Due'}],voteCutoffAt:'2026-12-07T10:30:00Z',cutoffAt:'2026-12-07T11:00:00Z',mealDate:'2026-12-08',payment:{mode:'one',payerId:'c'}},start) as any;
 command(s,'b','vote',{pollId:p.id,optionId:p.options[0].id},start);command(s,'a','member',{id:'c',active:false},start);
 advance(s,start+1800001);
 assert.deepEqual(s.orders[0].payment,{mode:'each'});assert.deepEqual(s.group.payment,{mode:'each'});
 assert.throws(()=>command(s,'b','repaid',{orderId:s.orders[0].id,authorId:'a',repaid:true},start+1800001),{message:'FORBIDDEN'});
});
