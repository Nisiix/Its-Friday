import {ref,nextTick} from 'vue';import {normalizeSearch} from '../../../packages/contracts/src/index.ts';
export type Town={code:string;name:string;province:string;region:string;keys:string[]};
// One download and one normalisation of the 700 KB list, shared by every field that searches a town.
let towns:Promise<Town[]>|undefined,coordinates:Promise<Record<string,[number,number,number]>>|undefined;
export const loadTowns=():Promise<Town[]>=>towns??=fetch('/comuni.json').then(r=>r.json()).then(d=>d.items.map((c:any)=>({...c,keys:[c.name,...c.aliases].map(normalizeSearch)})),e=>{towns=undefined;throw e;});
export async function searchTowns(text:string):Promise<Town[]>{const all=await loadTowns(),q=normalizeSearch(text),score=(c:Town)=>c.keys[0]===q?0:c.keys[0].startsWith(q)?1:2;return q.length>1?all.filter(c=>c.keys.some(k=>k.includes(q))).sort((a,b)=>score(a)-score(b)||a.name.localeCompare(b.name)).slice(0,12):[];}
// The position never leaves the device: it is compared here with centre and size of each town, downloaded only on request.
// Returns the most likely towns first; none when the position is more than about 10 km outside every town.
export async function nearbyTowns(lat:number,lng:number):Promise<Town[]>{
 const [all,points]=await Promise.all([loadTowns(),coordinates??=fetch('/comuni-coordinate.json').then(r=>r.json()).then(d=>d.items,e=>{coordinates=undefined;throw e;})]);
 const k=Math.cos(lat*Math.PI/180),near:{code:string;gap:number}[]=[];
 for(const code in points){const [y,x,radius]=points[code],dy=(y-lat)*111.2,dx=(x-lng)*111.2*k,gap=Math.hypot(dx,dy)-radius;if(gap<10)near.push({code,gap});}
 return near.sort((a,b)=>a.gap-b.gap).slice(0,3).map(n=>all.find(c=>c.code===n.code)!).filter(Boolean);
}
// Search state and keyboard handling shared by every town field: `prefix` is the id prefix of the options, `choose` receives the picked town.
export function useTownSearch(prefix:()=>string,choose:(town:Town)=>void,initial=''){
 const search=ref(initial),results=ref<Town[]>([]),index=ref(-1);
 async function find(){results.value=await searchTowns(search.value);index.value=-1;}
 function move(step:number){index.value=Math.max(0,Math.min(index.value+step,results.value.length-1));nextTick(()=>document.getElementById(`${prefix()}-${index.value}`)?.scrollIntoView({block:'nearest'}));}
 function keyboard(e:KeyboardEvent){if(e.key==='ArrowDown'){e.preventDefault();move(1);}if(e.key==='ArrowUp'){e.preventDefault();move(-1);}if(e.key==='Enter'&&results.value[index.value]){e.preventDefault();choose(results.value[index.value]);}if(e.key==='Escape')results.value=[];}
 return {search,results,index,find,keyboard};
}
