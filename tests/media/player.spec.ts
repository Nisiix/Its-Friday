import{test,expect}from'@playwright/test';import{selectLanguage}from'../e2e/helpers.ts';
test('public player decodes the current tutorial and switches captions with language and theme',async({page})=>{
 await page.goto('/');let video=page.locator('video');await expect(video).toBeVisible();
 const metadata=await video.evaluate(async element=>{const v=element as HTMLVideoElement;v.muted=true;const ready=new Promise<void>((ok,no)=>{v.addEventListener('loadedmetadata',()=>ok(),{once:true});v.addEventListener('error',()=>no(Error(v.error?.message??'Video decoding failed')),{once:true});});v.load();await ready;await v.play();v.pause();return{duration:v.duration,width:v.videoWidth,height:v.videoHeight};});
 expect(metadata.duration).toBeCloseTo(45,0);expect(metadata.width).toBe(1280);expect(metadata.height).toBe(960);
 await page.getByRole('combobox',{name:'Aspetto',exact:true}).selectOption('dark');await selectLanguage(page,'es');
 await expect(page.locator('video source')).toHaveAttribute('src',/\/es\/dark\/tutorial.mp4$/);await expect(page.locator('video track')).toHaveAttribute('srclang','es');await expect(page.getByRole('link',{name:'Transcripción',exact:true})).toHaveAttribute('href',/\/es\/dark\/transcript.txt$/);
 await page.locator('video').screenshot({path:test.info().outputPath('tutorial-player.png')});
});
