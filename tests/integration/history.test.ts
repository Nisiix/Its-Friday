import{test}from'node:test';import assert from'node:assert/strict';import{database}from'./sqlite.ts';import{createHandler,history}from'../../apps/api/src/http.ts';import{Repository}from'../../apps/api/src/repository.ts';
const identity={sub:'sub',name:'A',email:'a@example.it',emailVerified:true,authoritativeEmail:true,hd:'example.it'};
test('read slice serves current state; history pages are cursor-stable and load only the page',async()=>{
  const {db}=database(),env={DB:db,APP_ENV:'local',APP_ORIGIN:'http://local.test',GOOGLE_CLIENT_ID:'test',PREVIEW_SIGNING_KEY:'test-secret',ASSETS:{fetch:async()=>new Response('asset')}} as any;
  let clock=Date.parse('2026-12-01T08:00:00Z');const handle=createHandler(async()=>identity,()=>String(clock));
  const send=async(path:string,method='GET',data?:unknown,key=crypto.randomUUID())=>handle(new Request(`http://local.test/v1${path}`,{method,headers:{Authorization:'Bearer a','Idempotency-Key':key,...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})}),env,{waitUntil:()=>{}});
  const g=await (await send('/groups','POST',{name:'Test'})).json() as any;assert.equal((await send(`/groups/${g.id}`,'PATCH',{start:true})).status,200);
  for(const day of ['01','02','03']){
    const v=await (await send(`/groups/${g.id}`)).json() as any;assert.equal(v.orders,undefined);
    const made=await send(`/groups/${g.id}/turns/${v.turn.id}/orders`,'POST',{venue:{name:`Locale ${day}`,municipalityCode:'058091',menuUrl:`https://www.justeat.it/restaurants-locale-${day}/menu`},mealDate:`2026-12-${day}`,cutoffAt:`2026-12-${day}T10:00:00Z`});assert.equal(made.status,201,await made.clone().text());
    const open=await (await send(`/groups/${g.id}`)).json() as any;assert.equal(open.currentOrder.venue.name,`Locale ${day}`);assert.deepEqual(open.progress,{orders:true,mealRequest:false,review:false});
    clock+=86400000;
  }
  // The read after the last cutoff advances the turn through the full path, then serves the slice.
  const after=await (await send(`/groups/${g.id}`)).json() as any;assert.equal(after.currentOrder,null);assert.equal(after.turn.status,'waiting');
  const repo=new Repository(db,String(clock)),uid=(await repo.profile(identity)).id;
  assert.deepEqual((await repo.current(g.id,uid)).orders,[]);
  const first=await history(repo,g.id,uid,new URLSearchParams(),2);assert.deepEqual(first.items.map(o=>o.venue.name),['Locale 03','Locale 02']);assert.ok(first.nextCursor);
  const second=await history(repo,g.id,uid,new URLSearchParams({cursor:first.nextCursor!}),2);assert.deepEqual(second.items.map(o=>o.venue.name),['Locale 01']);assert.equal(second.nextCursor,null);
  assert.deepEqual((await history(repo,g.id,uid,new URLSearchParams({q:'locale 02'}))).items.map(o=>o.venue.name),['Locale 02']);
  assert.equal((await history(repo,g.id,uid,new URLSearchParams({mine:'1'}))).items.length,0);
  assert.equal((await send(`/groups/${g.id}/orders?cursor=%%%`)).status,422);
  const detail=await (await send(`/groups/${g.id}/orders/${first.items[1].id}`)).json() as any;assert.equal(detail.venue.name,'Locale 02');assert.equal(detail.collectionOpen,false);
  assert.equal((await send(`/groups/${g.id}/orders/missing`)).status,404);
});
