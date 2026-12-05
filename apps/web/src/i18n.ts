import { computed,ref } from 'vue';
import { resolveLocale, type Locale } from '../../../packages/contracts/src/index.ts';
export const language=ref<Locale>(resolveLocale([localStorage.getItem('friday-language')??'',...navigator.languages]));
export const locales={it:'Italiano',en:'English',de:'Deutsch',fr:'Français',es:'Español'};
export {catalogues} from '../../../packages/contracts/src/catalogues.ts';
import {catalogues} from '../../../packages/contracts/src/catalogues.ts';
export function t(key:string,params:Record<string,string|number>={}){return (catalogues[language.value][key]??catalogues.en[key]??key).replace(/\{(\w+)\}/g,(_,name)=>String(params[name]??''));}
export const plural=(key:string,count:number)=>t(count===1?`${key}One`:key,{count});
export const decimal=(value:number)=>new Intl.NumberFormat(language.value,{minimumFractionDigits:1,maximumFractionDigits:1}).format(value);
export const money=(cents:number)=>new Intl.NumberFormat(language.value,{style:'currency',currency:'EUR'}).format(cents/100);
/** Weekday name, 1 = Monday … 7 = Sunday (1 January 2024 was a Monday). */
export const weekdayName=(day:number,width:'short'|'long'='short')=>new Intl.DateTimeFormat(language.value,{weekday:width,timeZone:'UTC'}).format(Date.UTC(2024,0,day));
export const date=(value:string)=>new Intl.DateTimeFormat(language.value,{timeZone:'Europe/Rome',dateStyle:'medium',...(value.includes('T')?{timeStyle:'short' as const}:{})}).format(new Date(value.includes('T')?value:`${value}T12:00:00Z`));
