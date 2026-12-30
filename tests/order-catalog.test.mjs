import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {sourceSQL,project,storefront,prices,expand} from '../functions/_lib/order-catalog.js';
import {maximum,bankRates} from '../functions/_lib/catalog-rate.js';
import {onRequestPost} from '../functions/api/admin/order-catalog.js';
const fx={usd:46,cny:7},now=Date.parse('2026-12-30T12:00:00Z'),before='2026-12-15T12:00:00Z';
function fixture(){
 const db=new DatabaseSync(':memory:');
 for(const file of readdirSync('migrations').filter(x=>x.endsWith('.sql')).sort())db.exec(readFileSync('migrations/'+file,'utf8'));
 db.exec(`INSERT INTO orders(id,order_number,created_at,updated_at,status) VALUES('a','O-example','${before}','${before}','new');
 INSERT INTO supplier_requests(id,public_number,order_id,supplier_id,supplier_name,access_token,status,car,item_name,created_at,updated_at)
 VALUES('r','SR-example','a','supplier_byd','BYD','fake','quoted','BYD Yuan UP','Переднее правое крыло','${before}','${before}');
 INSERT INTO supplier_quotes(id,supplier_request_id,order_id,supplier_id,part_number,price_cny,created_at,updated_at)
 VALUES('q','r','a','supplier_byd','18361790-00',710,'${before}','${before}');
 INSERT INTO supplier_quote_amounts VALUES('q',665,45);`);
 return db;
}
test('single price excludes freight, reopens after activity, suppresses partial payments and tracks follow-ups',()=>{
 const db=fixture(),row=(edit={})=>project(db.prepare(sourceSQL).get(),edit,fx,now);
 assert.equal(row().state,'visible');
 assert.equal(row().pair.uah,9310);
 assert.equal(row({contact:'2026-12-28'}).state,'waiting');
 assert.equal(row({hide:true}).state,'hidden');
 assert.equal(row({price:200,cc:'USD'}).pair.uah,9200);
 assert.equal(row({price:7100,cc:'UAH'}).pair.uah,7100);
 assert.equal(storefront([row(),row()]).length,1);
 assert.deepEqual(Object.keys(storefront([row()])[0]),['car','title','sku','variant','uah','usd']);
 db.exec("UPDATE orders SET next_action_at='2027-01-02'");
 assert.equal(row().state,'waiting');
 db.exec("UPDATE orders SET next_action_at=NULL, payment_status='partial'");
 assert.equal(row().state,'draft');
 db.exec("UPDATE orders SET payment_status='unknown';UPDATE supplier_quotes SET part_number=''");
 assert.equal(row().state,'review');
 db.exec("UPDATE supplier_quotes SET price_cny=500");
 assert.equal(row().state,'draft');
});
test('purchase with no quote becomes one draft, copied customer price stays in protected edits',async()=>{
 const db=fixture();
 const DB={prepare(sql){const st=db.prepare(sql);let args=[];return {bind(...a){args=a;return this},run:()=>st.run(...args),all:()=>({results:st.all()})}}};
 const save=async id=>onRequestPost({env:{DB},request:{json:async()=>({id,reply:'r',price:175,cc:'USD'})}});
 assert.equal((await save('q:wrong')).status,422);
 assert.equal((await save('q:q')).status,200);
 await save('q:q');
 assert.equal(db.prepare('SELECT * FROM catalog_edits').all().length,1);
 db.exec(`INSERT INTO orders(id,order_number,created_at,updated_at) VALUES('b','O-b','${before}','${before}');
 INSERT INTO supplier_payments(id,order_id,status,created_at,updated_at,paid_amount) VALUES('p','b','paid','${before}','${before}',1234)`);
 const paid=db.prepare(sourceSQL).all().find(x=>x.order_id==='b');
 assert.equal(project(paid,{},fx,now).pair,null);
 assert.equal(project(paid,{},fx,now).state,'draft');
});
test('maximum dated cash sell ignores cards and old rows',()=>{
 const html=`<h2>Курс доллара в банках Киева</h2><table><tr><td>B</td><td>45 / 46</td><td>45 / 48</td><td>30 декабря 11:00</td></tr><tr><td>B</td><td>45 / 47</td><td>30 ноября 11:00</td></tr></table>
 <h2>Средний курс доллара в обменных пунктах</h2>30.12.2026, 10:00<table>Продажа<tr><td>USD</td><td><div type="exchanger">44</div><div type="exchanger">45</div></td></tr></table>`;
 assert.equal(maximum(html,'USD',new Date(now)).rate,46);
 assert.equal(prices(100,'CNY',null),null);
});

test('legacy calculations are per piece and must balance',()=>{
 const x={id:'o:1',title:'8890969783 — крепёжная клипса — 8 шт. × 15 ¥ = 120 ¥, оригинал'};
 const [line]=expand([x]);
 assert.equal(line.qty,8);assert.equal(line.cost,15);assert.equal(line.notes,1);
 assert.equal(expand([{...x,title:x.title.replace('120','110')}])[0].eligible,undefined);
});

test('bank fallback chooses higher sale, requires a fresh commercial CNY quote',()=>{
 const m=[{currencyCodeA:840,currencyCodeB:980,date:now/1000,rateSell:45},{currencyCodeA:156,currencyCodeB:980,date:now/1000,rateCross:6.8}];
 const p=[{ccy:'USD',base_ccy:'UAH',sale:'45.60'}];
 assert.equal(bankRates(m,p,now).usd,45.6);
 assert.throws(()=>bankRates(m,p,now+5*86400000));
});

test('BYD paired numbers, multiline calculations, packaging, and repeated quotes',()=>{
 const row=fixture().prepare(sourceSQL).get();
 const x=project({...row,sku:'12345678-00 SC3E-1111111A/70_右翼子板总成'}, {},fx,now);
 assert.equal(x.sku,'12345678-00');assert.equal(x.state,'visible');
 const parse=title=>expand([{id:'o:1',title}]);
 assert.equal(parse('Крыло — арт. 12345678-00 — 12 ¥ — оригинал  Капот — арт. 12345677-00 — 1 250 ¥ — оригинал').length,2);
 assert.equal(parse('P0111111 — дверь — 100 ¥ P0111112 — крыло — 50 ¥   DMJMJ — упаковка — 55 ¥').length,2);
 assert.equal(parse('5530000001 — шайба — 45 ¥/шт., 3 шт. = 135 ¥')[0].qty,3);
});
