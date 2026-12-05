import{test}from'node:test';import assert from'node:assert/strict';import{database}from'./sqlite.ts';import{createHandler}from'../../apps/api/src/http.ts';
const identity={sub:'sub',name:'A',email:'a@example.it',emailVerified:true,authoritativeEmail:true,hd:'example.it'};
test('personal orders are private, idempotent, filtered by date and summed with group meals',async()=>{
  const {db}=database(),env={DB:db,APP_ENV:'local',APP_ORIGIN:'http://local.test',GOOGLE_CLIENT_ID:'test',PREVIEW_SIGNING_KEY:'test-secret',ASSETS:{fetch:async()=>new Response('asset')}} as any;
  const handle=createHandler(async r=>r.headers.get('Authorization')==='Bearer b'?{...identity,sub:'b',email:'b@example.it'}:identity,()=>String(Date.parse('2026-12-04T08:00:00Z')));
  const send=async(path:string,method='GET',data?:unknown,auth='a',key=crypto.randomUUID())=>handle(new Request(`http://local.test/v1${path}`,{method,headers:{Authorization:`Bearer ${auth}`,'Idempotency-Key':key,...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})}),env,{waitUntil:()=>{}});
  const venue={name:'Pizzeria',municipalityCode:'058091',menuUrl:'https://www.justeat.it/restaurants-pizzeria/menu'};
  const entry={venue,mealDate:'2026-11-20',itemsText:'Margherita',priceCents:850,stars:4};
  assert.equal((await send('/me/orders','POST',{...entry,venue:{...venue,menuUrl:''}})).status,422);
  assert.equal((await send('/me/orders','POST',{...entry,stars:6})).status,422);
  const first=await send('/me/orders','POST',entry,'a','same-key-123');assert.equal(first.status,201);const made=await first.json() as any;
  assert.equal((await (await send('/me/orders','POST',entry,'a','same-key-123')).json() as any).id,made.id);
  await send('/me/orders','POST',{...entry,mealDate:'2026-10-02',priceCents:1000});
  // A group meal of 7,50 on 2026-12-04 joins the summary as kind 'group'.
  const g=await (await send('/groups','POST',{name:'Ufficio'})).json() as any;await send(`/groups/${g.id}`,'PATCH',{start:true});
  const v=await (await send(`/groups/${g.id}`)).json() as any;const o=await (await send(`/groups/${g.id}/turns/${v.turn.id}/orders`,'POST',{venue,mealDate:'2026-12-04',cutoffAt:'2026-12-04T10:30:00Z'})).json() as any;
  assert.equal((await send(`/groups/${g.id}/orders/${o.id}/meal-requests`,'POST',{itemsText:'Panino',priceCents:750})).status,201);
  const all=(await (await send('/me/orders')).json() as any).items;
  assert.deepEqual(all.map((i:any)=>[i.kind,i.priceCents]),[['group',750],['personal',850],['personal',1000]]);assert.equal(all[0].groupName,'Ufficio');
  const november=(await (await send('/me/orders?from=2026-11-01&to=2026-11-30')).json() as any).items;assert.deepEqual(november.map((i:any)=>i.id),[made.id]);
  assert.equal((await (await send('/me/orders',undefined,undefined,'b')).json() as any).items.length,0);
  assert.equal((await send(`/me/orders/${made.id}`,'DELETE',undefined,'b')).status,404);
  assert.equal((await send(`/me/orders/${made.id}`,'DELETE')).status,200);
  assert.equal((await (await send('/me/orders')).json() as any).items.length,2);
});
