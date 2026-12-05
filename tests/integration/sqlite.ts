import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
export function database(){const db=new DatabaseSync(':memory:');for(const f of readdirSync(new URL('../../apps/api/migrations/',import.meta.url)).filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync(new URL(`../../apps/api/migrations/${f}`,import.meta.url),'utf8'));return {raw:db,db:adapter(db)};}
function adapter(raw:DatabaseSync):D1Database{
  function prepare(sql:string,values:unknown[]=[]):any{return {bind(...v:unknown[]){return prepare(sql,v);},async all(){return {results:raw.prepare(sql).all(...values as any),success:true,meta:{}};},async first(column?:string){const row=raw.prepare(sql).get(...values as any) as any;return row?(column?row[column]:row):null;},async run(){const meta=raw.prepare(sql).run(...values as any);return {success:true,results:[],meta};},sql,values};}
  return {prepare,async batch(statements:any[]){raw.exec('BEGIN');try{const results=statements.map(s=>{const stmt=raw.prepare(s.sql);return stmt.columns().length?{results:stmt.all(...s.values),success:true,meta:{}}:{results:[],success:true,meta:stmt.run(...s.values)};});raw.exec('COMMIT');return results;}catch(e){raw.exec('ROLLBACK');throw e;}},async exec(sql:string){raw.exec(sql);return {count:0,duration:0};}} as unknown as D1Database;
}
