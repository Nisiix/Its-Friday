import{test,expect}from'@playwright/test';
test('production PWA is installable and caches only public offline help',async({page,context,request})=>{
 await page.goto('/');
 await page.goto('/#/elimina-account');await expect(page.getByRole('heading',{name:'Eliminazione dell’account',exact:true})).toBeVisible();await page.goto('/');
 await page.evaluate(()=>navigator.serviceWorker.ready);
 const manifest=await(await request.get('/manifest.webmanifest')).json();expect(manifest.display).toBe('standalone');expect(manifest.icons.some((i:any)=>i.sizes==='192x192')).toBe(true);expect(manifest.icons.some((i:any)=>i.sizes==='512x512')).toBe(true);
 await page.reload();
 await page.evaluate(async()=>{await fetch('/v1/public-config');await fetch('/v1/me');});
 const cached=await page.evaluate(async()=>{const out=[];for(const key of await caches.keys())for(const req of await(await caches.open(key)).keys())out.push(new URL(req.url).pathname);return out;});
 expect(cached).toEqual(['/offline.html']);
 const cdp=await context.newCDPSession(page);await cdp.send('Page.enable');const installation=await cdp.send('Page.getInstallabilityErrors');expect(installation.installabilityErrors).toEqual([]);
 await context.setOffline(true);await page.reload();await expect(page.getByRole('heading',{name:'Connessione non disponibile',exact:true})).toBeVisible();await expect(page.getByText('Per accedere, consultare dati aggiornati e inviare ordini serve Internet.',{exact:false})).toBeVisible();
 await context.setOffline(false);await page.getByRole('button',{name:'Riprova',exact:true}).click();await expect(page.getByRole('heading',{name:'Da dove ordiniamo per la pausa pranzo?',exact:true})).toBeVisible();
});
