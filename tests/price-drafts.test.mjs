import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {onRequestPost,onRequestGet,normalizeOffer} from '../functions/api/admin/price-drafts.js';
import {onRequest as authorize} from '../functions/api/admin/_middleware.js';
function db(){
 const sql=new DatabaseSync(':memory:');
 return {prepare(s){
  const stmt=sql.prepare(s);
  let args=[];
  return {bind(...a){args=a;return this},run(){return {meta:stmt.run(...args)}},all(){return {results:stmt.all(...args)}}};
 },batch(a){return a.map(x=>x.run())}};
}
const sample={sku:'ABC-123456',name:'Капот',model:'M',price:'G 100 / OEM 60',cc:'',publish:true};
const url='https://evline.com.ua/api/admin/price-drafts';
function client(){
 const env={DB:db()};
 return {post:async body=>onRequestPost({env,request:new Request(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)})}),
 get:async (q='')=>(await onRequestGet({env,request:new Request(url+q)})).json()};
}
test('private price draft route requires authentication',async()=>{
 const response=await authorize({env:{},request:new Request(url),next(){throw Error('unexpected')}});
 assert.equal(response.status,401);
});
test('invalid batch does not write a partial import and extra fields are ignored',async()=>{
 const {post,get}=client();
 for(const item of [{sku:'L1234567890123456'},{name:'<b>'},{thumb:'https://invalid'},{price:'x'.repeat(651)},{cc:'btc'}]){
  assert.equal((await post({rows:[sample,{...sample,...item}]})).status,422);
 }
 assert.equal((await get()).rows.length,0);
 assert.equal(normalizeOffer(sample).publish,undefined);
});
test('replay retains reviewed titles, differing prices and full suffixes remain separate',async()=>{
 const {post,get}=client();
 const rows=[sample,sample,{...sample,price:'20'},{...sample,sku:sample.sku+'ZC'}];
 assert.equal((await (await post({rows})).json()).saved,3);
 const saved=(await get('?q=abc123456zc')).rows;
 assert.equal(saved.length,1);
 const edit={seq:saved[0].seq,revision:1};
 const edited={edit,rows:[{...saved[0],uk:'Капот'}]};
 assert.equal((await post(edited)).status,200);
 assert.equal((await post(edited)).status,409);
 assert.equal((await (await post({rows})).json()).saved,0);
 const result=await get();assert.equal(result.rows[0].uk,'Капот');assert.equal(result.rows.length,3);
});
test('pagination and server chunk limits',async()=>{
 const {post,get}=client();
 const rows=Array.from({length:21},(_,i)=>({...sample,price:String(i+1)}));
 assert.equal((await post({rows})).status,422);
 await post({rows:rows.slice(0,20)});await post({rows:rows.slice(20)});
 const first=await get();assert.ok(first.more);assert.equal(first.rows.length,20);
 const last=await get('?before='+first.rows.at(-1).seq);assert.equal(last.rows.length,1);assert.equal(last.more,false);
});
import {withApproved,approvedOffer} from '../functions/_lib/price-publication.js';
import {prices} from '../functions/_lib/order-catalog.js';
import {doubled} from '../admin/catalog/price-math.js';
test('unit price x2 keeps packaging, brands and currency separate',()=>{
 const v=doubled('原件: 130 （With original packaging） 40 （No original packaging） · Copy: 33 · OEM: OEM550');
 assert.deepEqual(v.map(x=>x.retail),[260,80,66,1100]);
 assert.deepEqual(doubled('1:1 100 · 0 · 50-80 · 12,50').map(x=>x.retail),[25]);
});
test('publish only explicit retail, block stale offers and omit private photos',async()=>{
 const date=new Date().toISOString().slice(0,10);
 const draft=normalizeOffer({...sample,brand:'Test',model:'L6',uk:'Капот',price:'100',cc:'CNY',date,thumb:'data:image/jpeg;base64,/9j/AAAA'});
 const x=approvedOffer(draft,0);
 assert.equal(x.retail,200);
 assert.throws(()=>approvedOffer({...draft,cc:''},0));
 assert.throws(()=>approvedOffer({...draft,decision:'hold'},'text'));
 assert.throws(()=>approvedOffer({...draft,date:'2020-01-01'},0));
 const map=new Map([['offer:ABC123456',x]]);
 const [p]=withApproved([],map,{usd:40,cny:6},prices);
 assert.equal(p.usd,30);assert.equal(p.uah,1200);
 assert.deepEqual(Object.keys(p).sort(),['alias','car','group','sku','title','uah','uk','usd']);
 assert.equal(withApproved([p],map,null,prices).length,1);
 assert.equal(withApproved([],map,{usd:40,cny:6},prices,Date.now()+32*86400000)[0].usd,undefined);
 const {post,get}=client();await post({rows:[draft]});
 assert.equal((await post({seq:1,revision:1,action:'list',choice:0})).status,200);
 assert.equal((await get()).rows[0].listed,true);
 assert.equal((await post({seq:1,revision:1,action:'withdraw'})).status,200);
 assert.equal((await get()).rows[0].listed,false);
});
