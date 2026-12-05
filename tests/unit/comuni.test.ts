import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const towns=JSON.parse(readFileSync('packages/comuni/comuni.json','utf8')).items as {code:string;name:string}[];
const points=JSON.parse(readFileSync('packages/comuni/coordinate.json','utf8')).items as Record<string,[number,number,number]>;
// Same ranking as apps/web/src/towns.ts: distance from the centre minus the size of the town.
const nearest=(lat:number,lng:number)=>{const k=Math.cos(lat*Math.PI/180);let best='',min=Infinity;for(const code in points){const [y,x,r]=points[code],gap=Math.hypot((y-lat)*111.2,(x-lng)*111.2*k)-r;if(gap<min){min=gap;best=code;}}return min<10?towns.find(t=>t.code===best)?.name:undefined;};
test('town coordinates cover the list and stay inside Italy',()=>{
  const missing=towns.filter(t=>!points[t.code]);assert.ok(missing.length<=5,`senza coordinate: ${missing.map(t=>t.name).join(', ')}`);
  for(const [code,[lat,lng,radius]] of Object.entries(points)){assert.ok(towns.some(t=>t.code===code),code);assert.ok(lat>35&&lat<47.2&&lng>6.5&&lng<18.6&&radius>0&&radius<25,`${code} ${lat} ${lng} ${radius}`);}
});
test('a position in a city centre or suburb resolves to that city, abroad to none',()=>{
  for(const [name,lat,lng] of [['Roma',41.893,12.483],['Roma',41.83,12.47],['Milano',45.464,9.19],['Torino',45.07,7.68],['Napoli',40.85,14.27],['Brescia',45.539,10.22],['Livorno',43.55,10.31],['Salerno',40.68,14.76],['Lecce',40.352,18.17],['Sassari',40.727,8.56],['Taranto',40.47,17.24],['Venezia',45.49,12.24],['Genova',44.407,8.934],['Palermo',38.116,13.361],['Cagliari',39.223,9.121]] as const)assert.equal(nearest(lat,lng),name);
  for(const [lat,lng] of [[48.85,2.35],[47.37,8.54],[43.7,7.26],[42,10.5]])assert.equal(nearest(lat,lng),undefined);
});
