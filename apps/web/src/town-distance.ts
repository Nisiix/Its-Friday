// Pure geography, without Vue or network, so that the unit tests exercise the same code as the app.
export type TownPoints=Record<string,[lat:number,lng:number,radiusKm:number]>;
const KM_PER_DEGREE=111.2,MAX_GAP_KM=10,MAX_RESULTS=3;
// Codes of the most likely towns for a position, best first: distance from the centre minus the size of the town,
// so that a wide municipality wins over a small neighbour. None when the position is farther than 10 km from every town.
export function rankTowns(points:TownPoints,lat:number,lng:number):string[]{
 const shrink=Math.cos(lat*Math.PI/180),near:{code:string;gap:number}[]=[];
 for(const code in points){const [y,x,radius]=points[code],gap=Math.hypot((x-lng)*KM_PER_DEGREE*shrink,(y-lat)*KM_PER_DEGREE)-radius;if(gap<MAX_GAP_KM)near.push({code,gap});}
 return near.sort((a,b)=>a.gap-b.gap).slice(0,MAX_RESULTS).map(n=>n.code);
}
