import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseParts} from '../functions/_lib/reviewed-parts.js';
import {expand,project,storefront} from '../functions/_lib/order-catalog.js';
const now=Date.parse('2026-12-30T15:00Z'),fx={usd:45,cny:7};
const reviewedParts=parseParts("Demo XY|TEST91001|light|Фонарь|Ліхтар\nDemo XY|TEST91002|light|Фонарь|Ліхтар\nDemo XY|TEST-9081|wheel|Рычаг|Важіль");
const source={id:'o:sample',status:'paid',bought:1,blocked:1,quoted:'2026-10-01',touched:'2026-10-01',title:'private TEST91001 and TEST91002',noteCodes:'do not copy',currency:'CNY',cost:999};
const list=(row,edit={})=>storefront(expand([row],reviewedParts).map(x=>project(x,edit,fx,now)));
test('reviewed product identities only, distinct ids, both languages and no old prices or private metadata',()=>{
 const a=list(source);
 assert.equal(a.length,2);
 assert.equal(new Set(reviewedParts.map(p=>p.sku)).size,reviewedParts.length);
 assert.equal(new Set(expand([source],reviewedParts).map(x=>x.id)).size,2);
 for(const x of a){
   assert.ok(x.title&&x.uk&&x.group);
   assert.doesNotMatch(JSON.stringify(x),/999|private|do not copy|usd|uah|order_id|sample/);
 }
 assert.deepEqual(list(source,{hide:true}),[]);
 assert.deepEqual(list({...source,invalid:true}),[]);
 assert.deepEqual(list({...source,title:'1TEST91001 TEST910022'}),[]);
 assert.deepEqual(list({...source,bought:0,status:'new',blocked:0,touched:'2026-12-29'}),[]);
 assert.equal(list({...source,bought:0,status:'awaiting_payment',blocked:0}).length,2);
 assert.equal(list(source,{confirmed:'2026-12-29',price:20,cc:'USD'})[0].uah,900);
 assert.equal(list(source,{confirmed:'2026-10-01',price:20,cc:'USD'})[0].uah,undefined);
});
test('only explicit article labels in notes can match reviewed products',()=>{
 assert.equal(list({...source,title:'lever',noteCodes:'ignore TEST91001'}).length,0);
 assert.equal(list({...source,title:'lever',noteCodes:'Артикул: TEST-9081'})[0].car,'Demo XY');
});

test('import rejects duplicate keys, unknown columns, contact data',()=>{
 const line='Demo XY|TEST91001|light|Фонарь|Ліхтар';
 for(const invalid of [line+'|EXTRA|field',line+'\n'+line,line+' 123456789',line+'@example.com'])assert.throws(()=>parseParts(invalid));
});
