import type {Locator,Page} from '@playwright/test';
import {catalogues} from '../../packages/contracts/src/catalogues.ts';
import type {Locale} from '../../packages/contracts/src/index.ts';
const languageNames={it:'Italiano',en:'English',de:'Deutsch',fr:'Français',es:'Español'};
export async function selectLanguage(page:Page,locale:Locale){
 const current=await page.locator('html').getAttribute('lang') as Locale;
 await page.getByRole('button',{name:catalogues[current].language,exact:true}).click();
 await page.getByRole('button',{name:languageNames[locale],exact:true}).click();
}
export async function google(page:Page,identity='a'){
  await page.route('https://accounts.google.com/gsi/client',route=>route.fulfill({contentType:'application/javascript',body:`window.google={accounts:{id:{initialize(o){window.__googleCallback=o.callback},renderButton(el){const b=document.createElement('button');b.textContent='Accedi con Google';b.onclick=()=>window.__googleCallback({credential:'fixture-${identity}'});el.append(b)}}}};`}));
}
export async function login(page:Page,identity='a'){
  await google(page,identity);await page.goto('/#/accedi');await page.getByRole('button',{name:'Accedi con Google',exact:true}).click();await page.waitForURL(/#\/app/);
}
export async function setTheme(page:Page,theme:'light'|'dark'){
  const control=page.getByRole('switch').filter({visible:true}).first();
  if(await control.getAttribute('aria-checked')!==String(theme==='dark'))await control.click();
}
// The restaurant options of the choice dialog: each has its own «Comune» field. Other fieldsets (such as «Chi paga») are not options.
export const venueOptions=(dialog:Locator)=>dialog.locator('fieldset').filter({has:dialog.page().getByRole('combobox',{name:'Comune',exact:true})});
