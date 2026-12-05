// Centre and size of every municipality, computed from the ISTAT boundaries republished by openpolis (CC-BY).
// The app compares a position with these points on the device: `npm run comuni:coordinate` rebuilds the file.
import {readFile,writeFile} from 'node:fs/promises';
const source='https://raw.githubusercontent.com/openpolis/geojson-italy/master/topojson/limits_IT_municipalities.topo.json';
const topology=process.argv[2]?JSON.parse(await readFile(process.argv[2],'utf8')):await (await fetch(source)).json();
const {scale,translate}=topology.transform;
// TopoJSON arcs are delta-encoded integers: decode each one once into [longitude, latitude] points.
const arcs=topology.arcs.map(arc=>{let x=0,y=0;return arc.map(([dx,dy])=>[(x+=dx)*scale[0]+translate[0],(y+=dy)*scale[1]+translate[1]]);});
const ring=indexes=>indexes.flatMap(i=>i<0?arcs[~i].toReversed():arcs[i]);
// Area and centroid of one ring (shoelace formula); longitude is not corrected because one municipality is small.
function measure(points){let area=0,cx=0,cy=0;for(let i=0;i<points.length;i++){const [x1,y1]=points[i],[x2,y2]=points[(i+1)%points.length],cross=x1*y2-x2*y1;area+=cross;cx+=(x1+x2)*cross;cy+=(y1+y2)*cross;}return area?{area:Math.abs(area/2),lng:cx/(3*area),lat:cy/(3*area)}:{area:0,lng:points[0][0],lat:points[0][1]};}
const layer=Object.values(topology.objects)[0],items={};
for(const geometry of layer.geometries){
 const polygons=geometry.type==='Polygon'?[geometry.arcs]:geometry.arcs;
 // Islands and exclaves: the largest piece is where the town is.
 const main=polygons.map(p=>measure(ring(p[0]))).sort((a,b)=>b.area-a.area)[0];
 // Third value: radius in km of a circle as large as the municipality (at least 300 m: simplified borders can collapse), so that a wide one wins over a small neighbour.
 const radius=Math.max(.3,Math.sqrt(main.area*111.2*111.2*Math.cos(main.lat*Math.PI/180)/Math.PI));
 items[String(geometry.properties.com_istat_code_num).padStart(6,'0')]=[+main.lat.toFixed(4),+main.lng.toFixed(4),+radius.toFixed(1)];
}
const towns=JSON.parse(await readFile('packages/comuni/comuni.json','utf8')).items,missing=towns.filter(t=>!items[t.code]).map(t=>t.name);
for(const code of Object.keys(items))if(!towns.some(t=>t.code===code))delete items[code];
await writeFile('packages/comuni/coordinate.json',JSON.stringify({source,attribution:'ISTAT — Confini delle unità amministrative, elaborazione openpolis (CC-BY)',items}));
console.log(`${Object.keys(items).length} comuni con coordinate; senza: ${missing.length}${missing.length?' ('+missing.join(', ')+')':''}`);
