import{test}from'node:test';import assert from'node:assert/strict';import{createState,command,current,advance,view}from'../../apps/api/src/domain.ts';
const now=Date.parse('2026-12-04T10:00:00Z'),profile={id:'a',name:'A',email:'a@example.it',locale:'it' as const,theme:'system' as const,preferences:[],createdAt:new Date(now).toISOString()},venue={name:'Pizza',municipalityCode:'058091',municipalityName:'Roma',delivery:[]};

test('pass preview crosses the round boundary using the next effective sequence without changing state',()=>{
 const s=createState(profile,'Test',true,now);s.members.push({id:'b',name:'B',active:true,role:'member',subgroupId:null});
 command(s,'a','configure',{sequence:['a','b'],start:true},now);
 command(s,'a','pass',{turnId:current(s)!.id,revision:0},now);
 command(s,'a','configure',{sequence:['b','a']},now);
 const before=JSON.stringify(s),preview=view(s,'b',now).nextAssignee;
 assert.equal(preview,'B');assert.equal(JSON.stringify(s),before);
 command(s,'b','pass',{turnId:current(s)!.id,revision:0},now);
 assert.equal(current(s)?.assigneeName,preview);
});
test('subgroup rotation authorizes assigned active team only and skips archived teams',()=>{const s=createState(profile,'Test',true,now);s.members.push({id:'b',name:'B',active:true,role:'member',subgroupId:null});command(s,'a','subgroup',{name:'Design'},now);command(s,'a','subgroup',{name:'Sales'},now);const [design,sales]=s.subgroups;command(s,'a','member',{id:'a',subgroupId:design.id},now);command(s,'a','member',{id:'b',subgroupId:sales.id},now);command(s,'a','configure',{rotationMode:'subgroup',sequence:[design.id,sales.id],start:true},now);assert.throws(()=>command(s,'b','order',{turnId:current(s)!.id,venue,mealDate:'2026-12-04',cutoffAt:'2026-12-04T12:00:00Z'},now),{message:'FORBIDDEN'});command(s,'a','subgroup',{id:design.id,active:false},now);assert.equal(current(s)?.assigneeId,sales.id);});
test('one active user receives a fresh waiting turn at cutoff; zero eligible pauses',()=>{const s=createState(profile,'One',false,now);command(s,'a','configure',{start:true},now);const tid=current(s)!.id;command(s,'a','order',{turnId:tid,venue,mealDate:'2026-12-04',cutoffAt:'2026-12-04T12:00:00Z'},now);advance(s,Date.parse('2026-12-04T12:00:00Z'));assert.notEqual(current(s)?.id,tid);assert.equal(current(s)?.assigneeId,'a');s.members[0].active=false;advance(s,now+86400000);assert.equal(current(s),undefined);});
test('reproposing a manual venue preserves explicitly selected venue identity',()=>{const s=createState(profile,'One',false,now);command(s,'a','configure',{start:true},now);const o=command(s,'a','order',{turnId:current(s)!.id,venue,mealDate:'2026-12-04',cutoffAt:'2026-12-04T12:00:00Z'},now) as any;command(s,'a','withdraw',{orderId:o.id},now+1);const next=command(s,'a','order',{turnId:current(s)!.id,venue:{...venue,reuseVenueId:o.venueId},mealDate:'2026-12-04',cutoffAt:'2026-12-04T12:00:00Z'},now+2) as any;assert.equal(next.venueId,o.venueId);assert.notEqual(next.id,o.id);});
