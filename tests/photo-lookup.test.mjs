import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {replaceLookup,attachLookup} from '../functions/_lib/photo-lookup.js';
function fixture(){
 const db=new DatabaseSync(':memory:');
 function prepare(sql,args=[]){
  const statement=db.prepare(sql);
  return {bind:(...a)=>prepare(sql,a),run:()=>statement.run(...args),all:()=>({results:statement.all(...args)})};
 }
 return {prepare,batch:queries=>queries.map(q=>q.run())};
}
const date='2026-12-30';
const record=['Brand','OE-100','Brand A','https://www.gnsgo.com/parts/test/','','index','',''];
test('photo sources require brand and complete code, deduplicate aliases',async()=>{
 const db=fixture();
 await replaceLookup(db,[record,record],date);
 const {rows}=await attachLookup(db,{rows:['OE100','OE100Z','OE10'].map(sku=>({sku,car:'brand A'})).concat({car:'B',sku:'OE100'},{car:'Brand B',reviewed:{alias:'oe100'}})});
 assert.deepEqual(rows.map(x=>x.references?.length||0),[1,0,0,0,1]);
});
test('bad links fail before replacement and empty lookup does not block orders',async()=>{
 const db=fixture(),rows=[{car:'Brand',sku:'OE100'}];
 assert.equal((await attachLookup(db,{rows})).photoUnavailable,true);
 await replaceLookup(db,[record],date);
 for(const url of ['javascript:alert(1)','https://www.gnsgo.com.evil.test','https://user@www.gnsgo.com']){
  await assert.rejects(replaceLookup(db,[record.with(3,url)],date));
  await assert.rejects(replaceLookup(db,[record.with(4,url)],date));
 }
 assert.equal((await attachLookup(db,{rows})).rows[0].references.length,1);
});
