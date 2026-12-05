import{test,expect}from'@playwright/test';import{login}from'./helpers.ts';
test.beforeEach(async({request})=>{await request.post('http://127.0.0.1:8787/__fixture/reset');await request.post('http://127.0.0.1:8787/__fixture/prepare');});
test('without a group the dashboard offers the personal order and groups are created only from Gruppo',async({page})=>{
  await login(page,'c');const nav=page.locator('.side-nav');
  await expect(page.getByRole('heading',{name:'Ordine individuale',exact:true})).toBeVisible();await expect(page.getByLabel('Nome del gruppo',{exact:true})).toHaveCount(0);
  await nav.getByRole('link',{name:'Impostazioni',exact:true}).click();await expect(page.getByRole('heading',{name:'Impostazioni',exact:true})).toBeVisible();await expect(page.getByLabel('Nome del gruppo',{exact:true})).toHaveCount(0);
  await nav.getByRole('link',{name:'Gruppo',exact:true}).click();
  await expect(page.getByLabel('Link o codice dell’invito',{exact:true})).toBeVisible();
  await page.getByLabel('Nome del gruppo',{exact:true}).fill('Sede Torino');
  await page.getByRole('button',{name:'Crea gruppo',exact:true}).click();
  await expect(page.locator('.page-heading')).toContainText('Sede Torino');
  await expect(page.getByLabel('Nome del gruppo',{exact:true})).toBeHidden();
  await expect(page.getByText('Crea un altro gruppo o entra in uno esistente',{exact:true})).toBeVisible();
  await nav.getByRole('link',{name:'Oggi',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Ordine individuale',exact:true})).toHaveCount(0);
});
test('a group created in admin-only mode keeps that mode in the group settings',async({page})=>{
  await login(page,'c');await page.goto('/#/app/gruppo');
  await page.getByLabel('Nome del gruppo',{exact:true}).fill('Sede Bari');
  await page.getByRole('radio',{name:/^Solo il creatore del gruppo/}).check();
  await page.getByRole('button',{name:'Crea gruppo',exact:true}).click();
  await expect(page.locator('.page-heading')).toContainText('Sede Bari');
  await expect(page.getByRole('radio',{name:/^Solo il creatore del gruppo/})).toBeChecked();
  await expect(page.getByLabel('Ruota per',{exact:true})).toHaveCount(0);
});
test('a new user without a group logs a private order and finds it in the summary with its total',async({page})=>{
  await login(page,'c');
  await page.getByRole('combobox',{name:'Comune',exact:true}).fill('Roma');await page.getByRole('option',{name:/^Roma \(RM\)/}).click();
  await page.getByLabel('Link del menu',{exact:true}).fill('https://www.justeat.it/restaurants-prova/menu');await page.getByLabel('Nome del locale',{exact:true}).fill('Trattoria privata');
  await page.getByLabel('Cosa ho preso',{exact:true}).fill('Carbonara');await page.getByLabel('Prezzo (€)',{exact:true}).fill('12,50');await page.getByRole('radio',{name:'4 stelle su 5',exact:true}).check();await page.getByRole('button',{name:'Registra l’ordine',exact:true}).click();
  await expect(page).toHaveURL(/#\/app\/miei-ordini/);await expect(page.getByText('Trattoria privata')).toBeVisible();await expect(page.locator('.summary-total')).toContainText('12,50');await expect(page.locator('.summary-total')).toContainText('1 ordine');
  await page.getByRole('button',{name:'Modifica',exact:true}).click();await expect(page.getByLabel('Nome del locale',{exact:true})).toHaveValue('Trattoria privata');await page.getByLabel('Prezzo (€)',{exact:true}).fill('13');await page.getByRole('button',{name:'Salva',exact:true}).click();await expect(page.locator('.summary-total')).toContainText('13,00');
  await page.locator('.summary select').first().selectOption('year');await page.getByLabel('Anno',{exact:true}).fill('2020');await expect(page.getByText('Trattoria privata')).toHaveCount(0);
});
test('a group member logs a personal order: the summary splits it from the group meal and can merge both in one list',async({page,request})=>{
  const now=Date.parse('2026-12-04T10:00:00Z');await request.post('http://127.0.0.1:8787/__fixture/reset');await request.post('http://127.0.0.1:8787/__fixture/time',{data:{now}});const seed=await(await request.post('http://127.0.0.1:8787/__fixture/prepare')).json();
  const headers={Authorization:'Bearer fixture-a'},base=`http://127.0.0.1:8787/v1/groups/${seed.groupId}`,state=await(await request.get(base,{headers})).json();
  const order=await(await request.post(`${base}/turns/${state.turn.id}/orders`,{headers:{...headers,'Idempotency-Key':'summary-order-1'},data:{venue:{name:'Pizzeria di gruppo',municipalityCode:'058091',menuUrl:'https://www.justeat.it/restaurants-gruppo/menu'},mealDate:'2026-12-04',cutoffAt:'2026-12-04T12:00:00Z'}})).json();
  expect((await request.post(`${base}/orders/${order.id}/meal-requests`,{headers:{...headers,'Idempotency-Key':'summary-meal-1'},data:{itemsText:'Margherita',priceCents:800}})).ok()).toBeTruthy();
  await page.clock.install({time:new Date(now)});await login(page);
  await page.getByRole('link',{name:'Registra un ordine individuale',exact:true}).click();await expect(page.locator('form.personal-order')).toBeFocused();await expect(page.getByRole('radio',{checked:true})).toHaveCount(0);await page.getByRole('combobox',{name:'Comune',exact:true}).fill('Roma');await page.getByRole('option',{name:/^Roma \(RM\)/}).click();
  await page.getByLabel('Nome del locale',{exact:true}).fill('Bar sotto casa');await page.getByLabel('Link del menu',{exact:true}).fill('https://www.justeat.it/restaurants-bar/menu');await page.getByLabel('Cosa ho preso',{exact:true}).fill('Tramezzino');await page.getByLabel('Prezzo (€)',{exact:true}).fill('4,50');await page.getByRole('radio',{name:'4 stelle su 5',exact:true}).check();await page.getByRole('button',{name:'Registra l’ordine',exact:true}).click();
  await expect(page.locator('.summary-total')).toContainText('12,50');await expect(page.locator('.summary-list')).toHaveCount(2);
  await expect(page.locator('.message.success')).toHaveText('Ordine individuale salvato');await page.clock.fastForward(5000);await expect(page.locator('.message.success')).toHaveCount(0);
  await page.getByLabel('Elenco unico, senza sezioni',{exact:true}).check();await expect(page.locator('.summary-list')).toHaveCount(1);await expect(page.locator('.summary-list .order-row')).toHaveCount(2);
});
