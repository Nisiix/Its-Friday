import {test,expect} from '@playwright/test';import {login,selectLanguage} from './helpers.ts';
test.beforeEach(async({request})=>{await request.post('http://127.0.0.1:8787/__fixture/reset');await request.post('http://127.0.0.1:8787/__fixture/prepare');});
const bars=(page:import('@playwright/test').Page)=>page.evaluate(()=>({top:document.querySelector('.topbar')!.getBoundingClientRect().bottom,bottom:document.querySelector('.dock')!.getBoundingClientRect().top}));
test('phone: bottom bar has aligned 44px targets in five languages and marks the current page',async({page})=>{
  await page.setViewportSize({width:320,height:740});await login(page);
  for(const l of ['it','en','de','fr','es'] as const){if(l!=='it')await selectLanguage(page,l);
    const items=await page.evaluate(()=>[...document.querySelectorAll('.dock a')].map(a=>{const r=a.getBoundingClientRect(),i=a.querySelector('svg')!.getBoundingClientRect();return{w:r.width,h:r.height,y:Math.round(i.top+i.height/2),right:r.right}}));
    expect(items).toHaveLength(5);for(const i of items){expect(i.w).toBeGreaterThanOrEqual(44);expect(i.h).toBeGreaterThanOrEqual(44);expect(i.right).toBeLessThanOrEqual(320);expect(i.y).toBe(items[0].y);}}
  await expect(page.locator('.dock a.router-link-exact-active')).toHaveCount(1);
});
test('phone: an invalid field is scrolled between the fixed header and the bottom bar',async({page})=>{
  await page.setViewportSize({width:320,height:740});await login(page,'c');
  await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));await page.getByRole('button',{name:'Registra il pranzo',exact:true}).click();
  const field=page.getByRole('combobox',{name:'Comune',exact:true});await expect(field).toBeFocused();
  await expect.poll(async()=>{const b=await bars(page),r=(await field.boundingBox())!;return r.y>=b.top&&r.y+r.height<=b.bottom;}).toBeTruthy();
});
test('phone: before login the side menu holds the sections, theme, language and login',async({page})=>{
  for(const width of [320,375]){await page.setViewportSize({width,height:740});await page.goto('/');
    const header=page.locator('header');await expect(header.getByRole('switch')).toBeHidden();await expect(header.getByRole('button',{name:'Lingua',exact:true})).toBeHidden();await expect(header.getByRole('link',{name:'Accedi',exact:true})).toBeVisible();
    const open=header.getByRole('button',{name:'Apri il menu',exact:true});await open.click();const menu=page.getByRole('dialog',{name:'Menu principale'});
    const sections=menu.getByRole('navigation',{name:'Sezioni della pagina'}).getByRole('link');await expect(sections).toHaveText(['Come funziona','Da solo o in gruppo','Domande frequenti']);
    for(const link of await sections.all())expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    for(const name of ['Accedi alla piattaforma','Informativa sulla privacy','Eliminazione dell’account'])await expect(menu.getByRole('link',{name,exact:true})).toBeVisible();
    // measured once the panel has slid in
    await expect.poll(async()=>{const r=(await menu.boundingBox())!;return r.x>=0&&r.x+r.width<=width+.5&&r.x+r.width>=width-.5;}).toBeTruthy();
    await expect(menu.getByRole('switch',{name:'Tema scuro',exact:true})).toBeVisible();
    await page.keyboard.press('Escape');await expect(menu).toBeHidden();await expect(open).toBeFocused();}
  // a section link closes the menu and brings its section under the header
  const open=page.getByRole('button',{name:'Apri il menu',exact:true});await open.click();await page.getByRole('dialog').getByRole('link',{name:'Domande frequenti',exact:true}).click();
  await expect(page.getByRole('dialog')).toBeHidden();await expect(page.getByRole('heading',{name:'Domande frequenti',exact:true})).toBeInViewport();
  // the same section again, once scrolled away: the address does not change, the page still scrolls to it
  await page.evaluate(()=>scrollTo(0,0));await open.click();await page.getByRole('dialog').getByRole('link',{name:'Domande frequenti',exact:true}).click();await expect(page.getByRole('heading',{name:'Domande frequenti',exact:true})).toBeInViewport();
  // the language chosen in the menu changes the page, and a tap outside the panel closes it
  await open.click();await page.getByRole('dialog').getByLabel('Lingua',{exact:true}).selectOption('en');await expect(page.locator('html')).toHaveAttribute('lang','en');
  await page.mouse.click(10,400);await expect(page.getByRole('dialog')).toBeHidden();
});
test('desktop: before login the header shows the same sections, theme and language, without the menu button',async({page})=>{
  // with a tutorial video in the build the header has its fourth and longest set of links: it must fit from 1151px
  await page.route('**/tutorial/**/manifest.json',route=>route.fulfill({json:{revision:route.request().url().split('/tutorial/')[1].split('/')[0]}}));
  await page.setViewportSize({width:1151,height:800});await page.goto('/');const header=page.locator('header');
  await expect(header.getByRole('navigation',{name:'Sezioni della pagina'}).getByRole('link')).toHaveText(['Come funziona','Da solo o in gruppo','Domande frequenti','Video']);
  await expect(header.getByRole('button',{name:'Apri il menu',exact:true})).toBeHidden();
  for(const l of ['it','en','de','fr','es'] as const){if(l!=='it')await selectLanguage(page,l);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.querySelector('.topbar')!.getBoundingClientRect().height<=80)).toBeTruthy();}
});
test('side menu: closes with the close button and when widened past 1150px, reaches a section from the privacy page and is gone once signed in',async({page})=>{
  await page.route('**/tutorial/**/manifest.json',route=>route.fulfill({json:{revision:route.request().url().split('/tutorial/')[1].split('/')[0]}}));
  await page.setViewportSize({width:768,height:740});await page.goto('/#/privacy');
  const open=page.getByRole('button',{name:'Apri il menu',exact:true}),menu=page.getByRole('dialog',{name:'Menu principale'});
  // with a tutorial video the menu lists it as the fourth section
  await open.click();await expect(menu.getByRole('navigation',{name:'Sezioni della pagina'}).getByRole('link')).toHaveText(['Come funziona','Da solo o in gruppo','Domande frequenti','Video']);
  await menu.getByRole('button',{name:'Chiudi',exact:true}).click();await expect(menu).toBeHidden();await expect(open).toBeFocused();
  // from another page a section link opens the landing at that section
  await open.click();await menu.getByRole('link',{name:'Domande frequenti',exact:true}).click();await expect(menu).toBeHidden();
  await expect(page).toHaveURL(/#\/#domande$/);await expect(page.getByRole('heading',{name:'Domande frequenti',exact:true})).toBeInViewport();
  // widening past the breakpoint closes the panel: the header shows the same things again
  await open.click();await expect(menu).toBeVisible();await page.setViewportSize({width:1151,height:740});await expect(menu).toBeHidden();
  await expect(page.locator('header').getByRole('navigation',{name:'Sezioni della pagina'})).toBeVisible();
  // signed in, neither the panel nor the section links are offered, at any width
  await login(page);for(const width of [390,1280]){await page.setViewportSize({width,height:740});
    await expect(page.getByRole('button',{name:'Apri il menu',exact:true})).toHaveCount(0);await expect(page.getByRole('navigation',{name:'Sezioni della pagina'})).toHaveCount(0);await expect(page.locator('.dock').getByRole('link')).toHaveCount(5);}
});
test('changing page starts from the top and guide links reach their section',async({page})=>{
  await page.setViewportSize({width:320,height:740});await login(page);await page.getByRole('link',{name:'Gruppo',exact:true}).click();await page.getByRole('heading',{name:'Membri',exact:true}).waitFor();
  await page.evaluate(()=>scrollTo(0,600));await page.getByRole('link',{name:'Oggi',exact:true}).click();await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(0);
  await page.getByRole('link',{name:'Gruppo',exact:true}).click();await page.getByRole('heading',{name:'Membri',exact:true}).waitFor();await page.evaluate(()=>scrollTo(0,600));await page.evaluate(()=>{location.hash='#/app/guida#rotation'});await expect.poll(async()=>{const b=await bars(page),r=await page.locator('#rotation').boundingBox();return !!r&&r.y>=b.top-1&&r.y<=b.top+40;}).toBeTruthy();
});
for(const width of [390,1280])test(`${width}px: menu island at the bottom, theme switch before login, end of the page above the menu`,async({page})=>{
  await page.setViewportSize({width,height:900});await page.goto('/');
  // signed out, a phone finds the theme in the side menu, a wide screen in the header before the language
  if(width<=1150){await page.getByRole('button',{name:'Apri il menu',exact:true}).click();await expect(page.getByRole('dialog').getByRole('switch',{name:'Tema scuro',exact:true})).toBeVisible();await page.keyboard.press('Escape');}
  else{await expect(page.locator('header').getByRole('switch',{name:'Tema scuro',exact:true})).toBeVisible();const order=await page.evaluate(()=>document.querySelector('header .theme-toggle')!.getBoundingClientRect().right<=document.querySelector('header .language-picker')!.getBoundingClientRect().left);expect(order).toBeTruthy();}
  await login(page);await expect(page.locator('header').getByRole('switch')).toHaveCount(0);await page.locator('.dock').getByRole('link',{name:'Impostazioni',exact:true}).click();await expect(page.locator('main').getByRole('switch',{name:'Tema scuro',exact:true})).toBeVisible();await page.locator('.dock').getByRole('link',{name:'Oggi',exact:true}).click();
  const dock=(await page.locator('.dock').boundingBox())!;expect(dock.y+dock.height).toBeLessThanOrEqual(900);expect(dock.y).toBeGreaterThan(780);expect(dock.x).toBeGreaterThanOrEqual(0);expect(dock.x+dock.width).toBeLessThanOrEqual(width);expect(Math.abs(dock.x+dock.width/2-width/2)).toBeLessThanOrEqual(1);
  await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));const last=(await page.locator('footer').getByRole('link',{name:'Eliminazione dell’account',exact:true}).boundingBox())!;expect(last.y+last.height).toBeLessThanOrEqual(dock.y);
  // the footer closes the page: nothing but its own padding below it
  expect(await page.evaluate(()=>Math.round(document.querySelector('footer')!.getBoundingClientRect().bottom))).toBe(900);
});
test('desktop: the dialog is centred',async({page})=>{
  await page.setViewportSize({width:1280,height:900});await login(page);
  await page.getByRole('button',{name:'Scegli il locale',exact:true}).click();const r=(await page.locator('.modal').boundingBox())!;expect(Math.abs(r.x+r.width/2-640)).toBeLessThanOrEqual(1);expect(r.y).toBeGreaterThanOrEqual(0);expect(r.y+r.height).toBeLessThanOrEqual(900);
});
test('phone: Oggi stays marked on the group order page',async({page})=>{
  await page.setViewportSize({width:390,height:844});await login(page);await page.getByRole('button',{name:'Scegli il locale',exact:true}).click();await page.getByRole('combobox',{name:'Comune',exact:true}).fill('Roma');await page.getByRole('option',{name:/^Roma \(RM\)/}).click();await page.getByLabel('Link del menu',{exact:true}).fill('https://www.justeat.it/restaurants-prova/menu');
  const today=new Date().toISOString().slice(0,10);await page.getByLabel('Data del pranzo',{exact:true}).fill(today);const italy=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome',dateStyle:'short',timeStyle:'short'}).format(new Date(Date.now()+3600000)).replace(' ','T');await page.getByLabel('Raccogli le richieste entro',{exact:true}).fill(italy);
  await page.getByRole('button',{name:'Pubblica l’ordine di gruppo',exact:true}).click();await page.getByRole('link',{name:'Invia la mia richiesta',exact:true}).click();await page.waitForURL(/#\/gruppi\//);
  await expect(page.locator('.dock').getByRole('link',{name:'Oggi',exact:true})).toHaveClass(/router-link-exact-active/);
});
test('public header fits 320px in five languages',async({page})=>{
  await page.setViewportSize({width:320,height:740});await page.goto('/');
  for(const l of ['it','en','de','fr','es'] as const){await page.evaluate(code=>localStorage.setItem('friday-language',code),l);await page.reload();await expect(page.locator('html')).toHaveAttribute('lang',l);await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),l).toBeTruthy();const link=(await page.locator('header .login-link').boundingBox())!;expect(link.x+link.width,l).toBeLessThanOrEqual(320);}
});
