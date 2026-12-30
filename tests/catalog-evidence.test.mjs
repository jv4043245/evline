import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {catalog,ensureCatalog,prices,storefront} from '../functions/_lib/order-catalog.js';
import {reconcile,extract,matcher,ownershipSQL} from '../functions/_lib/catalog-evidence.js';
import {queue,saveScan,invoiceFacts} from '../functions/_lib/catalog-scans.js';
import {onRequestPost} from '../functions/api/admin/catalog-evidence.js';
import {onRequestGet as photo} from '../functions/api/catalog-photo.js';
const before=new Date(Date.now()-86400000).toISOString();
const sku='12345789-00',car='BYD Yuan UP',part={sku,car,group:'body',uk:'Крило',ru:'Крыло'};
async function fixture(){
 const db=new DatabaseSync(':memory:');
 for(const file of readdirSync('migrations').filter(x=>x.endsWith('.sql')).sort())db.exec(readFileSync('migrations/'+file,'utf8'));
 db.exec(`INSERT INTO orders(id,order_number,created_at,updated_at,status) VALUES('a','O-example','${before}','${before}','new');
 INSERT INTO supplier_requests(id,public_number,order_id,supplier_id,supplier_name,access_token,status,car,item_name,created_at,updated_at)
 VALUES('r','SR-example','a','supplier_byd','BYD','fake','quoted','BYD Yuan UP','Переднее правое крыло','${before}','${before}');
 INSERT INTO supplier_quotes(id,supplier_request_id,order_id,supplier_id,part_number,price_cny,created_at,updated_at)
 VALUES('q','r','a','supplier_byd','12345789-00',710,'${before}','${before}');
 INSERT INTO supplier_quote_amounts VALUES('q',665,45);`);

 db.exec(`INSERT INTO orders(id,order_number,created_at,updated_at,item_name) VALUES('b','O-b','${before}','${before}','${sku}');
 INSERT INTO supplier_payments(id,order_id,status,created_at,updated_at,paid_amount,supplier_name) VALUES('p','b','paid','${before}','${before}',1234,'BYD');
 INSERT INTO supplier_room(sender,supplier_id,ru,cn,created_at) VALUES('supplier','supplier_byd','','${sku} 单价 622 元','${before}'),('manager','supplier_byd','','${sku} 单价 554 元','${before}');
 INSERT INTO supplier_request_images VALUES('x','r',null,'data:image/jpeg;base64,/9j/2Q==','request','${before}'),('y','r','q','data:image/jpeg;base64,/9j/2Q==','quote','${before}');`);
 const DB={prepare(sql){const st=db.prepare(sql);let args=[];return {bind(...a){args=a;return this},run:()=>({meta:st.run(...args)}),all:()=>({results:st.all(...args)}),first:()=>st.get(...args)}},batch:qs=>qs.map(s=>s.run())};
 await ensureCatalog(DB);
 db.prepare("INSERT INTO catalog_edits VALUES('approved-parts',?,?)").run(JSON.stringify([part]),before);
 const post=body=>onRequestPost({env:{DB},request:{json:async()=>body}});
 return {db,DB,post};
}
test('read incoming messages only, enforce audit and never expose raw evidence',async()=>{
 const {DB,db,post}=await fixture();
 const items=[{sku,car,number:'O-b',unit:660,cc:'CNY',auto:true,kind:'invoice'}];
 const changes=()=>db.prepare('SELECT total_changes() AS n').get().n;
 const base=changes();
 assert.equal((await post({action:'audit',items:[{...items[0],number:'wrong'}],apply:true})).status,422);
 assert.equal((await post({action:'audit',items})).status,200);
 assert.equal(changes(),base);
 assert.equal((await post({action:'audit',items,apply:true})).status,200);
 const admin=await catalog(DB,true,true),row=admin.rows.find(x=>x.state==='listed');
 assert.equal(row.audit.auto,true);
 assert.deepEqual(row.hints.map(x=>x.unit),[622]);
 assert.equal(row.offers[0].strict,true);
 const pub=await catalog(DB,false,true);
 assert.equal(pub.items.length,1);
 assert.doesNotMatch(JSON.stringify(pub),/622|665|660|invoice|supplier|audit|order_id|O-b/);
 assert.equal(changes(),base+1);
 assert.equal(db.prepare('SELECT count(*) n FROM supplier_reads').get().n,0);
 db.exec("UPDATE supplier_payments SET supplier_name='unknown'");
 assert.equal(db.prepare(ownershipSQL).all().length,0);
});
test('only fresh exact original offers, retail priority, no double counting',()=>{
 function price(change={},edit={},audit={},extra=[]){
  const r={oid:'p',sku,car,state:'listed',id:'o:p',reviewed:part,edit:{audit:{auto:true,sku,car,unit:650,cc:'CNY',...audit},...edit}};
  const q={id:'q:test',sid:'s',rawTitle:'Крило',rawCar:car,rawSku:sku,sku,car,variant:'original',eligible:true,cost:665,quoted:before,edit:{},...change};
  const rows=[r,q,...extra.map(x=>({...q,...x}))];
  reconcile(rows,[part],[{oid:'p',owner:'s'}],{usd:45,cny:7},prices);
  return storefront(rows)[0].uah;
 }
 assert.equal(price(),9310);
 assert.equal(price({sku:'',rawSku:'',rawTitle:'Крило '+sku}),9310);
 assert.equal(price({sku:'',rawSku:'',rawTitle:'Крило '+sku+' + 22222222'}),undefined);
 assert.equal(price({edit:{price:199,cc:'USD',contact:before}}),8955);
 assert.equal(price({itemPrice:8900}),8900);
 for(const c of [{rawCar:'other'},{sid:'xx'},{variant:'used'},{notes:true},{eligible:false},{invalid:true},{quoted:'2020-01-01'},{cost:950},{state:'hidden'},{rawSku:sku+'9'},{cost:0}])assert.equal(price(c),undefined);
 assert.equal(price({},{price:1}),undefined);
 assert.equal(price({},{},{auto:false}),undefined);
 assert.equal(price({},{},{},[{cost:661}]),undefined);
});
test('explicit per item messages, exact references, no freight',()=>{
 const m=matcher([part]);
 assert.equal(extract(sku+' 单价：100元',m)[0].unit,100);
 assert.equal(extract(sku+' 单价：100元 运费 10',m)[0].unit,undefined);
 assert.deepEqual(extract(sku+'1 单价：100元',m),[]);
});
test('invoice arithmetic, deduplication and private photo lifecycle',async()=>{
 const raw={total:212,currency:'CNY',lines:[{sku,quantity:2,unit:100,subtotal:200,fee:false},{sku:'',quantity:1,unit:12,subtotal:12,fee:true}]};
 assert.equal(invoiceFacts({...raw,total:210},[part])[0].unit,undefined);
 assert.equal(invoiceFacts({...raw,currency:'USD'},[part])[0].unit,undefined);
 const {DB,post,db}=await fixture();
 assert.deepEqual((await queue(DB)).map(f=>f.source),['image:y']);
 const env={DB};
 await saveScan(DB,'image:y',[part],raw);
 assert.equal((await queue(DB))[0].items[0].unit,100);
 assert.equal((await saveScan(DB,'image:y',[part],null)).stage,'done');
 await assert.rejects(()=>saveScan(DB,'image:x',[part],raw));
 const body={id:'o:b',sku,action:'photo',approved:true,source:'image:y',image:'data:image/jpeg;base64,/9j/2Q=='};
 assert.equal((await post({...body,source:'image:x'})).status,422);
 assert.equal((await post(body)).status,200);
 const id=(await catalog(DB,false,true)).items[0].photo;
 const get=()=>photo({env,request:new Request('https://example.invalid/?id='+id)});
 assert.equal((await get()).status,200);
 db.exec("UPDATE catalog_edits SET data=json_set(data,'$.hide',1) WHERE source_id='o:b'");
 assert.equal((await get()).status,404);
});

import {fields} from '../admin/catalog/local-reader.js';
test('local OCR keeps only part and money fields, checks total including freight',()=>{
 const data=fields('联系人 private\n2026-12-20 CNY\n'+sku+' 2 100 200\n运费 12\n合计 212',new Set([sku]));
 assert.equal(invoiceFacts(data,[part])[0].unit,100);
 assert.doesNotMatch(JSON.stringify(data),/private/i);
 assert.equal(invoiceFacts({...data,total:200},[part])[0].unit,undefined);
});
test('balanced table with no printed currency is a private suggestion only',()=>{
 const data={currency:'unverified',total:220,lines:[
  {sku,quantity:2,unit:99,subtotal:198,fee:false},
  {sku:'YFSA5678123',quantity:1,unit:22,subtotal:22,fee:true}
 ]};
 const result=invoiceFacts(data,[part]);
 assert.equal(result.length,1);
 assert.equal(result[0].unverified,true);
 assert.equal(result[0].unit,99);
 data.lines[0].unit=89;
 assert.equal(invoiceFacts(data,[part])[0].unit,undefined);
});
test('reviewers see source orders and can retry a blank scan without losing results',async()=>{
 const {DB}=await fixture();
 const [file]=await queue(DB);
 assert.equal(file.orders,'O-example');
 const blank={lines:[]},parsed={lines:[{sku,fee:false}]};
 assert.deepEqual((await saveScan(DB,file.source,[part],blank)).items,[]);
 assert.equal((await saveScan(DB,file.source,[part],parsed,true)).items[0].sku,sku);
 assert.equal((await saveScan(DB,file.source,[part],blank,true)).items[0].sku,sku);
});
import {onRequestPost as importProducts} from '../functions/api/admin/order-catalog.js';
import {onRequestGet as readEvidence} from '../functions/api/admin/catalog-evidence.js';
test('reviewed paid invoice lines without a SKU in the request, no private fields or edits to orders',async()=>{
 const {DB,post,db}=await fixture();
 db.exec(`UPDATE orders SET order_number='O-900001',item_name='check request' WHERE id='b';
 INSERT INTO supplier_documents VALUES('doc','BYD','invoice','',1,'now','team');
 INSERT INTO supplier_document_versions VALUES('v','doc',1,'key','private','image/jpeg',42,'checksum','now','team',NULL);
 INSERT INTO supplier_document_links VALUES('doc','b',NULL,NULL,'now','team');`);
 const raw={total:400,currency:'unverified',lines:['1111222200','2222111100'].map(sku=>({sku,quantity:1,unit:200,subtotal:200,fee:false}))};
 await saveScan(DB,'invoice:v',[],raw);
 const text='Demo XY|11112222-00|wheel|Левый рычаг|Лівий важіль|ABC-123|O-900001';
 const send=body=>importProducts({env:{DB},request:{json:async()=>body}});
 assert.equal((await send({addParts:text.replace('900001','900002')})).status,422);
 assert.equal((await send({addParts:text.replace('11112222','11112223')})).status,422);
 assert.equal((await (await send({checkParts:text})).json()).matched,1);
 assert.equal((await catalog(DB,false,true)).items.length,0);
 assert.equal((await send({addParts:text})).status,200);
 const items=[{number:'O-900001',sku:'11112222-00',car:'Demo XY',unit:200,cc:'CNY',auto:true,kind:'invoice'}];
 const review={number:items[0].number,original:'1111222200',sku:items[0].sku,decision:'listed'};
 const data={action:'audit',items,apply:true,reviews:[review,{...review,original:'2222111100',sku:'22221111-00',decision:'used'}]};
 assert.equal((await post({...data,reviews:[{...review,sku:'22221111-00'}]})).status,422);
 assert.equal((await post(data)).status,200);
 const files=(await (await readEvidence({env:{DB},request:new Request('https://example.invalid/')})).json()).files;
 assert.deepEqual(files.find(f=>f.source==='invoice:v').items.map(i=>i.decision),['listed','used']);
 const pub=await catalog(DB,false,true);
 assert.equal(pub.items[0].sku,items[0].sku);
 assert.doesNotMatch(JSON.stringify(pub),/900001|invoice|22221111|200|used|private|check request/);
 assert.equal(db.prepare("SELECT item_name FROM orders WHERE id='b'").get().item_name,'check request');
 db.exec("UPDATE supplier_payments SET status='canceled'");
 assert.equal((await catalog(DB,false,true)).items.length,0);
});

import {onRequestPost as market} from '../functions/api/admin/catalog-market.js';
import {discover,product,guard,current,shop} from '../functions/_lib/catalog-market.js';
const url='https://mahina.in.ua/catalog/byd-yuan-up/part_12345789_00/';
const item={car,sku,title:part.uk,alias:'',url,links:[],vendorTitle:'BYD original',vendorSku:sku,price:1500,currency:'UAH',status:'stock',delivery:'',at:before,photo:true,conflict:false,note:'private benchmark'};
test('market observations: dry run, exact identity, no public leaks, collisions and rollback',async()=>{
 const {DB,db,post}=await fixture();
 const send=body=>market({env:{DB},request:{json:async()=>body}});
 const seed=(x,apply=true)=>send({action:'seed',items:[x],apply});
 for(const bad of [{url:'http://127.0.0.1/'},{links:['javascript:alert(1)']},{url:'https://mahina.in.ua@other.net/'},{title:'Двері'},{car:'BYD Han'},{alias:'test'},{at:'2099-04-01'},{currency:'EUR'}])
   assert.equal((await seed({...item,...bad})).status,422);
 const get=async()=>(await catalog(DB,true,true)).rows.find(x=>x.sku===sku&&x.reviewed);
 assert.deepEqual(await (await seed(item,false)).json(),{count:1,applied:0});
 assert.equal((await get()).market,undefined);
 assert.deepEqual(await (await seed(item)).json(),{count:1,applied:1});
 assert.equal((await seed(item)).status,422);
 const a=(await get()).market;
 assert.ok(a.current&&a.automatic);
 const update={action:'ignore',sku,version:a.version};
 assert.equal((await send(update)).status,200);
 assert.equal((await send(update)).status,422);
 const b=(await get()).market;
 assert.equal(b.ignored,true);
 assert.equal((await send({action:'rollback',sku,version:b.version})).status,200);
 assert.ok(!(await get()).market.ignored);
 assert.doesNotMatch(JSON.stringify(await catalog(DB,false,true)),/benchmark|mahina|1500|vendor|market/);
 assert.equal(db.prepare('SELECT count(*) n FROM supplier_reads').get().n,0);
 const pic={id:'o:b',sku,car,action:'photo',approved:true,source:'own',image:'data:image/jpeg;base64,/9j/2Q=='};
 assert.equal((await post(pic)).status,422);
 assert.equal((await post({...pic,own:true,car:'wrong'})).status,422);
 assert.equal((await post({...pic,own:true})).status,200);
});
test('automatic prices vetoed on conflict or deviation, never inferred from retail',()=>{
 const check=(change={},m={})=>{
  const row={sku,car,title:part.uk,state:'listed',reviewed:part,priceChecked:true,origin:'quote',pair:{uah:1850},...change};
  guard([row],new Map([['market:'+sku,{...item,...m}]]),false);
  assert.equal(row.market,undefined);
  return row.priceChecked;
 };
 assert.equal(check(),false);
 assert.equal(check({origin:'manager'}),true);
 assert.equal(check({pair:{uah:1800}}),true);
 assert.equal(check({pair:{uah:1000}}),false);
 assert.equal(check({priceChecked:false}),false);
 assert.equal(check({}, {currency:'USD'}),true);
 assert.equal(check({}, {status:'out'}),true);
 assert.equal(check({}, {ignored:true}),true);
 assert.equal(check({}, {at:'2022-07-01'}),true);
 assert.equal(check({pair:{uah:1500}},{conflict:true}),false);
 assert.equal(check({pair:{uah:1500}},{error:'identity'}),false);
 assert.ok(!current({...item,weekly:true},Date.parse(before)+7*86400000));
});
test('product identification uses main product fields, visible delivery, matching prices and exact revisions',()=>{
 const ld={'@type':'Product',name:item.vendorTitle,sku,image:['image.jpg'],offers:{price:1500,priceCurrency:'UAH',url,availability:'InStock'}};
 const doc=p=>'<script type="application/ld+json">'+JSON.stringify(p)+'</script><div>Поставка 90 днів</div>1 500 грн';
 assert.equal(product(doc(ld),item).delivery,'90');
 assert.equal(product(doc(ld),item).status,'order');
 assert.throws(()=>product(doc({...ld,sku:sku+'X'}),item));
 assert.throws(()=>product(doc({...ld,name:'Other'}),item));
 assert.throws(()=>product(doc(ld).replace('1 500','1 400'),item));
 assert.throws(()=>product(doc(ld)+doc(ld),item));
 assert.equal(shop('https://mahina.in.ua/catalog/category/item/?r=0'),false);
 assert.deepEqual(discover('<loc>'+url+'</loc>',[part]),[[sku,url]]);
 assert.deepEqual(discover('<loc>'+url.replace('_00/','_00_x/')+'</loc>',[part]),[]);
 assert.deepEqual(discover('<loc>'+url+'</loc>',[part,{...part,sku:'NEW-12345',alias:sku}]),[]);
});

test('monthly scan: discover a missing source, verify exact product, hold for review and preserve old offer on failure',async t=>{
 const {DB}=await fixture();
 const call=async p=>(await market({env:{DB,MAHINA_CATALOG_PERMISSION:'confirmed'},request:{json:async()=>p}})).json();
 const tick=()=>call({action:'tick'});
 const get=async()=>(await catalog(DB,true,true)).rows.find(x=>x.reviewed).market;
 const replies=[
  '<loc>https://mahina.in.ua/sitemap-products-ru.part4.xml</loc>',
  '<urlset><loc>'+url+'</loc></urlset>',
  '<script type="application/ld+json">'+JSON.stringify({'@type':'Product',sku,name:'BYD original',image:['x'],offers:{price:1500,priceCurrency:'UAH',url}})+'</script>В наличии 1 500 грн'
 ];
 const urls=[];
 t.mock.method(globalThis,'fetch',async (target,options)=>{
   urls.push(target);assert.equal(options.redirect,'manual');
   assert.equal(options.headers.authorization,undefined);
   return replies.length?new Response(replies.shift()):new Response('',{status:503});
 });
 assert.equal((await tick()).done,false);
 assert.equal((await tick()).count,1);
 assert.equal((await get()).conflict,true);
 assert.equal((await tick()).error,false);
 assert.equal((await get()).price,1500);
 assert.equal((await tick()).done,true);
 assert.equal(urls.length,3);
 assert.equal(urls[2],url);
 const m=await get();
 assert.equal((await call({action:'verified',sku,version:m.version,checked:true})).ok,true);
 assert.equal((await get()).conflict,false);
 DB.prepare("UPDATE catalog_edits SET data=json_set(data,'$.attempt',1,'$.at','2020-01-01') WHERE source_id=?").bind('market:'+sku).run();
 assert.equal((await tick()).error,'http503');
 assert.equal((await get()).price,1500);
 assert.equal((await get()).current,false);
 assert.equal((await tick()).done,true);
});

import {fetchMarketPage} from '../functions/_lib/market-fetch.js';
test('no network requests to MAHINA by default, including old UI clients and market search',async t=>{
 const {DB}=await fixture();
 let calls=0;
 t.mock.method(globalThis,'fetch',async()=>{calls++;throw Error('Unexpected network')});
 const send=action=>market({env:{DB},request:{json:async()=>({action,sku})}});
 assert.equal((await (await send('tick')).json()).paused,true);
 for(const action of ['refresh','weekly'])assert.equal((await send(action)).status,403);
 await assert.rejects(fetchMarketPage(url,{home:'https://mahina.in.ua/'},{requests:0,deadline:Date.now()+5000}),/source_permission_required/);
 assert.equal(calls,0);
});
