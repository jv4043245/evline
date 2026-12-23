import {DatabaseSync} from 'node:sqlite';import fs from 'node:fs';import * as p from '../functions/_lib/supplier-portal.js';
import assert from 'node:assert/strict';
import * as h from '../functions/_lib/supplier-hub.js';
import * as admin from '../functions/api/admin/supplier-hub.js';
import * as api from '../functions/api/supplier/request/[token].js';
import {onRequest as dashApi} from '../functions/api/supplier/dashboard/[token].js';
import {createRequire} from 'node:module';
import {onRequestGet as shell} from '../functions/supplier/dashboard/[token].js';
import {onRequestGet as itemShell} from '../functions/supplier/request/[token].js';
// Run from the repository root with Node 22+. All data is synthetic and stays in memory.
// Set PLAYWRIGHT_MODULE to a Playwright installation to also run the offline mobile flow.
global.fetch=async()=>{return Response.json({ok:true,result:{chat:{id:1},message_id:1}})};
const db=new DatabaseSync(':memory:');for(let f of fs.readdirSync('migrations').sort().filter(x=>x.endsWith('.sql')))if(!f.startsWith('0048'))try{db.exec(fs.readFileSync('migrations/'+f,'utf8'))}catch(e){throw e}
let n=0;const env={TELEGRAM_PAYMENTS_CHAT_ID:'1',TELEGRAM_BOT_TOKEN:'mock',SUPPLIER_TRANSLATION_DISABLE_PUBLIC_FALLBACK:'1',DB:{prepare(sql){n++;let a=[],s=db.prepare(sql);return {bind(...args){a=args.map(x=>x??null);return this},first(){return s.get(...a)},run(){let meta=s.run(...a);return {meta:{...meta,last_row_id:meta.lastInsertRowid}}},all(){return {results:s.all(...a)}}}},batch(arr){return arr.map(x=>x.run())}}}
db.exec("insert into orders(id,created_at,updated_at,request_text,item_name) values('test','2026','2026','Внутренняя пометка заказа','Крыло')")
let b=await p.createSupplierRequest(env,'test',{supplier_name:'Test',quantity:3,request_text:'',item_name:'фара'});let t=b.request.access_token;

const s=db.prepare("select * from suppliers where display_name='Test'").get(),d=s.dashboard_access_token;
const dash=(tab,offset=0,q='')=>h.dashboard(env,s,new URLSearchParams({tab,offset,q}));
assert.equal(p.publicSupplierBundle(b).request.request_text_cn,"");
assert.equal((await dash('work')).requests.length,1);
assert.equal((await dash('history')).requests.length,0);
await p.supplierReceipt(env,t,{action:"received"});
env.AI={run:async(model,{messages})=>({response:messages[1].content.includes("你好")?"Здравствуйте":"你好"})};
await p.createSupplierMessageByToken(env,t,{comment_cn:"你好"});
await p.replySupplierRequestClarification(env,b.request.id,{manager_comment:'Здравствуйте'});
assert.equal((await dash('chats')).unread.parts,1);
await h.sendRoom(env,s,"supplier",{message:"你好"});
await h.sendRoom(env,s,"manager",{message:"Здравствуйте"});
assert.equal((await h.room(env,s,"supplier")).messages[0].ru,"Здравствуйте");
assert.equal((await h.room(env,{id:'supplier_byd'},"supplier")).messages.length,0);
const offer={unit_cny:"100",delivery_cost_cny:"20",quote_type:"original",availability:"in_stock"};
await assert.rejects(p.createSupplierQuoteByToken(env,t,{...offer,quote_type:""}));
b=await p.createSupplierQuoteByToken(env,t,offer);
assert.equal(b.quotes[0].price_cny,320);
assert.equal(b.quotes[0].unit_cny,100);
let paid=await p.sendSupplierRequestToPayment(env,b.request.id,{client_approved:true,quote_id:b.quotes[0].id});
assert.equal(paid.payment.requested_amount,320);
await assert.rejects(p.updateSupplierRequestByToken(env,t,{status:'china_tracking',tracking_number:'TEST123456'}));
db.exec("update supplier_payments set status='paid',paid_amount=320,paid_at='2026-12-23'");
assert.equal((await dash("history")).requests.length,1);
db.exec("insert into supplier_payments(id,order_id,supplier_name,status,paid_amount,paid_at,created_at,updated_at,payment_number) values('old','test',' Test ','paid',850,'2025-11-01','2025','2025','P-111'),('other','test','BYD','paid',150,'2025-11-02','2025','2025','P-112'),('unknown','test','Unknown','paid',123,'2025-10-03','2025','2025','P-113')");
assert.deepEqual((await dash("history")).requests.map(r=>r.paid_amount),[320,850]);
assert.equal((await dash("history",0,'P-111')).requests[0].paid_amount,850);
assert.equal((await h.historyCounts(env)).unassigned,1);
let last=await p.createSupplierRequest(env,'test',{supplier_name:'Test',quantity:2,request_text:'',item_name:'фара'});
console.log('PASS: messages, receipts, payment 320, history, isolation');

assert.equal((await p.listChinaPreorders(env)).length,2);
assert.equal((await p.listChinaPreorders(env)).find(x=>x.request.id===b.request.id).payment.status,'paid');
await assert.rejects(p.deleteSupplierRequest(env,b.request.id));
db.exec("INSERT INTO orders(id,created_at,updated_at,item_name) VALUES('legacy','2025','2025','Облицовка багажника');UPDATE supplier_payments SET order_id='legacy' WHERE id='old'");
const legacyPage=await dash('history');
assert.equal(legacyPage.requests[1].item_name_cn,'你好');
assert.equal((await dash("history",0,'你好')).requests.length,1);

if(process.env.PLAYWRIGHT_MODULE){
const {webkit}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||"playwright");
const browser=await webkit.launch();
try{
 const pg=await browser.newPage({viewport:{width:375,height:780}});
 const errors=[];
 pg.on("pageerror",e=>{console.log("error",e.message,e.stack?.slice(0,150));errors.push(e.message)});
 pg.on("dialog",async dialog=>{console.log("dialog",dialog.message().slice(0,100));await dialog.accept()});
 pg.setDefaultTimeout(3500);
 await pg.route("**/*",async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname;
  const request=new Request(req.url(),{method:req.method(),headers:req.headers(),body:req.postData()||undefined});
  const ctx={request,env,params:{token:path.split('/').at(-1)}};
  try{
   const res=path.startsWith("/api/supplier/dashboard/")?await dashApi(ctx):
     path.startsWith("/api/supplier/request/")?await api[({"GET":"onRequestGet","POST":"onRequestPost","PATCH":"onRequestPatch"})[req.method()]](ctx):
     path.startsWith("/api/admin/supplier-hub")?await admin[req.method()==="GET"?"onRequestGet":"onRequestPost"](ctx):
     path.startsWith("/api/admin/supplier-requests")?Response.json({preorders:await p.listChinaPreorders(env)}):
     path.startsWith("/api/")?Response.json({ok:true}):
     path.startsWith("/supplier/dashboard/")?shell(ctx):path.startsWith("/supplier/request/")?itemShell(ctx):null;
   if(res){if(res.status>=400)console.log("HTTP",res.status,(await res.clone().text()).slice(0,100));return await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:await res.text()})}
   let file='.'+path.replace(/\/$/,'/index.html');

   if(!fs.existsSync(file))return await route.fulfill({status:404,body:''});
   await route.fulfill({path:file});
  }catch(e){console.log("route error",e.message.slice(0,150));await route.abort().catch(()=>{})}
 });
 const click=s=>pg.locator(s).first().click(),fill=(s,v)=>pg.locator(s).first().fill(v);
 const show=async()=>assert(await pg.evaluate(()=>document.body.scrollWidth<=innerWidth));
 await pg.goto("https://test.local/supplier/dashboard/"+d);await pg.waitForSelector('[data-part]');await show();
 await click('[data-tab=chats]');await click('[data-general]');await fill('textarea','你好');await click('button[type=submit]');await pg.waitForFunction(()=>document.querySelector('textarea')?.value==='');await show();
 await click('[data-back]');await click('[data-tab=history]');await pg.waitForSelector("details.hub-card");await show();await click('[data-tab=work]');await click('[data-part]');await pg.waitForSelector('[data-message-form]');await show();
 await click('[data-received]');await pg.waitForSelector('[data-received]',{state:'detached'});await fill('[data-message-form] textarea','你好');await click('[data-message-form] button');await pg.waitForSelector('[data-thread] .supplier-chat');await click('.hub-offer summary');
 await pg.selectOption('[name=quote_type]','aftermarket');await pg.selectOption('[name=availability]','order_needed');await fill('[name=unit_cny]','100');await fill('[name=delivery_cost_cny]','20');await click('[data-answer-form] button');await pg.getByText(/220/).first().waitFor();await show();
 await pg.goto("https://test.local/supplier/request/"+t);await pg.waitForSelector('[data-tracking-form]');await show();
 await pg.addInitScript(()=>localStorage.setItem('evline_admin_token','synthetic-admin'));
 await pg.goto("https://test.local/admin/?tab=china");await pg.waitForTimeout(700);await show();
 if(await pg.locator('[data-china-request-panel][aria-hidden=false]').count())await click('[data-china-request-panel] [data-china-request-close]');await click('[data-hub-open]');await pg.waitForSelector('.china-hub select');await show();
 await pg.selectOption('.china-hub select',s.id);await pg.waitForSelector('[data-log] article');await fill('.china-hub textarea','Здравствуйте');await click('.china-hub button[type=submit]');await pg.waitForFunction(()=>document.querySelector('.china-hub textarea').value==='');await click('[data-sales-open]');await pg.waitForSelector('[data-sales] article');await click('[data-dismiss]');await click('.china-hub [data-close]');
 await click('[data-china-open-preorder]');await pg.waitForSelector('[data-china-reply-text]');console.log("PASS admin room and request");
 await click('[data-china-preorder-panel] [data-china-preorder-close]');await click('[data-china-request-open]');
 await pg.selectOption('[data-china-supplier]','BYD');await fill('[data-china-preorder-form] [name=item_name]','фара');
 await click('[data-china-preorder-form] button[type=submit]');await pg.waitForSelector('.china-hub [name=item_name_cn]');
 assert.equal(await pg.inputValue('.china-hub [name=item_name_cn]'),'大灯');await click('[data-cancel]');console.log("PASS preview");
 assert.deepEqual(errors,[]);
}finally{await browser.close()}

}

const callAdmin=async payload=>admin.onRequestPost({env,request:new Request('https://test.local/api/admin/supplier-hub',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})});
const refused=await p.updateSupplierRequestByToken(env,t,{status:'no_stock'});
assert.equal(refused.payment.status,"paid");
assert.equal((await callAdmin({id:s.id,thread:b.request.id,action:"refund",note:"Confirmed"})).status,200);
assert.equal((await dash("work")).requests.length,1);
for(let i=0;i<81;i++)await p.createSupplierRequest(env,'test',{item_name:'фара',supplier_name:'Test'});
n=0;assert.equal((await dash("work",60)).requests.length,22);assert(n<=3);
n=0;assert.equal((await p.listChinaPreorders(env,{limit:120})).length,83);assert(n<30);
await assert.rejects(p.createSupplierRequest(env,'test',{supplier_name:'Test',item_name:'фара',request_text:'Цена 500 грн'}));
await callAdmin({id:s.id,action:"rotate"});
assert.equal(await p.loadSupplierRequestByToken(env,t),null);
await assert.rejects(h.dashboardSupplier(env,d));
console.log("PASS: refund, pagination, privacy, revocation");

const {translateSupplierText}=await import('../functions/_lib/supplier-translation.js');
const fallback={AI:{run:async(model,args)=>args.messages?{response:'Неверный ответ'}:{translated_text:'请发 2 张照片'}},SUPPLIER_TRANSLATION_DISABLE_PUBLIC_FALLBACK:"1"};
assert.equal(await translateSupplierText(fallback,'Пришлите 2 фото'),'请发 2 张照片');
assert.equal(await translateSupplierText(fallback,'Пришлите 3 фото'),'Пришлите 3 фото');

assert.equal(await translateSupplierText({},'ТО'),'车辆保养');
assert.equal(await translateSupplierText({},'передняя панель «телевизор»'),'前端框架（水箱框架）');
assert.equal(await translateSupplierText({},'Пыльник ШРУСа'),'等速万向节防尘套');
assert.equal(await translateSupplierText({},'Шлейф рульової колонки - 9988-00'),'方向盘游丝 - 9988-00');
