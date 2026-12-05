import {test} from 'node:test';import assert from 'node:assert/strict';
import {exportBackup,importBackup} from '../../apps/api/src/backup.ts';
import {createState,command,current} from '../../apps/api/src/domain.ts';
import {projection} from '../../apps/api/src/sheets.ts';
const now=Date.parse('2026-12-04T10:00:00Z');
const profile={id:'a',name:'A',email:'a@example.it',locale:'it' as const,theme:'system' as const,preferences:['pizza'],createdAt:new Date(now).toISOString()};
function populated(){const s=createState(profile,'Originale',true,now);command(s,'a','subgroup',{name:'Design'},now);command(s,'a','member',{id:'a',subgroupId:s.subgroups[0].id},now);command(s,'a','configure',{start:true},now);
  const o=command(s,'a','order',{turnId:current(s)!.id,venue:{name:'Pizza',municipalityCode:'058091',municipalityName:'Roma',delivery:[]},mealDate:'2026-12-04',cutoffAt:'2026-12-04T12:00:00Z'},now) as any;
  command(s,'a','meal',{orderId:o.id,itemsText:'Margherita',priceCents:950},now);command(s,'a','review',{orderId:o.id,stars:5,note:'Buona'},now);command(s,'a','invite',{email:'b@example.it',hash:'secret-invitation-hash'},now);return s;
}
test('backup preserves the archive and teams but imports no live access or active collection',()=>{
 const original=populated(),backup=exportBackup(original,now),copy=importBackup(backup,{...profile,id:'new-owner'},'Copia',now);
 assert.equal(JSON.stringify(backup).includes('secret-invitation-hash'),false);assert.equal(JSON.stringify(backup).includes('preferences'),false);
 assert.equal(copy.group.creatorId,'new-owner');assert.equal(copy.group.started,false);assert.equal(copy.group.currentTurnId,undefined);
 assert.deepEqual(copy.members.filter(m=>m.active).map(m=>m.id),['new-owner']);assert.equal(copy.subgroups[0].name,'Design');
 assert.equal(copy.mealRequests[0].priceCents,950);assert.equal(copy.reviews[0].note,'Buona');assert.equal(copy.orders[0].imported,true);
 assert.notEqual(copy.orders[0].id,original.orders[0].id);assert.notEqual(copy.reviews[0].authorId,original.reviews[0].authorId);
 assert.equal(copy.reviews[0].orderId,copy.orders[0].id);assert.equal(copy.invites.length,0);assert.equal(copy.pollVotes.length,0);
 assert.throws(()=>command(copy,'new-owner','member',{id:copy.members[1].id,active:true},now),{message:'IMPORTED_ARCHIVE'});
 assert.throws(()=>command(copy,'new-owner','review',{orderId:copy.orders[0].id,stars:4,note:'New'},now),{message:'IMPORTED_ARCHIVE'});
});
test('backup rejects broken references, duplicate IDs, unsafe links, invalid prices and unsupported versions',()=>{
 for(const change of [
  (b:any)=>b.version=2,
  (b:any)=>b.data.orders[0].venueId='foreign',
  (b:any)=>b.data.members.push(b.data.members[0]),
  (b:any)=>b.data.orders[0].venue.menuUrl='javascript:alert(1)',
  (b:any)=>b.data.mealRequests[0].priceCents=-1
 ]){const b=structuredClone(exportBackup(populated(),now));change(b);assert.throws(()=>importBackup(b,profile,'Copia',now));}
});
test('an unfinished poll becomes an archived result without importing individual votes',()=>{
 const s=createState(profile,'Poll',false,now);command(s,'a','configure',{start:true},now);
 const p=command(s,'a','poll',{turnId:current(s)!.id,options:['Uno','Due'].map(name=>({name,municipalityCode:'058091',municipalityName:'Roma',delivery:[]})),mealDate:'2026-12-04',voteCutoffAt:'2026-12-04T11:00:00Z',cutoffAt:'2026-12-04T12:00:00Z'},now) as any;
 command(s,'a','vote',{pollId:p.id,optionId:p.options[1].id},now);p.recoveredLate=true;const copy=importBackup(exportBackup(s,now),profile,'Copia',now);
 assert.equal(copy.polls[0].recoveredLate,true);assert.deepEqual(copy.polls[0].counts,[0,1]);assert.equal(copy.polls[0].state,'cancelled');assert.equal(copy.polls[0].resolution,'backup_import');assert.equal(copy.pollVotes.length,0);assert.equal(copy.polls[0].eligible.length,0);
 const row=projection(copy)['Storico sondaggi'][1];assert.equal(row[3],'');assert.equal(row[4],'[0,1]','two-option poll keeps the fixed spreadsheet columns');
});
