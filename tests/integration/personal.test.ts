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
  assert.equal((await send('/me/orders','POST',{...entry,mealDate:'2026-02-31'})).status,422);assert.equal((await send('/me/orders','POST',{...entry,mealDate:'1999-12-31'})).status,422);
  assert.equal((await send('/me/orders?from=12/2026')).status,422);
  const first=await send('/me/orders','POST',{...entry,note:'   '},'a','same-key-123');assert.equal(first.status,201);const made=await first.json() as any;assert.equal(made.note,'');
  assert.equal((await (await send('/me/orders','POST',{...entry,note:'   '},'a','same-key-123')).json() as any).id,made.id);
  await send('/me/orders','POST',{...entry,mealDate:'2026-10-02',priceCents:1000});
  // A missing name is read from a recognised link; any other link needs the name.
  const unnamed=await send('/me/orders','POST',{...entry,mealDate:'2020-01-01',venue:{...venue,name:' ',menuUrl:'https://deliveroo.it/it/menu/roma/centro/da-gino'}});assert.equal(unnamed.status,201);assert.equal((await unnamed.json() as any).venue.name,'Da Gino');
  assert.equal((await send('/me/orders','POST',{...entry,venue:{...venue,name:'',menuUrl:'https://www.trattoria.example.it/menu'}})).status,422);
  // A registered lunch can be neither edited nor deleted, not even by its owner.
  assert.equal((await send(`/me/orders/${made.id}`,'PUT',{...entry,priceCents:900})).status,404);assert.equal((await send(`/me/orders/${made.id}`,'DELETE')).status,404);
  // A and B share a group order on 2026-12-04: each sees only their own meal in the summary.
  const g=await (await send('/groups','POST',{name:'Ufficio'})).json() as any;await send(`/groups/${g.id}`,'PATCH',{start:true});
  const invite=await (await send(`/groups/${g.id}/invites`,'POST',{email:'b@example.it'})).json() as any;assert.equal((await send('/invites/redeem','POST',{token:invite.token},'b')).status,200);
  const v=await (await send(`/groups/${g.id}`)).json() as any;const o=await (await send(`/groups/${g.id}/turns/${v.turn.id}/orders`,'POST',{venue,mealDate:'2026-12-04',cutoffAt:'2026-12-04T10:30:00Z'})).json() as any;
  assert.equal((await send(`/groups/${g.id}/orders/${o.id}/meal-requests`,'POST',{itemsText:'Panino',priceCents:750})).status,201);
  assert.equal((await send(`/groups/${g.id}/orders/${o.id}/meal-requests`,'POST',{itemsText:'Insalata',priceCents:600},'b')).status,201);
  assert.equal((await send(`/groups/${g.id}/orders/${o.id}/reviews`,'POST',{stars:5,note:'Puntuale'})).status,201);
  const all=(await (await send('/me/orders')).json() as any).items;
  assert.deepEqual(all.map((i:any)=>[i.kind,i.priceCents]),[['group',750],['personal',850],['personal',1000],['personal',850]]);assert.deepEqual([all[0].groupName,all[0].active,all[0].stars,all[0].note],['Ufficio',true,5,'Puntuale']);
  const november=(await (await send('/me/orders?from=2026-11-01&to=2026-11-30')).json() as any).items;assert.deepEqual(november.map((i:any)=>i.id),[made.id]);
  const mineB=async()=>(await (await send('/me/orders',undefined,undefined,'b')).json() as any).items.map((i:any)=>[i.kind,i.priceCents,i.active]);
  assert.deepEqual(await mineB(),[['group',600,true]]);
  // Removed from the group, B keeps their own spending but loses the link to the group.
  const b=(await (await send('/me',undefined,undefined,'b')).json() as any).profile.id;assert.equal((await send(`/groups/${g.id}/members/${b}`,'PATCH',{active:false})).status,200);
  assert.deepEqual(await mineB(),[['group',600,false]]);
  // A withdrawn group order leaves everyone's summary.
  assert.equal((await send(`/groups/${g.id}/orders/${o.id}`,'DELETE')).status,200);assert.deepEqual(await mineB(),[]);
});
test('profile keeps a town preference: valid code saved with its name, unknown code refused, empty removes it',async()=>{
  const {db}=database(),env={DB:db,APP_ENV:'local',APP_ORIGIN:'http://local.test',GOOGLE_CLIENT_ID:'test',PREVIEW_SIGNING_KEY:'test-secret',ASSETS:{fetch:async()=>new Response('asset')}} as any;
  const handle=createHandler(async()=>identity,()=>String(Date.parse('2026-12-04T08:00:00Z')));
  const send=async(data:unknown)=>handle(new Request('http://local.test/v1/me/profile',{method:'PATCH',headers:{Authorization:'Bearer a','Idempotency-Key':crypto.randomUUID(),'Content-Type':'application/json'},body:JSON.stringify(data)}),env,{waitUntil:()=>{}});
  const saved=await send({municipalityCode:'058091'});assert.equal(saved.status,200);const profile=await saved.json() as any;assert.equal(profile.municipalityCode,'058091');assert.equal(profile.municipalityName,'Roma');
  assert.equal((await send({municipalityCode:'999999'})).status,422);
  assert.equal(((await (await send({theme:'dark'})).json()) as any).municipalityName,'Roma');
  const removed=await (await send({municipalityCode:''})).json() as any;assert.equal(removed.municipalityCode,'');assert.equal(removed.municipalityName,'');
});
