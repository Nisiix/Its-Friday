import{test}from'node:test';import assert from'node:assert/strict';import{database}from'./sqlite.ts';import{createHandler}from'../../apps/api/src/http.ts';
// Who pays a group order, through HTTP and D1: the cases the first test does not reach (after the deadline, admin, polls, withdrawn orders).
const identity={sub:'a',name:'A',email:'a@example.it',emailVerified:true,authoritativeEmail:true,hd:'example.it'};
async function setup(){
  const {db}=database(),env={DB:db,APP_ENV:'local',APP_ORIGIN:'http://local.test',GOOGLE_CLIENT_ID:'test',PREVIEW_SIGNING_KEY:'test-secret',ASSETS:{fetch:async()=>new Response('asset')}} as any;
  const clock={now:Date.parse('2026-12-04T08:00:00Z')};
  const handle=createHandler(async r=>{const who=r.headers.get('Authorization')!.slice(7);return who==='a'?identity:{...identity,sub:who,name:who.toUpperCase(),email:`${who}@example.it`};},()=>String(clock.now));
  const send=async(path:string,method='GET',data?:unknown,auth='a',key=crypto.randomUUID())=>handle(new Request(`http://local.test/v1${path}`,{method,headers:{Authorization:`Bearer ${auth}`,'Idempotency-Key':key,...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})}),env,{waitUntil:()=>{}});
  const json=async(path:string,method='GET',data?:unknown,auth='a')=>(await send(path,method,data,auth)).json() as Promise<any>;
  const g=await json('/groups','POST',{name:'Ufficio'});await send(`/groups/${g.id}`,'PATCH',{start:true});
  for(const who of ['b','c','d']){const invite=await json(`/groups/${g.id}/invites`,'POST',{email:`${who}@example.it`});assert.equal((await send('/invites/redeem','POST',{token:invite.token},who)).status,200);}
  const ids:Record<string,string>=Object.fromEntries(await Promise.all(['a','b','c','d'].map(async who=>[who,(await json('/me',undefined,undefined,who)).profile.id])));
  const who=(id:string)=>Object.entries(ids).find(([,v])=>v===id)![0];
  return {g,ids,who,send,json,clock};
}
const venue={name:'Pizzeria',municipalityCode:'058091',menuUrl:'https://www.justeat.it/restaurants-pizzeria/menu'};

test('who pays can be changed after the deadline by the chooser or by an admin; ticks stay only while the payer stays',async()=>{
  const {g,ids,who,send,json,clock}=await setup();
  const turn=(await json(`/groups/${g.id}`)).turn;const author=who(turn.assigneeId);
  const o=await json(`/groups/${g.id}/turns/${turn.id}/orders`,'POST',{venue,mealDate:'2026-12-04',cutoffAt:'2026-12-04T10:30:00Z',payment:{mode:'one',payerId:ids.b}},author);
  for(const [p,price] of [['a',700],['b',800],['c',900]] as const)assert.equal((await send(`/groups/${g.id}/orders/${o.id}/meal-requests`,'POST',{itemsText:'Pasta',priceCents:price},p)).status,201);
  assert.deepEqual(await json(`/groups/${g.id}/orders/${o.id}/repaid`,'PUT',{authorId:ids.c,repaid:true},'b'),{repaid:[ids.c]});
  // After the deadline: requests are closed, but who pays can still be corrected.
  clock.now=Date.parse('2026-12-04T13:00:00Z');
  assert.equal((await send(`/groups/${g.id}/orders/${o.id}/meal-requests`,'POST',{itemsText:'Tardi',priceCents:100},'d')).status>=400,true);
  // Same payer saved again: the ticks are kept.
  assert.equal((await send(`/groups/${g.id}/orders/${o.id}/payment`,'PUT',{mode:'one',payerId:ids.b},author)).status,200);
  assert.deepEqual((await json(`/groups/${g.id}/orders/${o.id}`,undefined,undefined,'b')).repaid,[ids.c]);
  // A member who is neither chooser nor admin cannot; once promoted to admin they can, even after the deadline.
  const other=['a','b','c','d'].find(x=>x!==author&&x!=='a')!;
  assert.equal((await send(`/groups/${g.id}/orders/${o.id}/payment`,'PUT',{mode:'each'},other)).status,403);
  assert.equal((await send(`/groups/${g.id}/members/${ids[other]}`,'PATCH',{role:'admin'})).status,200);
  assert.equal((await send(`/groups/${g.id}/orders/${o.id}/payment`,'PUT',{mode:'one',payerId:ids.c},other)).status,200);
  // New payer: ticks start over, the old payer no longer sees them nor the full list (unless he chose the venue).
  assert.deepEqual((await json(`/groups/${g.id}/orders/${o.id}`,undefined,undefined,'c')).repaid,[]);
  assert.equal((await json(`/groups/${g.id}/orders/${o.id}`,undefined,undefined,'b')).repaid,undefined);
  assert.equal((await send(`/groups/${g.id}/orders/${o.id}/repaid`,'PUT',{authorId:ids.a,repaid:true},'b')).status,403);
  // The new payer ticks and unticks; a person without a request cannot be ticked.
  assert.deepEqual(await json(`/groups/${g.id}/orders/${o.id}/repaid`,'PUT',{authorId:ids.a,repaid:true},'c'),{repaid:[ids.a]});
  assert.deepEqual(await json(`/groups/${g.id}/orders/${o.id}/repaid`,'PUT',{authorId:ids.b,repaid:true},'c'),{repaid:[ids.a,ids.b]});
  assert.deepEqual(await json(`/groups/${g.id}/orders/${o.id}/repaid`,'PUT',{authorId:ids.a,repaid:false},'c'),{repaid:[ids.b]});
  assert.equal((await send(`/groups/${g.id}/orders/${o.id}/repaid`,'PUT',{authorId:ids.d,repaid:true},'c')).status,422);
  // Unknown or departed payer is refused.
  assert.equal((await send(`/groups/${g.id}/orders/${o.id}/payment`,'PUT',{mode:'one',payerId:'nobody'},author)).status,422);
  assert.equal((await send(`/groups/${g.id}/orders/${o.id}/payment`,'PUT',{mode:'one'},author)).status,422);
  assert.equal((await send(`/groups/${g.id}/orders/${o.id}/payment`,'PUT',{mode:'maybe'},author)).status,422);
});

test('a poll carries who pays to the order it produces, and the summary follows it',async()=>{
  const {g,ids,who,send,json,clock}=await setup();
  const turn=(await json(`/groups/${g.id}`)).turn;const author=who(turn.assigneeId);
  const poll=await json(`/groups/${g.id}/turns/${turn.id}/polls`,'POST',{options:[venue,{...venue,name:'Trattoria',menuUrl:'https://www.justeat.it/restaurants-trattoria/menu'}],subgroupId:null,mealDate:'2026-12-04',cutoffAt:'2026-12-04T11:00:00Z',voteCutoffAt:'2026-12-04T09:00:00Z',payment:{mode:'one',payerId:ids.d}},author);
  assert.deepEqual(poll.payment,{mode:'one',payerId:ids.d,payerName:'D'});
  assert.deepEqual((await json(`/groups/${g.id}`,undefined,undefined,'b')).poll.payment,{mode:'one',payerId:ids.d,payerName:'D'});
  assert.equal((await send(`/groups/${g.id}/polls/${poll.id}/votes`,'POST',{optionId:poll.options[1].id},'b')).ok,true);
  clock.now=Date.parse('2026-12-04T09:00:01Z');
  const order=(await json(`/groups/${g.id}`,undefined,undefined,'d')).currentOrder;
  assert.equal(order.venue.name,'Trattoria');assert.deepEqual(order.payment,{mode:'one',payerId:ids.d,payerName:'D'});
  assert.deepEqual(order.mealRequests,[]);assert.deepEqual(order.repaid,[]);
  assert.deepEqual((await json(`/groups/${g.id}`)).group.payment,order.payment);
  assert.equal((await send(`/groups/${g.id}/orders/${order.id}/meal-requests`,'POST',{itemsText:'Lasagna',priceCents:1200},'b')).status,201);
  const mine=async(p:string)=>(await json('/me/orders',undefined,undefined,p)).items;
  // The payer did not ask for anything: the order still counts in full for him, with no share of his own.
  assert.deepEqual((await mine('d')).map((i:any)=>[i.priceCents,i.shareCents,i.paidForCount,i.itemsText]),[[1200,0,1,'']]);
  assert.deepEqual((await mine('b')).map((i:any)=>[i.priceCents,i.shareCents,i.payerName]),[[0,1200,'D']]);
});

test('a withdrawn order leaves the summary of the payer and cannot change who pays',async()=>{
  const {g,ids,who,send,json}=await setup();
  const turn=(await json(`/groups/${g.id}`)).turn;const author=who(turn.assigneeId);
  const body={venue,mealDate:'2026-12-04',cutoffAt:'2026-12-04T10:30:00Z',payment:{mode:'one',payerId:ids.c}};
  const o=await (await send(`/groups/${g.id}/turns/${turn.id}/orders`,'POST',body,author,'same-order-key')).json() as any;
  assert.equal((await send(`/groups/${g.id}/orders/${o.id}/meal-requests`,'POST',{itemsText:'Pasta',priceCents:900},'b')).status,201);
  assert.equal((await send(`/groups/${g.id}/orders/${o.id}/repaid`,'PUT',{authorId:ids.b,repaid:true},'c')).status,200);
  // A repeated request returns the order without the payer's private ticks.
  assert.equal((await (await send(`/groups/${g.id}/turns/${turn.id}/orders`,'POST',body,author,'same-order-key')).json() as any).repaid,undefined);
  assert.equal((await json('/me/orders',undefined,undefined,'c')).items.length,1);
  assert.equal((await send(`/groups/${g.id}/orders/${o.id}`,'DELETE',undefined,author)).status,200);
  assert.equal((await json('/me/orders',undefined,undefined,'c')).items.length,0);
  assert.equal((await send(`/groups/${g.id}/orders/${o.id}/payment`,'PUT',{mode:'each'},author)).status,409);
  assert.equal((await send(`/groups/${g.id}/orders/${o.id}/repaid`,'PUT',{authorId:ids.b,repaid:false},'c')).status,409);
});
