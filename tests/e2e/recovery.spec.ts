import {test,expect} from '@playwright/test';
import {login} from './helpers.ts';

const now=Date.parse('2026-12-04T10:00:00Z');
test.beforeEach(async({request})=>{
  await request.post('http://127.0.0.1:8787/__fixture/reset');
  await request.post('http://127.0.0.1:8787/__fixture/time',{data:{now}});
  await request.post('http://127.0.0.1:8787/__fixture/prepare');
});

test('periodic refresh preserves an unsaved rotation sequence',async({page})=>{
  await page.clock.install({time:new Date(now)});
  await login(page);
  await page.getByRole('link',{name:'Gruppo',exact:true}).click();
  await page.getByRole('button',{name:'Sposta giù: Giulia Rossi',exact:true}).click();
  await expect(page.locator('.sequence li').first()).toContainText('Marco Bianchi');
  const refreshed=page.waitForResponse(r=>/\/v1\/groups\/[^/]+$/.test(r.url())&&r.request().method()==='GET');
  await page.clock.fastForward(31000);
  await refreshed;
  await expect(page.locator('.sequence li').first()).toContainText('Marco Bianchi');
  await page.getByRole('button',{name:'Salva',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('Salvato');
});

test('an expired session preserves the meal draft and returns to the same order',async({page,request})=>{
  const me=await (await request.get('http://127.0.0.1:8787/v1/me',{headers:{Authorization:'Bearer fixture-a'}})).json();
  const gid=me.groups[0].id;
  const state=await (await request.get(`http://127.0.0.1:8787/v1/groups/${gid}`,{headers:{Authorization:'Bearer fixture-a'}})).json();
  const published=await request.post(`http://127.0.0.1:8787/v1/groups/${gid}/turns/${state.turn.id}/orders`,{headers:{Authorization:'Bearer fixture-a','Idempotency-Key':'draft-expiry-order'},data:{venue:{name:'Locale per ricevuta',municipalityCode:'058091',menuUrl:'https://www.justeat.it/restaurants-prova/menu'},mealDate:'2026-12-04',cutoffAt:'2026-12-04T12:00:00Z'}});
  expect(published.ok()).toBeTruthy();
  await login(page);
  await page.getByRole('link',{name:'Invia la mia richiesta',exact:true}).click();
  await page.getByLabel('Cosa vuoi ordinare',{exact:true}).fill('Margherita e acqua');
  await page.getByLabel('Prezzo (€)',{exact:true}).fill('9,50');
  await page.route('**/meal-requests',route=>route.fulfill({status:401,json:{error:{code:'UNAUTHENTICATED'}}}));
  await page.getByRole('button',{name:'Invia la mia richiesta',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Entra con il tuo account Google'})).toBeVisible();
  await page.unroute('**/meal-requests');
  await page.getByRole('button',{name:'Accedi con Google',exact:true}).click();
  await expect(page.getByLabel('Cosa vuoi ordinare',{exact:true})).toHaveValue('Margherita e acqua');
  await expect(page.getByLabel('Prezzo (€)',{exact:true})).toHaveValue('9,50');
  await page.getByRole('button',{name:'Invia la mia richiesta',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Richiesta inviata',exact:true})).toBeVisible();
});

test('a poll closes on the open page and creates only its winning restaurant',async({page,request})=>{
  const headers={Authorization:'Bearer fixture-a','Idempotency-Key':'poll-browser-create'};
  const me=await (await request.get('http://127.0.0.1:8787/v1/me',{headers})).json(),gid=me.groups[0].id;
  const state=await (await request.get(`http://127.0.0.1:8787/v1/groups/${gid}`,{headers})).json();
  const response=await request.post(`http://127.0.0.1:8787/v1/groups/${gid}/turns/${state.turn.id}/polls`,{headers,data:{options:['Primo','Secondo','Terzo'].map(name=>({name,municipalityCode:'058091',menuUrl:`https://www.justeat.it/restaurants-${name.toLowerCase()}/menu`})),mealDate:'2026-12-04',voteCutoffAt:'2026-12-04T10:01:00Z',cutoffAt:'2026-12-04T12:00:00Z'}});
  expect(response.ok()).toBeTruthy();
  await page.clock.install({time:new Date(now)});
  await login(page,'b');
  await page.getByRole('article').filter({has:page.getByRole('heading',{name:'Secondo',exact:true})}).getByRole('button',{name:'Vota',exact:true}).click();
  await expect(page.getByText('Voto registrato',{exact:true})).toBeVisible();
  await request.post('http://127.0.0.1:8787/__fixture/time',{data:{now:now+60000}});
  await page.clock.fastForward(60000);
  await expect(page.locator('.turn-card h1')).toHaveText('Secondo ↗');
  await expect(page.getByRole('button',{name:'Vota',exact:true})).toHaveCount(0);
  const result=await (await request.get(`http://127.0.0.1:8787/v1/groups/${gid}`,{headers})).json();
  expect(result.currentOrder.venue.name).toBe('Secondo');
  const history=await (await request.get(`http://127.0.0.1:8787/v1/groups/${gid}/orders`,{headers})).json();
  expect(history.items.map((o:{venue:{name:string}})=>o.venue.name)).toEqual(['Secondo']);
});

test('downloaded backup imports into a separate paused group and leaves the source unchanged',async({page,request})=>{
  await login(page);
  const me=await (await request.get('http://127.0.0.1:8787/v1/me',{headers:{Authorization:'Bearer fixture-a'}})).json();
  const originalId=me.groups[0].id;
  await page.getByRole('link',{name:'Il mio profilo',exact:true}).click();
  const downloaded=page.waitForEvent('download');
  await page.getByRole('button',{name:'Scarica backup',exact:true}).click();
  const download=await downloaded;
  await page.getByLabel('File di backup',{exact:true}).setInputFiles((await download.path())!);
  await page.getByLabel('Nome del nuovo gruppo',{exact:true}).fill('Milano ripristinato');
  page.once('dialog',dialog=>dialog.accept());
  await page.getByRole('button',{name:'Importa in un nuovo gruppo',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Gruppo',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Avvia rotazione',exact:true})).toBeVisible();
  await expect(page.locator('.members article')).toHaveCount(1);
  await expect(page.locator('.members').getByRole('button',{name:'Rimuovi membro',exact:true})).toBeDisabled();
  const result=await (await request.get('http://127.0.0.1:8787/v1/me',{headers:{Authorization:'Bearer fixture-a'}})).json();
  expect(result.groups).toHaveLength(2);
  expect(result.groups.find((g:any)=>g.id===originalId).name).toBe('Sede Milano');
  expect(result.groups.find((g:any)=>g.name==='Milano ripristinato').started).toBe(false);
});
