import {normalizeSearch} from '../../../packages/contracts/src/index.ts';
export type Town={code:string;name:string;province:string;region:string;keys:string[]};
// One download and one normalisation of the 700 KB list, shared by every field that searches a town.
let towns:Promise<Town[]>|undefined,coordinates:Promise<Record<string,[number,number]>>|undefined;
export const loadTowns=():Promise<Town[]>=>towns??=fetch('/comuni.json').then(r=>r.json()).then(d=>d.items.map((c:any)=>({...c,keys:[c.name,...c.aliases].map(normalizeSearch)})),e=>{towns=undefined;throw e;});
export async function searchTowns(text:string):Promise<Town[]>{const all=await loadTowns(),q=normalizeSearch(text),score=(c:Town)=>c.keys[0]===q?0:c.keys[0].startsWith(q)?1:2;return q.length>1?all.filter(c=>c.keys.some(k=>k.includes(q))).sort((a,b)=>score(a)-score(b)||a.name.localeCompare(b.name)).slice(0,12):[];}
// The position never leaves the device: it is compared here with the town centres, downloaded only on request.
export async function nearestTown(lat:number,lng:number):Promise<Town|undefined>{
 const [all,points]=await Promise.all([loadTowns(),coordinates??=fetch('/comuni-coordinate.json').then(r=>r.json()).then(d=>d.items,e=>{coordinates=undefined;throw e;})]);
 const k=Math.cos(lat*Math.PI/180);let best='',min=Infinity;
 for(const code in points){const dy=points[code][0]-lat,dx=(points[code][1]-lng)*k,d=dx*dx+dy*dy;if(d<min){min=d;best=code;}}
 // About 30 km: farther than that the position is outside Italy or not usable.
 return min<.075?all.find(c=>c.code===best):undefined;
}
