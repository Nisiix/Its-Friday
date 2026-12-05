import{test}from'node:test';import assert from'node:assert/strict';import{catalogues}from'../../packages/contracts/src/catalogues.ts';
test('all five catalogues have identical keys and interpolation parameters',()=>{const keys=Object.keys(catalogues.it).sort();for(const [locale,cat] of Object.entries(catalogues)){assert.deepEqual(Object.keys(cat).sort(),keys,locale);for(const key of keys){assert.ok(cat[key]?.trim(),`${locale}:${key}`);assert.deepEqual(cat[key].match(/\{\w+\}/g)?.sort()??[],catalogues.it[key].match(/\{\w+\}/g)?.sort()??[],`${locale}:${key}`);}}});
// A key removed from the catalogue but still used shows its raw name on screen; the parity test above cannot see that.
import{readdirSync,readFileSync}from'node:fs';
test('every key the web app asks for exists in the catalogue',()=>{
  const root=new URL('../../apps/web/src/',import.meta.url),used=new Map<string,string>();
  for(const file of readdirSync(root,{recursive:true}) as string[]){if(!/\.(vue|ts)$/.test(file))continue;const source=readFileSync(new URL(file,root),'utf8');
    // First argument of t(…)/plural(…): every quoted word in it is a key, except the right side of a comparison.
    for(const [,fn,arg] of source.matchAll(/\b(t|plural)\(([^,)]*)/g))for(const [,key] of arg.matchAll(/(?<!=)'(\w+)'/g)){used.set(key,file);if(fn==='plural')used.set(`${key}One`,file);}
    if(file==='state.ts')for(const [,key] of source.match(/const errors:[^=]*=\{([^}]*)\}/)![1].matchAll(/:'(\w+)'/g))used.set(key,file);}
  assert.ok(used.size>100,'the extraction found too few keys: check the patterns');
  assert.deepEqual([...used].filter(([key])=>!(key in catalogues.it)).map(([key,file])=>`${key} (${file})`),[]);
});
