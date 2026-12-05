import {test,expect} from '@playwright/test';import {login} from './helpers.ts';
test.beforeEach(async({request})=>{await request.post('http://127.0.0.1:8787/__fixture/reset');await request.post('http://127.0.0.1:8787/__fixture/prepare');});
test('town preference: found from the position, saved on the account and used by the forms',async({page,context})=>{
  await context.grantPermissions(['geolocation']);await context.setGeolocation({latitude:41.893,longitude:12.483});
  await login(page,'c');const form=page.getByRole('combobox',{name:'Comune',exact:true});await expect(form).toHaveValue('');
  await page.getByRole('button',{name:'Il tuo comune: Scegli il comune',exact:true}).click();await page.getByRole('button',{name:'Usa la mia posizione',exact:true}).click();
  await expect(page.getByText(/^Il più vicino è Roma\./)).toBeVisible();await page.getByRole('button',{name:'Salva Roma (RM)',exact:true}).click();
  await expect(page.getByText('Comune salvato: Roma',{exact:true})).toBeVisible();await expect(form).toHaveValue('Roma');
  await page.goto('about:blank');await login(page,'c');await expect(page.getByRole('button',{name:'Il tuo comune: Roma',exact:true})).toBeVisible();await expect(page.getByRole('combobox',{name:'Comune',exact:true})).toHaveValue('Roma');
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
