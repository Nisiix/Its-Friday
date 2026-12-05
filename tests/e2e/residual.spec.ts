import {test,expect,type Page} from '@playwright/test';
import {login} from './helpers.ts';

const now=Date.parse('2026-12-04T10:00:00Z');
const headers={Authorization:'Bearer fixture-a','Idempotency-Key':'residual-command'};
test.beforeEach(async({request})=>{
 await request.post('http://127.0.0.1:8787/__fixture/reset');
 await request.post('http://127.0.0.1:8787/__fixture/time',{data:{now}});
 await request.post('http://127.0.0.1:8787/__fixture/prepare');
});

async function choice(page:Page){
 await page.getByRole('button',{name:'Scegli il locale',exact:true}).click();
 const first=page.getByRole('dialog').locator('fieldset').first();
 await first.getByRole('combobox',{name:'Comune',exact:true}).fill('Roma');
 await first.getByRole('option',{name:/^Roma \(RM\)/}).click();
 await first.getByLabel('Nome del locale',{exact:true}).fill('Bozza privata');
 await first.getByLabel('Link del menu',{exact:true}).fill('https://www.justeat.it/restaurants-bozza-privata/menu');
 await page.getByLabel('Data del pranzo',{exact:true}).fill('2026-12-04');
 await page.getByLabel('Raccogli le richieste entro',{exact:true}).fill('2026-12-04T13:00');
}

test('choice draft survives help navigation and session expiry, including poll options',async({page})=>{
 await login(page);await choice(page);
 await page.getByRole('button',{name:'Aggiungi un’alternativa',exact:true}).click();
 const second=page.getByRole('dialog').locator('fieldset').nth(1);
 await second.getByRole('combobox',{name:'Comune',exact:true}).fill('Roma');
 await second.getByRole('option',{name:/^Roma \(RM\)/}).click();
 await second.getByLabel('Nome del locale',{exact:true}).fill('Seconda scelta');
 await second.getByLabel('Link del menu',{exact:true}).fill('https://www.justeat.it/restaurants-seconda-scelta/menu');
 await page.getByLabel('Vota entro',{exact:true}).fill('2026-12-04T12:00');
 await page.getByRole('dialog').getByRole('link',{name:'Come funziona?',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Aiuto',exact:true})).toBeVisible();
 await page.locator('.side-nav').getByRole('link',{name:'Oggi',exact:true}).click();
 await expect(page.getByRole('dialog')).toBeVisible();
 await expect(page.getByRole('dialog').locator('fieldset')).toHaveCount(2);
 await expect(page.getByLabel('Nome del locale',{exact:true}).first()).toHaveValue('Bozza privata');
 await page.route('**/turns/*/polls',r=>r.fulfill({status:401,json:{error:{code:'UNAUTHENTICATED'}}}));
 await page.getByRole('button',{name:'Pubblica sondaggio',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Entra con il tuo account Google'})).toBeVisible();
 await page.unroute('**/turns/*/polls');
 await page.getByRole('button',{name:'Accedi con Google',exact:true}).click();
 await expect(page.getByRole('dialog')).toBeVisible();
 await expect(page.getByLabel('Nome del locale',{exact:true}).nth(1)).toHaveValue('Seconda scelta');
 await page.getByRole('button',{name:'Pubblica sondaggio',exact:true}).click();
 await expect(page.locator('.poll-panel h2')).toHaveText('Sondaggio');
});

test('choice draft is discarded if a concurrent choice occupies the turn',async({page,request})=>{
 await login(page);await choice(page);
 const me=await(await request.get('http://127.0.0.1:8787/v1/me',{headers})).json(),gid=me.groups[0].id;
 const state=await(await request.get(`http://127.0.0.1:8787/v1/groups/${gid}`,{headers})).json();
 const published=await request.post(`http://127.0.0.1:8787/v1/groups/${gid}/turns/${state.turn.id}/orders`,{headers,data:{venue:{name:'Scelta concorrente',municipalityCode:'058091',menuUrl:'https://www.justeat.it/restaurants-scelta-concorrente/menu'},mealDate:'2026-12-04',cutoffAt:'2026-12-04T12:00:00Z'}});
 expect(published.ok()).toBeTruthy();
 await page.getByRole('dialog').getByRole('link',{name:'Come funziona?',exact:true}).click();
 await page.locator('.side-nav').getByRole('link',{name:'Oggi',exact:true}).click();
 await expect(page.locator('.turn-card h1')).toContainText('Scelta concorrente');
 await expect(page.getByRole('dialog')).toHaveCount(0);
 await expect(page.getByRole('status')).toContainText('La vecchia bozza è stata scartata');
});

test('changing Google account never restores another account choice draft',async({page})=>{
 await login(page);await choice(page);
 await page.route('**/turns/*/orders',r=>r.fulfill({status:401,json:{error:{code:'UNAUTHENTICATED'}}}));
 await page.getByRole('button',{name:'Pubblica l’ordine di gruppo',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Entra con il tuo account Google'})).toBeVisible();
 await page.evaluate(()=>{(window as any).__googleCallback({credential:'fixture-b'});});
 await expect(page.locator('.turn-card h1')).toContainText('Giulia Rossi');
 await expect(page.getByRole('dialog')).toHaveCount(0);
 await expect(page.getByText('Bozza privata',{exact:true})).toHaveCount(0);
});

test('creator cancels an orphaned poll through the administrative browser flow',async({page,request})=>{
 const me=await(await request.get('http://127.0.0.1:8787/v1/me',{headers})).json(),gid=me.groups[0].id;
 const state=await(await request.get(`http://127.0.0.1:8787/v1/groups/${gid}`,{headers})).json();
 await request.post(`http://127.0.0.1:8787/v1/groups/${gid}/turns/${state.turn.id}/pass`,{headers,data:{revision:state.turn.revision}});
 const next=await(await request.get(`http://127.0.0.1:8787/v1/groups/${gid}`,{headers})).json();
 const poll=await request.post(`http://127.0.0.1:8787/v1/groups/${gid}/turns/${next.turn.id}/polls`,{headers:{...headers,Authorization:'Bearer fixture-b'},data:{options:['Uno','Due'].map(name=>({name,municipalityCode:'058091',menuUrl:`https://www.justeat.it/restaurants-${name.toLowerCase()}/menu`})),mealDate:'2026-12-04',voteCutoffAt:'2026-12-04T11:00:00Z',cutoffAt:'2026-12-04T12:00:00Z'}});
 expect(poll.ok()).toBeTruthy();
 await login(page);await page.locator('.side-nav').getByRole('link',{name:'Gruppo',exact:true}).click();
 await page.locator('.members article').filter({hasText:'Marco Bianchi'}).getByRole('button',{name:'Rimuovi membro',exact:true}).click();
 await page.locator('.side-nav').getByRole('link',{name:'Oggi',exact:true}).click();
 await expect(page.getByRole('button',{name:'Scegli il risultato',exact:true})).toHaveCount(0);
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Annulla sondaggio',exact:true}).click();
 await expect(page.getByRole('button',{name:'Scegli il locale',exact:true})).toBeVisible();
 await expect(page.locator('.order-row')).toHaveCount(0);
});

test('help search includes troubleshooting and dialog supports keyboard focus at narrow reflow',async({page})=>{
 await login(page);await page.locator('.side-nav').getByRole('link',{name:'Aiuto',exact:true}).click();
 await page.getByRole('searchbox').fill('sette giorni');
 await expect(page.locator('summary')).toHaveText('L’invito non funziona');
 await page.getByRole('searchbox').fill('');
 await expect(page.locator('#rotation h2')).toContainText('Completato');
 await page.setViewportSize({width:320,height:740});
 await page.locator('.side-nav').getByRole('link',{name:'Oggi',exact:true}).click();
 const button=page.getByRole('button',{name:'Scegli il locale',exact:true});await button.focus();await page.keyboard.press('Enter');
 await expect(page.getByRole('dialog')).toBeVisible();
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 await page.keyboard.press('Escape');await expect(button).toBeFocused();
});

test('choice drafts stay separate when switching cities',async({page,request})=>{
 const me=await(await request.get('http://127.0.0.1:8787/v1/me',{headers})).json(),first=me.groups[0].id;
 const second=await(await request.post('http://127.0.0.1:8787/v1/groups',{headers,data:{name:'Seconda città'}})).json();
 await page.addInitScript(id=>localStorage.setItem('friday-group',id),first);
 await login(page);await choice(page);
 await page.getByRole('dialog').getByRole('link',{name:'Come funziona?',exact:true}).click();
 await page.locator('.side-nav').getByRole('link',{name:'Impostazioni',exact:true}).click();
 await page.getByRole('combobox',{name:'Gruppo',exact:true}).selectOption(second.id);
 await page.locator('.side-nav').getByRole('link',{name:'Oggi',exact:true}).click();
 await expect(page.locator('.turn-card h1')).toHaveText('Configura la rotazione per iniziare');
 await expect(page.getByRole('dialog')).toHaveCount(0);
 await page.locator('.side-nav').getByRole('link',{name:'Impostazioni',exact:true}).click();
 await page.getByRole('combobox',{name:'Gruppo',exact:true}).selectOption(first);
 await page.locator('.side-nav').getByRole('link',{name:'Oggi',exact:true}).click();
 await expect(page.getByRole('dialog')).toBeVisible();
 await expect(page.getByLabel('Nome del locale',{exact:true})).toHaveValue('Bozza privata');
});

test('manual suggestions reuse a selected branch without merging names automatically',async({page,request})=>{
 const me=await(await request.get('http://127.0.0.1:8787/v1/me',{headers})).json(),gid=me.groups[0].id;
 const state=await(await request.get(`http://127.0.0.1:8787/v1/groups/${gid}`,{headers})).json();
 const order=await(await request.post(`http://127.0.0.1:8787/v1/groups/${gid}/turns/${state.turn.id}/orders`,{headers,data:{venue:{name:'Caffè Roma',municipalityCode:'058091',menuUrl:'https://www.justeat.it/restaurants-caffe-roma/menu'},mealDate:'2026-12-04',cutoffAt:'2026-12-04T12:00:00Z'}})).json();
 await request.delete(`http://127.0.0.1:8787/v1/groups/${gid}/orders/${order.id}`,{headers});
 await login(page);await choice(page);
 await page.getByLabel('Nome del locale',{exact:true}).fill('caffe');
 const suggestion=page.locator('.venue-suggestions').getByRole('button',{name:/^Caffè Roma · Roma/});
 await expect(suggestion).toBeVisible();await suggestion.click();
 await expect(page.getByLabel('Nome del locale',{exact:true})).toHaveValue('Caffè Roma');
 await page.getByRole('button',{name:'Pubblica l’ordine di gruppo',exact:true}).click();
 await expect(page.locator('.turn-card h1')).toContainText('Caffè Roma');
 const venues=await(await request.get(`http://127.0.0.1:8787/v1/groups/${gid}/venues`,{headers})).json();
 expect(venues).toHaveLength(1);
});

test('help loads its checklist when the selected group arrives after navigation',async({page,request})=>{
 const me=await(await request.get('http://127.0.0.1:8787/v1/me',{headers})).json();await page.addInitScript(id=>localStorage.setItem('friday-group',id),me.groups[0].id);
 const second=await(await request.post('http://127.0.0.1:8787/v1/groups',{headers,data:{name:'Seconda città'}})).json();
 await login(page);await page.locator('.side-nav').getByRole('link',{name:'Impostazioni',exact:true}).click();
 let release!:()=>void;const hold=new Promise<void>(resolve=>release=resolve);
 await page.route(`**/v1/groups/${second.id}`,async route=>{if(route.request().method()==='GET')await hold;await route.continue();});
 await page.route(`**/v1/groups/${second.id}/workspace`,route=>route.fulfill({json:{connection:{state:'updated'},syncEnabled:true}}));
 await page.getByRole('combobox',{name:'Gruppo',exact:true}).selectOption(second.id);
 await page.locator('.side-nav').getByRole('link',{name:'Aiuto',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Aiuto',exact:true})).toBeVisible();release();
 await expect(page.locator('#sheet h2')).toContainText('Completato');
});

for(const expired of [false,true])test(`late ${expired?'401':'group response'} from an old session cannot replace the new account`,async({page})=>{
 await login(page);await choice(page);
 let release!:()=>void,started!:()=>void,held=false;
 const hold=new Promise<void>(resolve=>release=resolve),waiting=new Promise<void>(resolve=>started=resolve);
 await page.route(/\/v1\/groups\/[^/]+$/,async route=>{
  if(held||route.request().method()!=='GET'){await route.continue();return;}
  held=true;const response=await route.fetch();started();await hold;
  if(expired)await route.fulfill({status:401,json:{error:{code:'UNAUTHENTICATED'}}});
  else await route.fulfill({response});
 });
 await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await waiting;
 await page.route('**/turns/*/orders',r=>r.fulfill({status:401,json:{error:{code:'UNAUTHENTICATED'}}}));
 await page.getByRole('button',{name:'Pubblica l’ordine di gruppo',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Entra con il tuo account Google'})).toBeVisible();
 await page.evaluate(()=>{(window as any).__googleCallback({credential:'fixture-b'});});
 await expect(page.locator('.turn-card h1')).toContainText('Giulia Rossi');
 const delivered=page.waitForResponse(r=>/\/v1\/groups\/[^/]+$/.test(r.url())&&r.request().method()==='GET');release();await delivered;
 await expect(page.locator('.turn-card h1')).toContainText('Giulia Rossi');
 await expect(page.getByRole('button',{name:'Scegli il locale',exact:true})).toHaveCount(0);
});
