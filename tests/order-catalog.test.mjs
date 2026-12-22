import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { loadCatalog,saveCatalog,publishedCatalog,catalogData } from '../functions/_lib/order-catalog.js';
import { onRequestGet,onRequestPut } from '../functions/api/admin/orders/[id]/catalog.js';
import { onRequestGet as publicFeed } from '../functions/api/parts-catalog.js';

function fixture(t) {
  const sql=new DatabaseSync(':memory:');
  t.after(()=>sql.close());
  sql.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE orders(id TEXT PRIMARY KEY,type,car,item_name,vin,customer_phone,revenue_uah);
    INSERT INTO orders VALUES ('private-id','parts','Li Auto L7','Фара; Бампер','private VIN','private number',25000),
      ('service','byd','BYD','','','',0);
    CREATE TABLE order_items(id,order_id,created_at,title,unit_price_uah,unit_cost_uah);`);
  sql.exec(readFileSync(new URL('../migrations/0027_order_documents.sql',import.meta.url),'utf8'));
  const db={prepare(query){
    const stmt=sql.prepare(query);
    let args=[];
    return {bind(...input){args=input;return this},first:()=>stmt.get(...args),
      all:()=>({results:stmt.all(...args)}),run:()=>({meta:stmt.run(...args)})};
  }};
  return {sql,db};
}

test('catalog: manager can select, reprice and hide one part without changing CRM finances or exposing drafts',async t=>{
  const {db,sql}=fixture(t);
  const env={DB:db,ADMIN_TOKEN:'local-only'};
  const params={id:'private-id'};
  const req=(data,token='local-only')=>({env,params,request:new Request('https://example.test',{
    headers:{authorization:'Bearer '+token,'content-type':'application/json'},method:data?'PUT':'GET',body:JSON.stringify(data)})});
  assert.equal((await onRequestGet(req(undefined,'wrong'))).status,401);
  assert.equal((await onRequestPut(req({},'wrong'))).status,401);
  assert.deepEqual(await publishedCatalog(db),[]);
  const data=await (await onRequestGet(req())).json();
  assert.equal(data.brand,'Li Auto');assert.equal(data.model,'L7');
  assert.deepEqual(data.items.map(row=>[row.title,row.price,row.published]),[['Фара','',false],['Бампер','',false]]);
  Object.assign(data.items[0],{published:true,price:'4000,05',en:'Headlight',notes:'private'});
  data.items[1].price='3200';
  const saved=await (await onRequestPut(req(data))).json();
  assert.equal(saved.revision,1);
  assert.deepEqual((await loadCatalog(db,params.id)),saved);
  const feed=await publicFeed({env});
  assert.equal(feed.headers.get('cache-control'),'no-store');
  assert.deepEqual(await feed.json(),{items:[{brand:'Li Auto',model:'L7',names:['Фара','Фара','Headlight'],category:'light',uah:4000.05}]});
  await assert.rejects(onRequestPut(req(data)),{status:409});
  saved.items[0].price='4500';
  const next=await saveCatalog(db,params.id,'manager',saved);
  assert.equal((await publishedCatalog(db))[0].uah,4500);
  next.items[0].published=false;
  await saveCatalog(db,params.id,'manager',next);
  assert.deepEqual(await publishedCatalog(db),[]);
  assert.equal((await loadCatalog(db,params.id)).items[0].price,'4500.00');
  assert.equal(sql.prepare('SELECT revenue_uah FROM orders WHERE id=?').get(params.id).revenue_uah,25000);
  sql.exec("DELETE FROM orders WHERE id='private-id'");
  assert.equal(sql.prepare('SELECT count(*) n FROM order_catalog').get().n,0);
});

test('catalog: ready document or structured order unit prices, never payments, supplier costs or notes',async t=>{
  const {sql,db}=fixture(t);
  sql.prepare("INSERT INTO order_documents VALUES ('d','private-id',1,'today','test','ready',?)")
    .run(JSON.stringify({items:[{title:'Капот',price:'400.00',quantity:3,notes:'private'}]}));
  assert.equal((await loadCatalog(db,'private-id')).items[0].price,'400.00');
  sql.exec("INSERT INTO order_items VALUES ('i','private-id','today','Диск',123,70)");
  const item=(await loadCatalog(db,'private-id')).items[0];
  assert.equal(item.price,'123.00');assert.equal(item.published,false);
  await assert.rejects(loadCatalog(db,'service'),{status:404});
  await assert.rejects(saveCatalog(db,'missing','test',{}),{status:404});
});

test('catalog: fail closed for invalid prices, contacts, VIN, malformed selections and duplicates',()=>{
  const row={title:'Бампер',category:'body',published:true,price:'4200'};
  const data={brand:'AVATR',model:'11',items:[row]};
  for(const patch of [{published:'true'},{title:''},{title:'<svg>'},{title:'VIN LHGCM82633A004352'},
    {ru:'+380 93 123 45 67'},{en:'buyer@company.com'},{category:'test'},
    ...['0','-1','1e4','',null,'123.555','Infinity'].map(price=>({price}))]){
    assert.throws(()=>catalogData({...data,items:[{...row,...patch}]}),{status:400});
  }
  assert.throws(()=>catalogData({...data,items:[row,row]}),{status:400});
  assert.throws(()=>catalogData({...data,brand:''}),{status:400});
});
