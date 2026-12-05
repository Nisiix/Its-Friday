import{test}from'node:test';import assert from'node:assert/strict';import{createState,command,current,advance}from'../../apps/api/src/domain.ts';import{nextMealDay,validateMealDays,weekday}from'../../packages/contracts/src/index.ts';
// 2026-12-04 is a Friday; 11:00 in Rome.
const now=Date.parse('2026-12-04T10:00:00Z'),day=86400000,profile={id:'a',name:'A',email:'a@example.it',locale:'it' as const,theme:'system' as const,preferences:[],createdAt:new Date(now).toISOString()},venue={name:'Pizza',municipalityCode:'058091',municipalityName:'Roma',delivery:[]};
const pair=(mealDays?:number[])=>{const s=createState(profile,'Test',false,now,'random',mealDays);s.members.push({id:'b',name:'B',active:true,role:'member',subgroupId:null});command(s,'a','configure',{sequence:['a','b'],start:true},now);return s;};

test('weekday helpers: Monday is 1, Sunday is 7, next meal day includes the start date',()=>{
 assert.equal(weekday('2026-12-07'),1);assert.equal(weekday('2026-12-06'),7);
 assert.equal(nextMealDay([5],'2026-12-04'),'2026-12-04');assert.equal(nextMealDay([1,3],'2026-12-04'),'2026-12-07');assert.equal(nextMealDay([],'2026-12-04'),undefined);
 assert.deepEqual(validateMealDays([5,1]),[1,5]);for(const bad of [[0],[8],[1,1],[1.5],'1',null])assert.throws(()=>validateMealDays(bad),{message:'INVALID_MEAL_DAYS'});
});
test('free frequency (default) keeps the old behaviour: no fixed lunch date',()=>{
 const s=pair();assert.deepEqual(s.group.mealDays,[]);assert.equal(current(s)?.mealDate,undefined);
 command(s,'a','order',{turnId:current(s)!.id,venue,mealDate:'2026-12-09',cutoffAt:'2026-12-04T12:00:00Z'},now);
});
test('with lunch days the turn is for the next lunch day and only that date is accepted',()=>{
 const s=pair([5]),first=current(s)!;assert.equal(first.mealDate,'2026-12-04');
 assert.throws(()=>command(s,'a','order',{turnId:first.id,venue,mealDate:'2026-12-05',cutoffAt:'2026-12-04T12:00:00Z'},now),{message:'MEAL_DATE_NOT_SCHEDULED'});
 assert.throws(()=>command(s,'a','poll',{turnId:first.id,options:[venue,{...venue,name:'Sushi'}],mealDate:'2026-12-05',voteCutoffAt:'2026-12-04T11:00:00Z',cutoffAt:'2026-12-04T12:00:00Z'},now),{message:'MEAL_DATE_NOT_SCHEDULED'});
 command(s,'a','order',{turnId:first.id,venue,mealDate:'2026-12-04',cutoffAt:'2026-12-04T12:00:00Z'},now);
 advance(s,Date.parse('2026-12-04T12:00:00Z'));const next=current(s)!;
 assert.equal(next.assigneeId,'b');assert.equal(next.mealDate,'2026-12-11');
});
test('a lunch day that ends without an order is skipped and the turn moves on',()=>{
 const s=pair([5]),first=current(s)!;
 advance(s,Date.parse('2026-12-04T22:30:00Z'));assert.equal(current(s)?.id,first.id,'still Friday in Rome');
 advance(s,Date.parse('2026-12-04T23:30:00Z'));
 assert.equal(s.turns.find(t=>t.id===first.id)?.status,'skipped');
 assert.equal(current(s)?.assigneeId,'b');assert.equal(current(s)?.mealDate,'2026-12-11');
 advance(s,Date.parse('2026-12-20T09:00:00Z'));assert.equal(current(s)?.assigneeId,'a');assert.equal(current(s)?.mealDate,'2026-12-25','never a date in the past');
});
test('only the creator changes lunch days; the waiting turn follows the change',()=>{
 const s=pair();s.members[1].role='admin';
 assert.throws(()=>command(s,'b','configure',{mealDays:[1]},now),{message:'FORBIDDEN'});
 command(s,'a','configure',{mealDays:[1,2,3,4,5]},now);assert.equal(current(s)?.mealDate,'2026-12-04');
 command(s,'a','configure',{mealDays:[2]},now);assert.equal(current(s)?.mealDate,'2026-12-08');
 command(s,'a','configure',{mealDays:[]},now);assert.equal(current(s)?.mealDate,undefined);
 assert.throws(()=>command(s,'a','configure',{mealDays:[9]},now),{message:'INVALID_MEAL_DAYS'});
});
test('"Solo amministratore" has no frequency: the admin picks the date',()=>{
 const s=createState(profile,'Admin',false,now,'admin',[5]);command(s,'a','configure',{start:true},now);
 assert.equal(current(s)?.mealDate,undefined);
 command(s,'a','order',{turnId:current(s)!.id,venue,mealDate:'2026-12-09',cutoffAt:'2026-12-04T12:00:00Z'},now);
 advance(s,now+30*day);assert.equal(current(s)?.status,'waiting');assert.equal(current(s)?.mealDate,undefined);
});
