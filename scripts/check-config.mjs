import {readFile} from 'node:fs/promises';
const config=JSON.parse(await readFile('wrangler.jsonc','utf8')),name=process.argv[2]??'production',env=config.env[name];
if(!env)throw Error('Ambiente sconosciuto');const missing=[];
for(const key of ['GOOGLE_CLIENT_ID','APP_ORIGIN'])if(!env.vars[key]||env.vars[key].includes('CONFIGURE'))missing.push(key);
if(env.d1_databases.some(d=>d.database_id.startsWith('00000000')))missing.push('D1 database_id');
if(name==='production')for(const key of ['PRIVACY_CONTROLLER','PRIVACY_CONTACT','PRIVACY_POLICY'])if(!env.vars[key]||env.vars[key].includes('CONFIGURE'))missing.push(key);
if(name==='production'&&env.vars.PRIVACY_CONTACT&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env.vars.PRIVACY_CONTACT))missing.push('PRIVACY_CONTACT (email)');
if(missing.length){console.error(`Da configurare in ${name}: ${missing.join(', ')}`);process.exit(1);}
console.log(`Configurazione pubblica ${name} completa. Verificare separatamente i secrets Cloudflare.`);
