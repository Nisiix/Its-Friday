import {test,expect} from '@playwright/test';import {login} from './helpers.ts';
test.beforeEach(async({request})=>{await request.post('http://127.0.0.1:8787/__fixture/reset');await request.post('http://127.0.0.1:8787/__fixture/prepare');});
test('town preference: found from the position, saved on the account and used by the forms',async({page,context})=>{
  await context.grantPermissions(['geolocation']);await context.setGeolocation({latitude:41.893,longitude:12.483});
  await login(page,'c');const form=page.locator('form.personal-order .fixed-town strong');await expect(form).toHaveCount(0);
  await page.getByRole('button',{name:'Il tuo comune: Scegli il comune',exact:true}).click();await page.getByRole('button',{name:'Usa la mia posizione',exact:true}).click();
  await expect(page.getByText(/^Il più vicino è Roma\./)).toBeVisible();await page.getByRole('button',{name:'Salva Roma (RM)',exact:true}).click();
  await expect(page.getByText('Comune salvato: Roma',{exact:true})).toBeVisible();await expect(form).toHaveText('Roma');
  await page.goto('about:blank');await login(page,'c');await expect(page.getByRole('button',{name:'Il tuo comune: Roma',exact:true})).toBeVisible();await expect(form).toHaveText('Roma');
});
test('town preference: a denied position explains what to do; chosen by name, used by the dialog and removed',async({page})=>{
  await page.addInitScript(()=>{navigator.geolocation.getCurrentPosition=(_ok,fail)=>fail?.({code:1,PERMISSION_DENIED:1,POSITION_UNAVAILABLE:2,TIMEOUT:3,message:''} as GeolocationPositionError);});
  await login(page);await page.getByRole('button',{name:'Il tuo comune: Scegli il comune',exact:true}).click();await page.getByRole('button',{name:'Usa la mia posizione',exact:true}).click();await expect(page.getByText(/^Il permesso di usare la posizione è negato/)).toBeVisible();
  const search=page.getByRole('dialog',{name:'Il tuo comune'}).getByRole('combobox',{name:'Comune',exact:true});await search.fill('Milano');await page.getByRole('option',{name:/^Milano \(MI\)/}).click();
  await expect(page.getByRole('button',{name:'Il tuo comune: Milano',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Scegli il locale',exact:true}).click();await expect(page.getByRole('dialog').getByRole('combobox',{name:'Comune',exact:true}).first()).toHaveValue('Milano');await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Il tuo comune: Milano',exact:true}).click();await page.getByRole('button',{name:'Togli il comune',exact:true}).click();await expect(page.getByRole('button',{name:'Il tuo comune: Scegli il comune',exact:true})).toBeVisible();
});
test('town panel on a short phone: every proposal and the remove button stay reachable; abroad nothing is proposed',async({page,context})=>{
  await page.setViewportSize({width:320,height:568});await context.grantPermissions(['geolocation']);await context.setGeolocation({latitude:45.535,longitude:9.235});
  await login(page,'c');await page.getByRole('button',{name:'Il tuo comune: Scegli il comune',exact:true}).click();await page.getByRole('button',{name:'Usa la mia posizione',exact:true}).click();
  const proposals=page.locator('.town-nearby button');await expect(proposals).toHaveCount(3);await expect(proposals.first()).toHaveText('Salva Sesto San Giovanni (MI)');await proposals.first().click();
  await page.getByRole('button',{name:'Il tuo comune: Sesto San Giovanni',exact:true}).click();await expect(page.locator('.town-panel')).toContainText('Il tuo comune: Sesto San Giovanni');await page.getByRole('button',{name:'Usa la mia posizione',exact:true}).click();await expect(proposals).toHaveCount(3);
  const remove=page.getByRole('button',{name:'Togli il comune',exact:true});await remove.scrollIntoViewIfNeeded();const box=(await remove.boundingBox())!;expect(box.y+box.height).toBeLessThanOrEqual(568);
  await page.keyboard.press('Escape');await page.evaluate(()=>{navigator.geolocation.getCurrentPosition=ok=>ok({coords:{latitude:48.85,longitude:2.35}} as GeolocationPosition);});
  await page.getByRole('button',{name:'Il tuo comune: Sesto San Giovanni',exact:true}).click();await page.getByRole('button',{name:'Usa la mia posizione',exact:true}).click();await expect(page.getByText(/^La tua posizione non è vicina a nessun comune italiano/)).toBeVisible();await expect(proposals).toHaveCount(0);
});
// The personal lunch has no town field: it shows the header town and opens the header panel to change it.
async function fillLunch(page:import('@playwright/test').Page){
  await page.getByLabel('Link del menu',{exact:true}).fill('https://www.justeat.it/restaurants-trattoria-privata/menu');await page.getByLabel('Cosa ho preso',{exact:true}).fill('Carbonara');await page.getByLabel('Prezzo (€)',{exact:true}).fill('12,50');await page.getByRole('radio',{name:'4 stelle su 5',exact:true}).check();
}
const townError='Per registrare il pranzo scegli prima il tuo comune, nel riquadro aperto in alto.';
test('personal lunch: a town removed from the header after the form opened is no longer used and saving asks for it again',async({page})=>{
  await login(page,'c');const town=page.locator('form.personal-order .fixed-town');const panel=page.getByRole('dialog',{name:'Il tuo comune'});
  await town.getByRole('button',{name:'Scegli il comune',exact:true}).click();await panel.getByRole('combobox',{name:'Comune',exact:true}).fill('Roma');await panel.getByRole('option',{name:/^Roma \(RM\)/}).click();
  await expect(town.locator('strong')).toHaveText('Roma');await expect(town.getByRole('button',{name:'Cambia comune',exact:true})).toBeFocused();
  await page.getByRole('button',{name:'Il tuo comune: Roma',exact:true}).click();await panel.getByRole('button',{name:'Togli il comune',exact:true}).click();
  await expect(town.locator('strong')).toHaveCount(0);await expect(town).not.toContainText('Roma');await expect(town.getByRole('button',{name:'Scegli il comune',exact:true})).toBeVisible();await expect(town.getByRole('button',{name:'Cambia comune',exact:true})).toHaveCount(0);
  await fillLunch(page);await page.getByRole('button',{name:'Registra il pranzo',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText(townError);await expect(panel).toBeVisible();await expect(panel.getByRole('combobox',{name:'Comune',exact:true})).toBeFocused();
  await expect(page).not.toHaveURL(/miei-ordini/);
});
test('personal lunch: after the town is chosen from the save error, focus goes back to the save button',async({page})=>{
  await login(page,'c');const panel=page.getByRole('dialog',{name:'Il tuo comune'});await fillLunch(page);
  const save=page.getByRole('button',{name:'Registra il pranzo',exact:true});await save.click();await expect(page.getByRole('alert')).toContainText(townError);
  await panel.getByRole('combobox',{name:'Comune',exact:true}).fill('Milano');await panel.getByRole('option',{name:/^Milano \(MI\)/}).click();
  await expect(panel).toHaveCount(0);await expect(save).toBeFocused();await expect(page.locator('form.personal-order .fixed-town strong')).toHaveText('Milano');
  // The values typed before the error are kept: one more press saves the lunch in the chosen town.
  await save.click();await expect(page).toHaveURL(/#\/app\/miei-ordini/);await expect(page.getByText('Trattoria Privata')).toBeVisible();
});
test('personal lunch on a 320 px phone: a long town name does not scroll sideways and the change button stays 44 px tall',async({page})=>{
  await page.setViewportSize({width:320,height:740});await login(page,'c');const town=page.locator('form.personal-order .fixed-town');const panel=page.getByRole('dialog',{name:'Il tuo comune'});
  await town.getByRole('button',{name:'Scegli il comune',exact:true}).click();await expect(panel).toBeVisible();await panel.getByRole('combobox',{name:'Comune',exact:true}).fill('San Giovanni in Fiore');await panel.getByRole('option',{name:/^San Giovanni in Fiore \(CS\)/}).click();
  await expect(town.locator('strong')).toHaveText('San Giovanni in Fiore');const change=town.getByRole('button',{name:'Cambia comune',exact:true});await expect(change).toBeFocused();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  const box=(await change.boundingBox())!;expect(box.height).toBeGreaterThanOrEqual(44);expect(box.x+box.width).toBeLessThanOrEqual(320);
  const name=(await town.locator('strong').boundingBox())!;expect(name.x+name.width).toBeLessThanOrEqual(320);
});
const lunchTexts={de:{choose:'Ort wählen',help:'Das Mittagessen verwendet den oben',error:'Um das Mittagessen zu erfassen, wähle zuerst deinen Ort im oben geöffneten Feld.'},en:{choose:'Choose your town',help:'The lunch uses the town chosen with the button at the top',error:'To log the lunch, first choose your town in the panel open at the top.'}};
for(const [language,texts] of Object.entries(lunchTexts))test(`personal lunch in ${language}: the town box and the save error are translated, never catalogue keys`,async({page})=>{
  await page.addInitScript(l=>localStorage.setItem('friday-language',l),language);await login(page,'c');const town=page.locator('form.personal-order .fixed-town');
  await expect(town.getByRole('button',{name:texts.choose,exact:true})).toBeVisible();await expect(town).toContainText(texts.help);
  const form=page.locator('form.personal-order');await form.locator('input[type=url]').fill('https://www.justeat.it/restaurants-trattoria-privata/menu');await form.locator('textarea').first().fill('Carbonara');await form.locator('input[inputmode=decimal]').fill('12,50');await form.getByRole('radio').nth(3).check();await form.locator('button.primary').click();
  await expect(page.getByRole('alert')).toContainText(texts.error);
  for(const text of [await form.innerText(),await page.getByRole('alert').innerText(),await page.locator('#town-panel').innerText()])expect(text).not.toMatch(/\b(town|where|what|personal|register)[A-Z]\w*/);
});
