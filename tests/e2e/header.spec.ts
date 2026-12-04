import{test,expect}from'@playwright/test';import{selectLanguage}from'./helpers.ts';
test('language uses a visible flag and two letters, supports keyboard and closes outside',async({page})=>{
 await page.goto('/');const trigger=page.getByRole('button',{name:'Lingua',exact:true});
 await expect(trigger).toHaveText('IT');await expect(trigger.locator('img')).toHaveAttribute('src','/flags/it.svg');
 await trigger.focus();await page.keyboard.press('Enter');await expect(page.getByRole('button',{name:'English',exact:true})).toBeVisible();await page.keyboard.press('Escape');await expect(trigger).toBeFocused();await expect(trigger).toHaveAttribute('aria-expanded','false');
 await selectLanguage(page,'en');await expect(page.locator('html')).toHaveAttribute('lang','en');const english=page.getByRole('button',{name:'Language',exact:true});await expect(english).toHaveText('EN');await expect(english.locator('img')).toHaveAttribute('src','/flags/en.svg');
 await english.click();await page.locator('main h1').click();await expect(english).toHaveAttribute('aria-expanded','false');
 await page.reload();await expect(page.getByRole('button',{name:'Language',exact:true})).toHaveText('EN');
});
test('theme is an icon, keeps automatic mode and preserves an explicit choice',async({page})=>{
 await page.emulateMedia({colorScheme:'light'});await page.goto('/');
 const control=page.getByRole('combobox',{name:'Aspetto',exact:true});await expect(control).toHaveValue('system');await expect(page.locator('.theme-glyph')).toHaveAttribute('data-icon','sun');
 await page.emulateMedia({colorScheme:'dark'});await expect(page.locator('.theme-glyph')).toHaveAttribute('data-icon','moon');
 await control.selectOption('light');await page.emulateMedia({colorScheme:'light'});await page.emulateMedia({colorScheme:'dark'});await expect(page.locator('html')).toHaveAttribute('data-theme','light');
 await page.reload();await expect(control).toHaveValue('light');await expect(page.locator('.theme-glyph')).toHaveAttribute('data-icon','sun');
 await control.selectOption('dark');await expect(page.locator('.theme-glyph')).toHaveAttribute('data-icon','moon');
 await page.screenshot({path:test.info().outputPath('compact-header.png')});
});
