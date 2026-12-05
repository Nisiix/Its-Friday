import {test,expect} from '@playwright/test';import {login} from './helpers.ts';
test.beforeEach(async({request})=>{await request.post('http://127.0.0.1:8787/__fixture/reset');await request.post('http://127.0.0.1:8787/__fixture/prepare');});
// The app serves only office groups: the landing explains the two roles in one section and nothing offers a lunch logged alone.
for(const width of [320,1280])test(`${width}px: the landing section «In ufficio» explains who organises and who has lunch, reached from the page sections`,async({page})=>{
  await page.setViewportSize({width,height:800});await page.goto('/');
  const section=page.locator('section#in-ufficio');
  await expect(section.getByRole('heading',{level:2})).toHaveText('In ufficio');
  await expect(section.getByRole('heading',{level:3})).toHaveText(['Chi organizza','Chi pranza']);
  await expect(page.getByText(/Da solo|per conto tuo|Registra un pranzo/)).toHaveCount(0);
  if(width<=1150)await page.getByRole('button',{name:'Apri il menu',exact:true}).click();
  await page.getByRole('navigation',{name:'Sezioni della pagina'}).filter({visible:true}).getByRole('link',{name:'In ufficio',exact:true}).click();
  await expect.poll(async()=>{const r=await section.getByRole('heading',{level:2}).boundingBox();return !!r&&r.y>=0&&r.y<800;}).toBeTruthy();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});
test('the guide of a person without a group starts from the town and the group: no step logs a lunch alone',async({page})=>{
  await login(page,'c');await page.goto('/#/app/guida');
  await expect(page.locator('.guide-step h2')).toHaveText([/^Il tuo comune/,/^Crea gruppo/,/^Rotazione/,/^Invito/,/^Scegli il locale/,/^La tua richiesta/,/^I miei pranzi/]);
  await expect(page.locator('.guide-step').filter({hasText:/Registra|per conto tuo|da solo, senza gruppo/})).toHaveCount(0);
});
test('in German the page Heute without a group explains the group and leads to Gruppe, never showing catalogue keys',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('friday-language','de'));await page.setViewportSize({width:320,height:740});await login(page,'c');
  await expect(page.getByText(/^Um das Mittagessen mit deinen Kollegen zu organisieren, brauchst du eine Gruppe\./)).toBeVisible();
  const create=page.getByRole('link',{name:'Gruppe erstellen',exact:true});expect((await create.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(await page.locator('main').innerText()).not.toMatch(/\b(groupHint|createGroup|dashboard)\b/);
  await create.click();await expect(page).toHaveURL(/#\/app\/gruppo/);
});
test('privacy says the old lunches logged on one\'s own are stored but no longer shown',async({page})=>{
  await page.goto('/#/privacy');await expect(page.locator('article.reading')).toContainText('restano conservati ma non si vedono più nell’app');await expect(page.locator('article.reading')).not.toContainText('visibili solo a te');
});
