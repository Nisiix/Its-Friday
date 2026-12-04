import{access,readFile,writeFile,mkdir,copyFile}from'node:fs/promises';import{resolve,join}from'node:path';import{spawn,spawnSync}from'node:child_process';import{createHash}from'node:crypto';
import{readAndroidConfig,configPath}from'./android-config.mjs';
export async function prepareAndroid(config){
 const escape=s=>s.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
 const statement=JSON.stringify([{relation:['delegate_permission/common.handle_all_urls'],target:{namespace:'web',site:config.origin}}]).replaceAll('"','\\"');
 const values={launch_url:config.origin+'/#/app',host_name:new URL(config.origin).host,web_manifest_url:config.origin+'/manifest.webmanifest',asset_statements:statement};
 await writeFile('android/app/src/main/res/values/generated.xml',`<resources>${Object.entries(values).map(([k,v])=>`<string name="${k}" translatable="false">${escape(v)}</string>`).join('')}</resources>`);
 await mkdir('android/app/src/main/res/mipmap-nodpi',{recursive:true});await copyFile('apps/web/public/icons/icon-512.png','android/app/src/main/res/mipmap-nodpi/ic_launcher.png');
}
export async function checkAndroid(debug=false){
 const config=await readAndroidConfig(),missing=[];
 const java=process.env.JAVA_HOME?join(process.env.JAVA_HOME,'bin',process.platform==='win32'?'java.exe':'java'):'java';
 const version=spawnSync(java,['-version'],{encoding:'utf8',windowsHide:true});
 const major=Number(`${version.stdout??''}${version.stderr??''}`.match(/(?:version|openjdk)\s+"?(\d+)/)?.[1]);
 if(version.error||version.status!==0||major<17||major>23||!major)missing.push('JDK 17–23 supportato da Gradle 8.13; consigliato 17 o 21 (JAVA_HOME/PATH)');
 const sdk=process.env.ANDROID_HOME??process.env.ANDROID_SDK_ROOT;
 for(const part of ['platforms/android-36/android.jar',`build-tools/35.0.0/aapt2${process.platform==='win32'?'.exe':''}`]){try{if(!sdk)throw Error();await access(join(sdk,part));}catch{missing.push(`Android SDK: ${part}`);}}
 if(!debug){for(const key of ['ANDROID_KEYSTORE_PATH','ANDROID_KEYSTORE_PASSWORD','ANDROID_KEY_ALIAS','ANDROID_KEY_PASSWORD'])if(!process.env[key])missing.push(key);if(process.env.ANDROID_KEYSTORE_PATH){try{await access(process.env.ANDROID_KEYSTORE_PATH);}catch{missing.push('File keystore non raggiungibile');}}}
 const wrapper='android/gradle/wrapper/gradle-wrapper.jar',hash=createHash('sha256').update(await readFile(wrapper)).digest('hex');if(hash!=='81a82aaea5abcc8ff68b3dfcb58b3c3c429378efd98e7433460610fecd7ae45f')throw Error('Integrità Gradle Wrapper non valida');
 if(missing.length)throw Error('Build Android da configurare:\n- '+missing.join('\n- ')+'\nVedi docs/ANDROID-PLAY-STORE.md. Nessun pacchetto Android è stato dichiarato pronto.');
 return{config,java};
}
export async function buildAndroid(debug=false){
 const{config,java}=await checkAndroid(debug);await prepareAndroid(config);
 await new Promise((ok,no)=>{const p=spawn(java,['-classpath',resolve('android/gradle/wrapper/gradle-wrapper.jar'),'org.gradle.wrapper.GradleWrapperMain','--no-daemon',...(debug?[':app:assembleDebug']:[':app:bundleRelease',':app:assembleRelease'])],{cwd:resolve('android'),stdio:'inherit',windowsHide:true,env:{...process.env,ANDROID_CONFIG_FILE:configPath(),...(process.env.ANDROID_KEYSTORE_PATH?{ANDROID_KEYSTORE_PATH:resolve(process.env.ANDROID_KEYSTORE_PATH)}:{})}});p.on('error',no);p.on('exit',c=>c?no(Error(`Gradle terminato con codice ${c}`)):ok());});
 return config;
}
if(process.argv[1]&&resolve(process.argv[1])===resolve('scripts/android.mjs')){
 try{if(process.argv.includes('--check')){await checkAndroid(process.argv.includes('--debug'));console.log('Configurazione Android e strumenti disponibili.');}else await buildAndroid(process.argv.includes('--debug'));}catch(e){console.error(e.message);process.exitCode=1;}
}
