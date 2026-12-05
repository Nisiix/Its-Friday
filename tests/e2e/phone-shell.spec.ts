import {test,expect} from '@playwright/test';import {login,selectLanguage} from './helpers.ts';
test.beforeEach(async({request})=>{await request.post('http://127.0.0.1:8787/__fixture/reset');await request.post('http://127.0.0.1:8787/__fixture/prepare');});
const bars=(page:import('@playwright/test').Page)=>page.evaluate(()=>({top:document.querySelector('.topbar')!.getBoundingClientRect().bottom,bottom:document.querySelector('.workspace-sidebar')!.getBoundingClientRect().top}));
test('phone: bottom bar has aligned 44px targets in five languages and marks the current page',async({page})=>{
  await page.setViewportSize({width:320,height:740});await login(page);
  for(const l of ['it','en','de','fr','es'] as const){if(l!=='it')await selectLanguage(page,l);
    const items=await page.evaluate(()=>[...document.querySelectorAll('.side-nav a')].map(a=>{const r=a.getBoundingClientRect(),i=a.querySelector('svg')!.getBoundingClientRect();return{w:r.width,h:r.height,y:Math.round(i.top+i.height/2),right:r.right}}));
    expect(items).toHaveLength(5);for(const i of items){expect(i.w).toBeGreaterThanOrEqual(44);expect(i.h).toBeGreaterThanOrEqual(44);expect(i.right).toBeLessThanOrEqual(320);expect(i.y).toBe(items[0].y);}}
  await expect(page.locator('.side-nav a.router-link-exact-active')).toHaveCount(1);
});
test('phone: an invalid field is scrolled between the fixed header and the bottom bar',async({page})=>{
  await page.setViewportSize({width:320,height:740});await login(page,'c');
  await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));await page.getByRole('button',{name:'Registra il pranzo',exact:true}).click();
  const field=page.getByRole('combobox',{name:'Comune',exact:true});await expect(field).toBeFocused();
  await expect.poll(async()=>{const b=await bars(page),r=(await field.boundingBox())!;return r.y>=b.top&&r.y+r.height<=b.bottom;}).toBeTruthy();
});
test('phone: language menu stays inside the screen before login',async({page})=>{
  for(const width of [320,375]){await page.setViewportSize({width,height:740});await page.goto('/');await page.getByRole('button',{name:'Lingua',exact:true}).click();
    const r=(await page.locator('.language-options').boundingBox())!;expect(r.x).toBeGreaterThanOrEqual(0);expect(r.x+r.width).toBeLessThanOrEqual(width);await page.keyboard.press('Escape');}
});
test('changing page starts from the top and guide links reach their section',async({page})=>{
  await page.setViewportSize({width:320,height:740});await login(page);await page.getByRole('link',{name:'Gruppo',exact:true}).click();await page.getByRole('heading',{name:'Membri',exact:true}).waitFor();
  await page.evaluate(()=>scrollTo(0,600));await page.getByRole('link',{name:'Oggi',exact:true}).click();await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(0);
  await page.getByRole('link',{name:'Gruppo',exact:true}).click();await page.getByRole('heading',{name:'Membri',exact:true}).waitFor();await page.evaluate(()=>scrollTo(0,600));await page.evaluate(()=>{location.hash='#/app/guida#rotation'});await expect.poll(async()=>{const b=await bars(page),r=await page.locator('#rotation').boundingBox();return !!r&&r.y>=b.top-1&&r.y<=b.top+40;}).toBeTruthy();
});
test('desktop keeps the side menu with the theme at its end and a centred dialog',async({page})=>{
  await page.setViewportSize({width:1280,height:900});await login(page);await expect(page.locator('.side-theme')).toBeVisible();await expect(page.locator('.theme-toggle.phone-only')).toBeHidden();
  await page.getByRole('button',{name:'Scegli il locale',exact:true}).click();const r=(await page.locator('.modal').boundingBox())!;expect(Math.abs(r.x+r.width/2-640)).toBeLessThanOrEqual(1);
});
test('phone: Oggi stays marked on the group order page',async({page})=>{
  await page.setViewportSize({width:390,height:844});await login(page);await page.getByRole('button',{name:'Scegli il locale',exact:true}).click();await page.getByRole('combobox',{name:'Comune',exact:true}).fill('Roma');await page.getByRole('option',{name:/^Roma \(RM\)/}).click();await page.getByLabel('Link del menu',{exact:true}).fill('https://www.justeat.it/restaurants-prova/menu');
  const today=new Date().toISOString().slice(0,10);await page.getByLabel('Data del pranzo',{exact:true}).fill(today);const italy=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome',dateStyle:'short',timeStyle:'short'}).format(new Date(Date.now()+3600000)).replace(' ','T');await page.getByLabel('Raccogli le richieste entro',{exact:true}).fill(italy);
  await page.getByRole('button',{name:'Pubblica l’ordine di gruppo',exact:true}).click();await page.getByRole('link',{name:'Invia la mia richiesta',exact:true}).click();await page.waitForURL(/#\/gruppi\//);
  await expect(page.locator('.side-nav').getByRole('link',{name:'Oggi',exact:true})).toHaveClass(/router-link-exact-active/);
});
