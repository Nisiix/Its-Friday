import assert from 'node:assert/strict';import {test} from 'node:test';import {database} from './sqlite.ts';import {Repository} from '../../apps/api/src/repository.ts';import {command,current} from '../../apps/api/src/domain.ts';import {scheduled} from '../../apps/api/src/http.ts';import {localDate} from '../../packages/contracts/src/index.ts';
const identity={sub:'sub-a',email:'a@example.it',name:'A',emailVerified:true,authoritativeEmail:true};
test('the scheduled run skips a lunch day that ended without an order',async()=>{
 // A Friday a week before "now": its lunch day is over whatever the real clock says.
 const past=Date.now()-14*86400000,repo=new Repository(database().db,String(past));
 const {db}=(repo as any),p=await repo.profile(identity);let s=await repo.create(p,'Friday',false,'create',`random`,[1,2,3,4,5,6,7]);
 await repo.mutate(s.group.id,p.id,'configure','start',{},(s,n)=>command(s,p.id,'configure',{start:true},n));
 s=await repo.load(s.group.id);const first=current(s)!;assert.equal(first.mealDate,localDate(past));
 await scheduled({DB:db} as any);
 s=await repo.load(s.group.id);assert.equal(s.turns.find(t=>t.id===first.id)?.status,'skipped');assert.ok(current(s)!.mealDate!>=localDate(Date.now()));
});
