import{test,expect}from'@playwright/test';import{login}from'./helpers.ts';
test.beforeEach(async({request})=>{await request.post('http://127.0.0.1:8787/__fixture/reset');await request.post('http://127.0.0.1:8787/__fixture/prepare');});
test('without a group, menu sections show one empty state and only Gruppo asks to create it',async({page})=>{
  await login(page,'c');const nav=page.locator('.side-nav');
  for(const name of ['Dashboard','I miei ordini','Impostazioni']){
    await nav.getByRole('link',{name,exact:true}).click();
    await expect(page.locator('.empty-group')).toContainText('Questa sezione si attiva quando fai parte di un gruppo.');
    await expect(page.getByLabel('Nome del gruppo',{exact:true})).toHaveCount(0);
  }
  await page.locator('.empty-group').getByRole('link',{name:'Crea gruppo',exact:true}).click();
  await expect(page).toHaveURL(/#\/app\/gruppo$/);
  await expect(page.getByLabel('Invito',{exact:true})).toBeVisible();
  await page.getByLabel('Nome del gruppo',{exact:true}).fill('Sede Torino');
  await page.getByRole('button',{name:'Crea gruppo',exact:true}).click();
  await expect(page.locator('.page-heading')).toContainText('Sede Torino');
  await expect(page.getByLabel('Nome del gruppo',{exact:true})).toBeHidden();
  await expect(page.getByText('Crea o raggiungi un altro gruppo',{exact:true})).toBeVisible();
  await nav.getByRole('link',{name:'Dashboard',exact:true}).click();
  await expect(page.locator('.empty-group')).toHaveCount(0);
});
test('a group created in admin-only mode keeps that mode in the group settings',async({page})=>{
  await login(page,'c');await page.goto('/#/app/gruppo');
  await page.getByLabel('Nome del gruppo',{exact:true}).fill('Sede Bari');
  await page.getByRole('radio',{name:/^Solo amministratore/}).check();
  await page.getByRole('button',{name:'Crea gruppo',exact:true}).click();
  await expect(page.locator('.page-heading')).toContainText('Sede Bari');
  await expect(page.getByRole('radio',{name:/^Solo amministratore/})).toBeChecked();
  await expect(page.getByLabel('Rotazione',{exact:true})).toHaveCount(0);
});
