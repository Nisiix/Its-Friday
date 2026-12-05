import{test,expect,type Page,type APIRequestContext}from'@playwright/test';import{google,login,selectLanguage,setTheme,venueOptions}from'./helpers.ts';
// Who pays a group order: chosen when publishing, remembered for the next order, shown in «I miei pranzi»,
// and the payer ticks who gave the money back. Optional screenshots: CHI_PAGA_SHOTS=/folder/
const now=Date.parse('2026-12-04T10:00:00Z'),api='http://127.0.0.1:8787/v1',shots=process.env.CHI_PAGA_SHOTS;
const auth=(who:string)=>({Authorization:`Bearer fixture-${who}`,'Idempotency-Key':crypto.randomUUID()});
const reopen=async(page:Page,path:string)=>{await page.locator('.dock').getByRole('link',{name:'Oggi',exact:true}).click();await page.goto(path);};
const fits=(page:Page)=>expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
const shot=async(page:Page,name:string)=>{if(shots)await page.screenshot({path:`${shots}${name}.png`,animations:'disabled'});};
let seed:{groupId:string;a:string;b:string};
test.beforeEach(async({request,page})=>{
 await request.post('http://127.0.0.1:8787/__fixture/reset');await request.post('http://127.0.0.1:8787/__fixture/time',{data:{now}});
 seed=await(await request.post('http://127.0.0.1:8787/__fixture/prepare')).json();await page.clock.install({time:new Date(now)});
});
async function publishPaidByMarco(request:APIRequestContext){
 const state=await(await request.get(`${api}/groups/${seed.groupId}`,{headers:auth('a')})).json();
 const order=await(await request.post(`${api}/groups/${seed.groupId}/turns/${state.turn.id}/orders`,{headers:auth('a'),data:{venue:{name:'Trattoria del Ponte',municipalityCode:'058091',menuUrl:'https://www.justeat.it/restaurants-ponte/menu'},mealDate:'2026-12-04',cutoffAt:'2026-12-04T12:00:00Z',payment:{mode:'one',payerId:seed.b}}})).json();
 for(const [who,itemsText,priceCents] of [['a','Carbonara',1150],['b','Insalata',850]] as const)expect((await request.post(`${api}/groups/${seed.groupId}/orders/${order.id}/meal-requests`,{headers:auth(who),data:{itemsText,priceCents}})).ok()).toBeTruthy();
 return order;
}

test('the choice dialog asks who pays, proposes «each pays» the first time and the last choice afterwards',async({page})=>{
 await page.setViewportSize({width:390,height:844});await login(page);
 await page.getByRole('button',{name:'Scegli il locale',exact:true}).click();const dialog=page.getByRole('dialog');
 const who=dialog.getByRole('group',{name:'Chi paga',exact:true});
 await expect(who.getByRole('radio',{name:'Ognuno paga la sua parte',exact:true})).toBeChecked();
 await expect(who.getByRole('combobox',{name:'Chi paga per tutti',exact:true})).toHaveCount(0);
 await who.getByRole('radio',{name:'Una persona paga per tutti',exact:true}).check();
 // The person filling the form is proposed first.
 await expect(who.getByRole('combobox',{name:'Chi paga per tutti',exact:true})).toHaveValue(seed.a);
 await who.getByRole('combobox',{name:'Chi paga per tutti',exact:true}).selectOption({label:'Marco Bianchi'});
 const option=venueOptions(dialog).first();
 await option.getByRole('combobox',{name:'Comune',exact:true}).fill('Roma');await option.getByRole('option',{name:/^Roma \(RM\)/}).click();
 await option.getByLabel('Nome del locale',{exact:true}).fill('Trattoria del Ponte');await option.getByLabel('Link del menu',{exact:true}).fill('https://www.justeat.it/restaurants-ponte/menu');
 await page.getByLabel('Data del pranzo',{exact:true}).fill('2026-12-04');await page.getByLabel('Raccogli le richieste entro',{exact:true}).fill('2026-12-04T13:00');
 await fits(page);await who.scrollIntoViewIfNeeded();await shot(page,'1-scelta-chi-paga-390');
 await dialog.getByRole('button',{name:'Pubblica l’ordine di gruppo',exact:true}).click();
 await expect(page.getByText('Chi paga: Marco Bianchi, per tutti',{exact:true})).toBeVisible();
 // Withdraw and choose again: the group's last choice comes back.
 await page.getByRole('link',{name:'Invia la mia richiesta',exact:true}).click();page.once('dialog',d=>d.accept());
 await page.getByRole('button',{name:'Ritira l’ordine di gruppo',exact:true}).click();
 await page.locator('.dock').getByRole('link',{name:'Oggi',exact:true}).click();
 await page.getByRole('button',{name:'Scegli il locale',exact:true}).click();
 await expect(who.getByRole('radio',{name:'Una persona paga per tutti',exact:true})).toBeChecked();
 await expect(who.getByRole('combobox',{name:'Chi paga per tutti',exact:true})).toHaveValue(seed.b);
});

test('the payer sees every request, ticks who paid back, and the ticks start over when the payer changes',async({page,request})=>{
 const order=await publishPaidByMarco(request);
 await page.setViewportSize({width:390,height:844});await login(page,'b');
 await page.goto(`/#/gruppi/${seed.groupId}/ordini/${order.id}`);
 await expect(page.getByText('Chi paga: Tu, per tutti',{exact:true})).toBeVisible();
 // Marco did not choose the venue and is not an admin: he cannot change who pays.
 await expect(page.getByRole('button',{name:'Cambia chi paga',exact:true})).toHaveCount(0);
 await expect(page.getByText(/^Paghi tu per tutti: qui trovi/)).toBeVisible();
 const back=page.getByRole('checkbox',{name:/ti ha restituito i soldi$/});await expect(back).toHaveCount(1);
 await expect(page.getByText('Soldi restituiti: 0 su 1',{exact:true})).toBeVisible();
 await back.check();await expect(page.getByText('Soldi restituiti: 1 su 1',{exact:true})).toBeVisible();
 await reopen(page,`/#/gruppi/${seed.groupId}/ordini/${order.id}`);await expect(page.getByRole('checkbox',{name:/ti ha restituito i soldi$/})).toBeChecked();
 await fits(page);await page.getByText('Soldi restituiti: 1 su 1',{exact:true}).scrollIntoViewIfNeeded();await shot(page,'2-ordine-chi-paga-spunte-390');
 // Giulia (venue chooser) does not see the ticks, then changes the payer to herself: the ticks start over.
 const ticks=await(await request.get(`${api}/groups/${seed.groupId}/orders/${order.id}`,{headers:auth('a')})).json();expect(ticks.repaid).toBeUndefined();
 expect((await request.put(`${api}/groups/${seed.groupId}/orders/${order.id}/payment`,{headers:auth('a'),data:{mode:'one',payerId:seed.a}})).ok()).toBeTruthy();
 await reopen(page,`/#/gruppi/${seed.groupId}/ordini/${order.id}`);await expect(page.getByText('Chi paga: Giulia Rossi, per tutti',{exact:true})).toBeVisible();
 await expect(page.getByRole('checkbox',{name:/ti ha restituito i soldi$/})).toHaveCount(0);
 const giulia=await(await request.get(`${api}/groups/${seed.groupId}/orders/${order.id}`,{headers:auth('a')})).json();expect(giulia.repaid).toEqual([]);
});

for(const [who,line,amount,name] of [['b','Hai pagato per 2 richieste · la tua parte: 8,50 €','20,00 €','3-riepilogo-chi-paga-390'],['a','Pagato da Marco Bianchi: non conta nel tuo totale · la tua parte: 11,50 €','0,00 €','4-riepilogo-chi-non-paga-390']])
 test(`«I miei pranzi» for ${who}: the payer counts the whole order, the others count zero`,async({page,request})=>{
  await publishPaidByMarco(request);
  await page.setViewportSize({width:390,height:844});await login(page,who);
  await page.locator('.dock').getByRole('link',{name:'I miei pranzi',exact:true}).click();
  await expect(page.getByText(line,{exact:true})).toBeVisible();
  await expect(page.locator('.order-row').getByText(amount,{exact:true})).toBeVisible();
  await expect(page.locator('p',{hasText:'Totale speso'}).locator('strong')).toHaveText(amount);
  await fits(page);await page.getByText(line,{exact:true}).scrollIntoViewIfNeeded();await shot(page,name);
 });

// On a phone the landing keeps theme and language in its side menu: they are chosen at desktop width, then the page shrinks to 320 px.
test('the venue chooser changes who pays from the order page after the deadline, on 320 px and in the dark theme',async({page,request})=>{
 const order=await publishPaidByMarco(request);
 await request.post('http://127.0.0.1:8787/__fixture/time',{data:{now:Date.parse('2026-12-04T15:00:00Z')}});
 await page.clock.setFixedTime(new Date('2026-12-04T15:00:00Z'));
 await google(page);await page.goto('/#/accedi');await setTheme(page,'dark');await page.getByRole('button',{name:'Accedi con Google',exact:true}).click();await page.waitForURL(/#\/app/);await page.setViewportSize({width:320,height:740});await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
 await page.goto(`/#/gruppi/${seed.groupId}/ordini/${order.id}`);
 await expect(page.getByText('Chi paga: Marco Bianchi, per tutti',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Cambia chi paga',exact:true}).click();
 await page.getByRole('radio',{name:'Ognuno paga la sua parte',exact:true}).check();await fits(page);await shot(page,'5-cambia-chi-paga-320-scuro');
 await page.getByRole('button',{name:'Salva',exact:true}).click();
 await expect(page.getByText('Hai cambiato chi paga questo ordine di gruppo.',{exact:true})).toBeVisible();
 await expect(page.getByText('Chi paga: Ognuno paga la sua parte',{exact:true})).toBeVisible();await fits(page);
 const group=await(await request.get(`${api}/groups/${seed.groupId}`,{headers:auth('a')})).json();expect(group.group.payment).toEqual({mode:'each'});
});

test('German, 320 px: the «Wer zahlt» choice and the order line fit without horizontal scrolling',async({page,request})=>{
 const order=await publishPaidByMarco(request);
 await google(page,'b');await page.goto('/#/accedi');await selectLanguage(page,'de');
 await page.getByRole('button',{name:'Accedi con Google',exact:true}).click();await page.waitForURL(/#\/app/);await page.setViewportSize({width:320,height:740});
 await page.goto(`/#/gruppi/${seed.groupId}/ordini/${order.id}`);
 await expect(page.getByText('Wer zahlt: Du, für alle',{exact:true})).toBeVisible();
 await expect(page.getByRole('checkbox',{name:/hat dir das Geld zurückgegeben$/})).toHaveCount(1);await fits(page);
 await page.locator('.dock').getByRole('link').nth(1).click();
 await expect(page.getByText('Du hast 2 Bestellwünsche bezahlt · dein Anteil: 8,50 €',{exact:true})).toBeVisible();await fits(page);
});
