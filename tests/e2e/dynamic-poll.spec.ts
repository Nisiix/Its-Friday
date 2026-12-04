import{test,expect}from'@playwright/test';import{login}from'./helpers.ts';
test('one choice becomes a poll by adding restaurants; removal preserves data and three is the limit',async({page,request})=>{
 const now=Date.parse('2026-12-04T10:00:00Z');await request.post('http://127.0.0.1:8787/__fixture/reset');await request.post('http://127.0.0.1:8787/__fixture/time',{data:{now}});await request.post('http://127.0.0.1:8787/__fixture/prepare');await page.clock.install({time:new Date(now)});await login(page);
 await page.getByRole('button',{name:'Scegli il locale',exact:true}).click();const dialog=page.getByRole('dialog');
 await expect(dialog.locator('fieldset')).toHaveCount(1);await expect(dialog.getByRole('button',{name:'Pubblica scelta',exact:true})).toBeVisible();
 async function fill(i:number,name:string){const option=dialog.locator('fieldset').nth(i);await option.getByRole('combobox',{name:'Comune',exact:true}).fill('Roma');await option.getByRole('option',{name:/^Roma \(RM\)/}).click();await option.getByLabel('Nome del locale',{exact:true}).fill(name);}
 await fill(0,'Uno');await dialog.getByRole('button',{name:'Aggiungi locale',exact:true}).click();await fill(1,'Due');await dialog.getByRole('button',{name:'Aggiungi locale',exact:true}).click();await fill(2,'Tre');
 await expect(dialog.locator('fieldset')).toHaveCount(3);await expect(dialog.getByRole('button',{name:'Aggiungi locale',exact:true})).toBeDisabled();
 await dialog.getByRole('button',{name:'Rimuovi locale: 1',exact:true}).click();await expect(dialog.getByLabel('Nome del locale',{exact:true}).nth(0)).toHaveValue('Due');await expect(dialog.getByLabel('Nome del locale',{exact:true}).nth(1)).toHaveValue('Tre');
 await dialog.getByRole('button',{name:'Rimuovi locale: 2',exact:true}).click();await expect(dialog.getByRole('button',{name:'Pubblica scelta',exact:true})).toBeVisible();await expect(dialog.getByLabel('Vota entro',{exact:true})).toHaveCount(0);
 await dialog.getByRole('button',{name:'Aggiungi locale',exact:true}).click();await fill(1,'Quattro');await dialog.getByLabel('Data del pranzo',{exact:true}).fill('2026-12-04');await dialog.getByLabel('Vota entro',{exact:true}).fill('2026-12-04T11:30');await dialog.getByLabel('Raccogli le richieste entro',{exact:true}).fill('2026-12-04T12:30');
 await dialog.getByRole('button',{name:'Pubblica sondaggio',exact:true}).click();await expect(page.locator('.poll-options article')).toHaveCount(2);await expect(page.locator('.poll-options')).toContainText('Due');await expect(page.locator('.poll-options')).toContainText('Quattro');
});
