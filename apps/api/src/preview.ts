import { parseHTML } from 'linkedom';
import { SignJWT, jwtVerify } from 'jose';
import type { DeliveryDay, VenueSnapshot } from '../../../packages/contracts/src/models.ts';
import { fail, safeUrl } from './domain.ts';
const unknownDays=():DeliveryDay[]=>Array.from({length:7},()=>({state:'unknown',intervals:[]}));
export function menuUrl(input:string):string {
  const value=safeUrl(input);if(!value)fail('INVALID_URL');const u=new URL(value!);
  if(!['www.justeat.it','justeat.it'].includes(u.hostname)||!/^\/restaurants-[a-zA-Z0-9-]+\/menu\/?$/.test(u.pathname))fail('MENU_LINK_REQUIRED');
  u.hostname='www.justeat.it';u.search='';u.pathname=u.pathname.replace(/\/$/,'');return u.href;
}
const week=['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];
function walk(value:unknown,visit:(v:Record<string,unknown>)=>void){if(Array.isArray(value)){for(const v of value)walk(v,visit);}else if(value&&typeof value==='object'){visit(value as Record<string,unknown>);for(const v of Object.values(value))walk(v,visit);}}
export function parseMenu(html:string,url:string):Partial<VenueSnapshot>{
  const {document}=parseHTML(html);let restaurant:Record<string,unknown>|undefined;
  for(const script of document.querySelectorAll('script[type="application/ld+json"]')){try{walk(JSON.parse(script.textContent??''),v=>{const type=v['@type'];if(type==='Restaurant'||Array.isArray(type)&&type.includes('Restaurant'))restaurant??=v;});}catch{/* Unusable metadata does not prevent manual entry. */}}
  const candidate=String(restaurant?.name??document.querySelector('h1')?.textContent??'').trim();
  const name=candidate&&!/^(just eat|error|access denied|login|pagina non trovata|not found|forbidden|just a moment.*|verify you are human.*)$/i.test(candidate)?candidate.slice(0,160):undefined;
  const address=restaurant?.address as Record<string,unknown>|undefined;
  const delivery=unknownDays();
  for(const script of document.querySelectorAll('script')){try{const data=JSON.parse(script.textContent??'');walk(data,v=>{
    if(v.serviceType!=='delivery')return;
    const dayRaw=v.dayOfWeek??v.day??v.weekday;
    let day=typeof dayRaw==='number' ? (dayRaw===0?6:dayRaw-1) : week.indexOf(String(dayRaw).toLowerCase().replace('https://schema.org/',''));
    if(day<0||day>6)return;
    const slots=v.times??v.openingTimes??v.intervals;
    if(Array.isArray(slots)){ const intervals=slots.flatMap((slot)=>{const a=slot as Record<string,unknown>;const from=String(a.openingTime??a.from??a.start??''),to=String(a.closingTime??a.to??a.end??'');return /^\d{2}:\d{2}$/.test(from)&&/^\d{2}:\d{2}$/.test(to)?[{from,to}]:[];});delivery[day]=slots.length===0?{state:'closed',intervals:[]} : intervals.length?{state:'known',intervals:intervals.sort((a,b)=>a.from.localeCompare(b.from))}:delivery[day]; }
  });}catch{/* Scripts are parsed as JSON, never executed. */}}
  return {name,menuUrl:url,street:typeof address?.streetAddress==='string'?address.streetAddress:undefined,postalCode:/^\d{5}$/.test(String(address?.postalCode))?String(address!.postalCode):undefined,city:typeof address?.addressLocality==='string'?address.addressLocality:undefined,delivery,readAt:new Date().toISOString(),source:'Just Eat'};
}
export async function fetchPreview(input:string):Promise<Partial<VenueSnapshot>>{
  let url=menuUrl(input);const signal=AbortSignal.timeout(6000);
  for(let redirects=0;redirects<4;redirects++){
    const response=await fetch(url,{redirect:'manual',signal,headers:{Accept:'text/html','User-Agent':'ItsFriday/1.0 menu-preview'}});
    if(response.status>=300&&response.status<400){url=menuUrl(new URL(response.headers.get('Location')??'',url).href);continue;}
    if(!response.ok||!response.headers.get('content-type')?.includes('text/html'))throw new Error('SOURCE_UNAVAILABLE');
    const reader=response.body?.getReader();if(!reader)throw new Error('SOURCE_UNAVAILABLE');let length=0;const chunks:Uint8Array[]=[];
    try{while(true){const {value,done}=await reader.read();if(done)break;const remaining=1500000-length;chunks.push(value.slice(0,remaining));length+=Math.min(value.length,remaining);if(length>=1500000)break;}}finally{await reader.cancel();}
    const bytes=new Uint8Array(length);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
    return parseMenu(new TextDecoder().decode(bytes),url);
  }throw new Error('SOURCE_UNAVAILABLE');
}
export async function signPreview(data:Partial<VenueSnapshot>,uid:string,key:string){return new SignJWT({data,uid}).setProtectedHeader({alg:'HS256'}).setIssuedAt().setExpirationTime('10m').setAudience('venue-preview').sign(new TextEncoder().encode(key));}
export async function restorePreview(receipt:unknown,uid:string,url:string|undefined,key:string):Promise<Partial<VenueSnapshot>>{
  if(!receipt)return {};
  try{const {payload}=await jwtVerify(String(receipt),new TextEncoder().encode(key),{algorithms:['HS256'],audience:'venue-preview'});const d=payload.data as Partial<VenueSnapshot>;if(payload.uid!==uid||d.menuUrl!==url)fail('INVALID_PREVIEW');return d;}catch{return fail('INVALID_PREVIEW');}
}
