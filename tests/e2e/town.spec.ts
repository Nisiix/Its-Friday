import {test,expect} from '@playwright/test';import {login} from './helpers.ts';
test.beforeEach(async({request})=>{await request.post('http://127.0.0.1:8787/__fixture/reset');await request.post('http://127.0.0.1:8787/__fixture/prepare');});
test('town preference: found from the position, saved on the account and used by the forms',async({page,context})=>{
  await context.grantPermissions(['geolocation']);await context.setGeolocation({latitude:41.893,longitude:12.483});
  await login(page,'c');const form=page.getByRole('combobox',{name:'Comune',exact:true});await expect(form).toHaveValue('');
  await page.getByRole('button',{name:'Il tuo comune: Scegli il comune',exact:true}).click();await page.getByRole('button',{name:'Usa la mia posizione',exact:true}).click();
  await expect(page.getByText('Comune più vicino: Roma. Puoi cambiarlo.',{exact:true})).toBeVisible();await page.getByRole('button',{name:'Salva Roma (RM)',exact:true}).click();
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
