import{readFile}from'node:fs/promises';import{resolve,isAbsolute}from'node:path';
export function validateAndroidConfig(raw){
 if(!raw||typeof raw!=='object')throw Error('Configurazione Android non valida');
 if(Object.keys(raw).some(k=>!['origin','applicationId','versionCode','versionName','sha256CertFingerprints'].includes(k)))throw Error('app-config.json accetta soltanto configurazione pubblica; chiavi e password vanno nelle variabili di ambiente');
 let origin;try{origin=new URL(raw.origin);}catch{throw Error('Configura origin HTTPS di Android');}
 if(origin.protocol!=='https:'||origin.username||origin.password||origin.port||origin.pathname!=='/'||origin.search||origin.hash||/CONFIGURE|localhost|\.local$|^\d+(?:\.\d+){3}$/i.test(origin.hostname)||!origin.hostname.includes('.'))throw Error('Configura un’origine pubblica HTTPS, senza percorsi, porte o credenziali');
 if(typeof raw.applicationId!=='string'||!/^[a-zA-Z][a-zA-Z0-9_]*(?:\.[a-zA-Z][a-zA-Z0-9_]*)+$/.test(raw.applicationId))throw Error('Configura applicationId definitivo, per esempio it.azienda.itsfriday');
 if(!Number.isInteger(raw.versionCode)||raw.versionCode<1||raw.versionCode>2100000000||typeof raw.versionName!=='string'||!/^\d+\.\d+\.\d+(?:[-.][a-zA-Z0-9]+)*$/.test(raw.versionName))throw Error('Versione Android non valida');
 if(!Array.isArray(raw.sha256CertFingerprints)||raw.sha256CertFingerprints.some(f=>typeof f!=='string'||!/^([a-fA-F0-9]{2}:){31}[a-fA-F0-9]{2}$/.test(f)))throw Error('Impronte SHA-256 non valide');
 return{origin:origin.origin,applicationId:raw.applicationId,versionCode:raw.versionCode,versionName:raw.versionName,sha256CertFingerprints:[...new Set(raw.sha256CertFingerprints.map(f=>f.toUpperCase()))]};
}
export function configPath(){const value=process.env.ANDROID_CONFIG_FILE??'app-config.json';return isAbsolute(value)?value:resolve('android',value);}
export async function readAndroidConfig(){try{return validateAndroidConfig(JSON.parse(await readFile(configPath(),'utf8')));}catch(e){if(e.code==='ENOENT')throw Error('Copia android/app-config.example.json in android/app-config.json e compila i valori pubblici. Vedi docs/ANDROID-PLAY-STORE.md');throw e;}}
export const assetLinks=config=>config.sha256CertFingerprints.length?[{relation:['delegate_permission/common.handle_all_urls'],target:{namespace:'android_app',package_name:config.applicationId,sha256_cert_fingerprints:config.sha256CertFingerprints}}]:[];
