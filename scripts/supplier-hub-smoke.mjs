import {onRequestGet as manager} from '../functions/api/admin/partners.js';
import {onRequestPatch as reply} from '../functions/api/admin/supplier-requests/[id].js';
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
let n=0;const env={TELEGRAM_PAYMENTS_CHAT_ID:'1',TELEGRAM_BOT_TOKEN:'mock',SUPPLIER_TRANSLATION_DISABLE_PUBLIC_FALLBACK:'1',DB:{prepare(sql){n++;let a=[],s=db.prepare(sql);return {bind(...args){a=args.map(x=>x??null);return this},async first(){return s.get(...a)},run(){let meta=s.run(...a);return {meta:{...meta,last_row_id:meta.lastInsertRowid}}},all(){return {results:s.all(...a)}}}},batch(arr){return arr.map(x=>x.run())}}}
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
// A combined transfer must not mark the customer paid or overwrite an international waybill.
db.exec("SAVEPOINT allocation");
try {
 const {updateSupplierPayment}=await import('../functions/_lib/supplier-payments.js');
 const extra=await p.createSupplierRequest(env,'test',{supplier_name:'Test',quantity:1,item_name:'дверь'});
 const extraQuote=await p.createSupplierQuoteByToken(env,extra.request.access_token,{...offer,delivery_cost_cny:'0'});
 const second=await p.sendSupplierRequestToPayment(env,extra.request.id,{client_approved:true,quote_id:extraQuote.quotes[0].id});
 const src=paid.payment.id,dst=second.payment.id;
 db.prepare("UPDATE supplier_payments SET status='paid',paid_amount=420,paid_currency='CNY' WHERE id=?").run(src);
 db.prepare("INSERT INTO supplier_payment_receipts(id,created_at,supplier_payment_id,order_id,amount,currency,telegram_file_id) VALUES('combo','2026',?,'test',420,'CNY','synthetic')").run(src);
 await assert.rejects(updateSupplierPayment(env,src,{allocate_ids:[dst,dst]}),e=>e.status===409);
 await updateSupplierPayment(env,src,{allocate_ids:[dst]});
 await assert.rejects(updateSupplierPayment(env,src,{allocate_ids:[dst]}),e=>e.status===409);
 assert.equal(db.prepare("SELECT SUM(paid_amount) n FROM supplier_payments WHERE status='paid'").get().n,420);
 assert.equal(db.prepare("SELECT SUM(amount) n FROM supplier_payment_receipts").get().n,420);
 db.exec("UPDATE orders SET tracking_number='INTL001' WHERE id='test'");
 await p.updateSupplierRequestByToken(env,t,{status:'china_tracking',tracking_number:'TEST123456'});
 await p.updateSupplierRequestByToken(env,extra.request.access_token,{status:'china_tracking',tracking_number:'TEST999999'});
 assert.equal(db.prepare("SELECT count(distinct tracking_number) n FROM supplier_tracking_events WHERE status='china_tracking'").get().n,2);
 const parent=db.prepare("SELECT * FROM orders WHERE id='test'").get();
 assert.equal(parent.tracking_number,'INTL001');
 assert.notEqual(parent.payment_status,'paid');
 const {onRequestPatch}=await import('../functions/api/admin/orders/[id].js');
 const response=await onRequestPatch({params:{id:'test'},env,request:new Request('https://test.local/api/admin/orders/test',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({expected_updated_at:'2025',tracking_number:''})})});
 assert.equal(response.status,409);
 for(const sample of ['Внутренняя ручка двери','ШРУС внутренний','зарядка телефона','04465-33471','OEM 0986494123'])p.assertSupplierTextSafe(sample);
 assert.throws(()=>p.assertSupplierTextSafe('номер клиента 0991234567'));
 console.log('PASS allocation, duplicate rejection, separate tracks, stale order, part codes');
}finally{db.exec("ROLLBACK TO allocation; RELEASE allocation")}
db.exec("update supplier_payments set status='paid',paid_amount=320,paid_at='2026-12-23'");
assert.equal((await dash("history")).requests.length,1);
db.exec("insert into supplier_payments(id,order_id,supplier_name,status,paid_amount,paid_at,created_at,updated_at,payment_number) values('old','test',' Test ','paid',850,'2025-11-01','2025','2025','P-111'),('other','test','BYD','paid',150,'2025-11-02','2025','2025','P-112'),('unknown','test','Unknown','paid',123,'2025-10-03','2025','2025','P-113')");
assert.deepEqual((await dash("history")).requests.map(r=>r.paid_amount),[320,850]);
assert.equal((await dash("history",0,'P-111')).requests[0].paid_amount,850);
assert.equal((await h.historyCounts(env)).unassigned,1);
let last=await p.createSupplierRequest(env,'test',{supplier_name:'Test',quantity:2,request_text:'',item_name:'фара'});
console.log('PASS: messages, receipts, payment 320, history, isolation');

assert.equal((await p.listChinaPreorders(env)).length,2);
db.exec("SAVEPOINT archive");
try{
 const archive=id=>reply({env,params:{id},request:new Request("https://test.local/api/admin/supplier-requests/"+id,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({action:"archive",reason:"synthetic"})})});
 assert.equal((await archive(b.request.id)).status,409);
 await p.createSupplierMessageByToken(env,last.request.access_token,{comment_cn:"你好"});
 assert.equal((await archive(last.request.id)).status,200);
 const archived=await p.listChinaPreorders(env,{status:'canceled'});
 assert.equal(archived.length,1);
 assert(archived[0].tracking_events.length);
 await assert.rejects(p.createSupplierMessageByToken(env,last.request.access_token,{comment_cn:"你好"}));
}finally{db.exec('ROLLBACK TO archive; RELEASE archive')}
assert.equal((await p.listChinaPreorders(env)).find(x=>x.request.id===b.request.id).payment.status,'paid');
await assert.rejects(p.deleteSupplierRequest(env,b.request.id));
db.exec("INSERT INTO orders(id,created_at,updated_at,item_name) VALUES('legacy','2025','2025','Облицовка багажника');UPDATE supplier_payments SET order_id='legacy' WHERE id='old'");
const legacyPage=await dash('history');
assert.equal(legacyPage.requests[1].item_name_cn,'后备箱内饰板');
assert.equal((await dash("history",0,'内饰板')).requests.length,1);

const managerGet=async query=>manager({env,request:new Request("https://test.local/api/admin/partners?"+new URLSearchParams(query))});
const index=(await (await managerGet({})).json()).suppliers;
const testSupplier=index.find(a=>a.id===s.id);
assert.equal(testSupplier.payments,2);
assert.equal(testSupplier.active,2);
assert.equal(testSupplier.waiting,1);
assert(testSupplier.unread>0&&testSupplier.general>0);
const managerRows=async()=> (await (await managerGet({id:s.id})).json()).items;
assert.equal((await managerRows()).length,2);
assert.equal((await (await managerGet({id:s.id,payments:1})).json()).items.length,2);
assert.equal((await managerGet({id:index.find(a=>a.id!==s.id).id,thread:b.request.id})).status,404);
const bundle=await (await managerGet({id:s.id,thread:b.request.id})).json();
assert.equal(bundle.request.payment_status,"paid");
assert(!JSON.stringify(bundle).includes(t));
const setTestState=db.prepare("UPDATE supplier_requests SET status=? WHERE id=?");
for(const [status,bucket] of [["china_tracking","open"],["china_warehouse","done"],["closed","done"],["canceled","stopped"],["no_stock","open"]]){
 setTestState.run(status,b.request.id);
 assert.equal((await managerRows()).find(r=>r.id===b.request.id).bucket,bucket);
}
setTestState.run(bundle.request.status,b.request.id);
const {onRequest:guard}=await import('../functions/api/admin/_middleware.js');
const protect=key=>guard({env:{...env,ADMIN_TOKEN:'synthetic-admin'},request:new Request('https://test.local/api/admin/partners',{headers:{authorization:'Bearer '+key}}),next:()=>managerGet({})});
assert.equal((await protect('')).status,401);
assert.equal((await protect(d)).status,401);
assert.equal((await protect('synthetic-admin')).headers.get('cache-control'),'no-store');
console.log("PASS manager isolation, counts, paid history, statuses, auth");
const {onRequestGet:ratesApi}=await import('../functions/api/admin/cash-rates.js');
const priorFetch=global.fetch;
global.fetch=async url=>{
 if(!String(url).startsWith('https://minfin.com.ua/ua/'))return new Response(null,{status:503});
 const date=new Date().toLocaleDateString('de-DE',{timeZone:'Europe/Kyiv',day:'2-digit',month:'2-digit',year:'numeric'});
 const code=url.includes('/usd/')?'USD':'CNY';
 return new Response('<h2>Курс в обмінних пунктах</h2>'+date+', 10:00 Продаж<table><tr><td>'+code+'</td><td><div type="exchanger">5</div></td><td><div type="exchanger">'+(code==='USD'?40:6)+'</div></td></tr></table>');
};
const rateRequest=token=>({env,params:{token},request:new Request('https://test.local/?cash=1')});
assert.equal((await dashApi(rateRequest('missing'))).status,404);
assert.equal((await (await dashApi(rateRequest(d))).json()).cny.rate,6);
assert.equal((await (await api.onRequestGet(rateRequest(t))).json()).usd.rate,40);
global.fetch=priorFetch;
console.log('PASS cash fallback and both authenticated supplier endpoints');
if(process.env.PLAYWRIGHT_MODULE){
const {webkit}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||"playwright");
const browser=await webkit.launch();
try{
 const pg=await browser.newPage({viewport:{width:375,height:780}});
 const errors=[];
 const {onRequestPost:replyDraft}=await import('../functions/api/admin/client-reply.js');
 const {onRequestPost:createOrder}=await import('../functions/api/admin/orders.js');
 const {onRequestPost:sendPart}=await import('../functions/api/admin/orders/[id]/supplier-requests.js');
 let lookups=0,ordersSent=0;
 const ai={run:async()=>({response:JSON.stringify({part:'фары',variants:['Новая, оригинал','Б/у, трещина на креплении']})})};
 const lookup=async request=>{
   const payload=await request.json();
   lookups++;
   if(payload.action!=='continue'){
     assert(!payload.message&&!payload.vin&&payload.query);
     return Response.json({run:{id:'local',status:'pending'},summary:{work:{version:1}}});
   }
   assert.equal(payload.run_id,'local');
   return Response.json({run:{status:'completed'},summary:{items:[{key:'lamp',label:'Фара'}]},
    offers:[10000,12000].map((price_uah,i)=>({item_key:'lamp',price_uah,source_name:'Магазин '+i,title:'Фара правая BYD',match_type:'exact',verified_product:true,part_type:'original',condition:'new',availability:'in_stock'}))});
 };
 pg.on("pageerror",e=>{console.log("error",e.message,e.stack?.slice(0,150));errors.push(e.message)});
 pg.on("dialog",async dialog=>{console.log("dialog",dialog.message().slice(0,100));await dialog.accept()});
 pg.setDefaultTimeout(3500);
 await pg.route("**/*",async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname;
  // Let WebKit decode local image previews instead of looking for a file on disk.
  if(url.protocol==='blob:')return route.continue();
  const request=new Request(req.url(),{method:req.method(),headers:req.headers(),body:req.postData()||undefined});
  const ctx={request,env,params:{token:path.split('/').at(-1)}};
  try{
   const res=path==="/api/admin/client-reply"?await replyDraft({...ctx,env:{AI:ai}}):
     path==="/api/admin/market-search"?await lookup(request):
     path==="/api/admin/orders"&&req.method()==="POST"?(ordersSent++,await createOrder(ctx)):
     path.startsWith("/api/admin/orders/")&&path.endsWith("/supplier-requests")?await sendPart({...ctx,params:{id:path.split("/")[4]}}):
     path==="/api/admin/cash-rates"?await ratesApi():
     path.startsWith("/api/supplier/dashboard/")?await dashApi(ctx):
     path.startsWith("/api/supplier/request/")?await api[({"GET":"onRequestGet","POST":"onRequestPost","PATCH":"onRequestPatch"})[req.method()]](ctx):
     path==="/api/admin/partners"?await manager(ctx):
     path.startsWith("/api/admin/supplier-requests/")&&req.method()==="PATCH"?await reply({...ctx,params:{id:path.split('/').at(-1)}}):
     path.startsWith("/api/admin/supplier-hub")?await admin[req.method()==="GET"?"onRequestGet":"onRequestPost"](ctx):
     path.startsWith("/api/admin/supplier-requests")?Response.json({preorders:await p.listChinaPreorders(env)}):
     path.startsWith("/api/")?Response.json({ok:true}):
     path.startsWith("/supplier/dashboard/")?shell(ctx):path.startsWith("/supplier/request/")?itemShell(ctx):null;
   if(res){if(res.status>=400)console.log("HTTP",res.status,(await res.clone().text()).slice(0,100));return await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())})}
   let file='.'+path.replace(/\/$/,'/index.html');

   if(!fs.existsSync(file))return await route.fulfill({status:404,body:''});
   await route.fulfill({path:file});
  }catch(e){console.log("route error",e.message.slice(0,150));await route.abort().catch(()=>{})}
 });
 const click=s=>pg.locator(s).first().click(),fill=(s,v)=>pg.locator(s).first().fill(v);
 const show=async()=>assert(await pg.evaluate(()=>document.body.scrollWidth<=innerWidth));
 const openSheet=async()=>{
  const sheet=pg.locator('.order-sheet').first();
  await sheet.waitFor();
  if(!await sheet.evaluate(el=>el.open))await sheet.locator(':scope>summary').click();
  await pg.waitForSelector('[data-part]');
 };
 await pg.goto("https://test.local/supplier/dashboard/"+d);await openSheet();await show();
 const photo=await pg.evaluate(async()=>{
   const canvas=document.createElement("canvas");
   canvas.width=canvas.height=1280;
   const ctx=canvas.getContext("2d"),pixels=ctx.createImageData(1280,1280);
   for(let i=0;i<pixels.data.length;i+=65536)crypto.getRandomValues(pixels.data.subarray(i,i+65536));
   ctx.putImageData(pixels,0,0);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
   const {prepareChatAttachment}=await import(document.querySelector('script[src*="supplier.js"]').src);
   const prepared=await prepareChatAttachment({files:[new File([blob],"part.png",{type:"image/png"})]});
   return {bytes:blob.size,prepared};
 });
 assert(photo.bytes>4000000&&photo.prepared.attachment_data_url.length<=1500000);
 for(let i=0;i<3;i++)await p.createSupplierMessageByToken(env,t,photo.prepared);
 const thread=p.publicSupplierBundle(await p.loadSupplierRequestByToken(env,t));
 const photos=thread.tracking_events.flatMap(v=>v.attachments);
 assert.equal(photos.length,3);
 assert(JSON.stringify(thread).length<12000);
 const imageResponse=await api.onRequestGet({env,params:{token:t},request:new Request("https://test.local"+photos[0].url)});
 assert.equal(imageResponse.headers.get("content-type"),"image/jpeg");
 assert((await imageResponse.arrayBuffer()).byteLength>1000);
 console.log("PASS: compressed mobile PNG, three attachments, response bytes",JSON.stringify(thread).length);
 // Synthetic chat prices. Check all three clients without altering the stored text.
 const ru='Цена 120 юаней, доставка 15 долларов. Есть и аналог',cn='单价120元，运费15美元';
 db.prepare("UPDATE supplier_room SET cn=?,ru=? WHERE sender='supplier'").run(cn,ru);
 db.prepare("UPDATE supplier_tracking_events SET comment_cn=?,comment_translated=? WHERE status='sent'").run(cn,ru);
 db.prepare("INSERT INTO supplier_tracking_events(id,supplier_request_id,order_id,supplier_id,status,tracking_number,comment_cn,comment_translated,created_at) VALUES('chat-price',?,'test',?,'needs_info','',?,?,?)").run(last.request.id,s.id,cn,ru,new Date().toISOString());
 const checkPrices=async selector=>{
   await pg.waitForFunction(sel=>{
     const text=document.querySelector(sel)?.textContent||'';
     return text.includes('(≈$18.00)')&&text.includes('(≈¥100.00)');
   },selector,{timeout:3500});
   await show();
 };
 const field=await pg.waitForSelector(".hub-search");
 await field.focus();
 await field.dispatchEvent("compositionstart");
 await field.fill("deng");
 await pg.waitForTimeout(430);
 assert(await field.evaluate(e=>e.isConnected&&document.activeElement===e));
 await field.fill("大灯");
 await field.dispatchEvent("compositionend");
 await pg.waitForTimeout(450);
 assert(await field.evaluate(e=>e.isConnected&&document.activeElement===e));
 await field.fill("");
 await pg.waitForTimeout(450);
 await click('[data-tab=chats]');await click('[data-general]');await checkPrices('[data-room]');await fill('textarea','你好');await click('button[type=submit]');await pg.waitForFunction(()=>document.querySelector('textarea')?.value==='');await show();
 await click('[data-back]');await click('[data-tab=history]');await pg.waitForSelector("details.hub-card");assert((await pg.locator("details.hub-card").first().textContent()).includes("/ ≈$"));await show();await click('[data-tab=work]');await openSheet();await click('[data-part]');await pg.waitForSelector('[data-message-form]');await show();
 await pg.goBack();await pg.waitForSelector('[data-part]');
 await pg.goForward();await pg.waitForSelector('[data-message-form]');
 await fill('[data-message-form] textarea','草稿');
 await pg.reload();await pg.waitForSelector('[data-message-form]');
 assert.equal(await pg.inputValue('[data-message-form] textarea'),'草稿','reload restores part draft');
 await click('[data-supplier-lang=ru]');
 await pg.waitForFunction(()=>document.documentElement.lang.startsWith("ru"));
 assert.equal(await pg.inputValue('[data-message-form] textarea'),'草稿','draft after changing language');
 await click('[data-back]');await click('[data-tab=chats]');await click('[data-general]');
 assert.equal(await pg.inputValue('[data-message-form] textarea'),'','no cross-thread draft');
 await click('[data-back]');await click('[data-tab=work]');await openSheet();await click('[data-part]');
 assert.equal(await pg.inputValue('[data-message-form] textarea'),'草稿','draft on return');
 await click('[data-supplier-lang=zh]');await pg.waitForFunction(()=>document.documentElement.lang.startsWith("zh"));
 await click('[data-received]');await pg.waitForSelector('[data-received]',{state:'detached'});await fill('[data-message-form] textarea','你好');await click('[data-message-form] button');await pg.waitForSelector('[data-thread] .supplier-chat');await click('.hub-offer summary');
 await pg.selectOption('[name=quote_type]','aftermarket');await pg.selectOption('[name=availability]','order_needed');await fill('[name=unit_cny]','100');await fill('[name=delivery_cost_cny]','20');await click('[data-answer-form] button');await pg.getByText(/220/).first().waitFor();await show();
 await pg.goto("https://test.local/supplier/request/"+t);await pg.waitForSelector('[data-tracking-form]');await checkPrices('[data-thread]');await show();
 await pg.addInitScript(()=>localStorage.setItem('evline_admin_token','synthetic-admin'));
 await pg.goto("https://test.local/admin/?tab=china");await pg.waitForTimeout(700);await show();
 if(await pg.locator('[data-china-request-panel][aria-hidden=false]').count())await click('[data-china-request-panel] [data-china-request-close]');await click('[data-hub-open]');await pg.waitForSelector('.china-hub select');await show();
 await pg.selectOption('.china-hub select',s.id);await pg.waitForSelector('[data-log] article');await checkPrices('[data-log]');
 await click('[data-log] [data-client-reply]');await pg.waitForSelector('.partner-tool [data-retail]');await click('.partner-tool [data-dismiss]');
 await fill('.china-hub textarea','Здравствуйте');await click('.china-hub button[type=submit]');await pg.waitForFunction(()=>document.querySelector('.china-hub textarea').value==='');await click('[data-sales-open]');await pg.waitForSelector('[data-sales] article');await click('[data-dismiss]');await click('[data-from-chat]');await pg.waitForSelector('[data-china-preorder-form] [name=item_name]');
 assert.equal(await pg.inputValue('[data-china-supplier]'),'Test');
 await click('[data-china-request-panel] [data-china-request-close]');
 await pg.waitForSelector('.china-order-group summary');
 assert.equal(await pg.locator('.china-order-group').count(),1);
 await pg.waitForFunction(()=>document.querySelector('.china-order-group summary')?.textContent.includes('¥ 540.00 / ≈$81.00'));
 await click('.china-order-group summary');await click('[data-china-open-preorder="'+last.request.id+'"]');await pg.waitForSelector('[data-china-reply-text]');await checkPrices('.china-chat');
 await click('.china-chat [data-client-reply]');await pg.waitForSelector('.partner-tool [data-retail]');await click('.partner-tool [data-dismiss]');
 console.log('PASS admin room and request');
 await click('[data-china-preorder-panel] [data-china-preorder-close]');await click('[data-china-request-open]');
 await pg.selectOption('[data-china-supplier]','BYD');await fill('[data-china-preorder-form] [name=item_name]','фара');
 await click('[data-china-preorder-form] button[type=submit]');await pg.waitForSelector('.china-hub [name=item_name_cn]');
 assert.equal(await pg.inputValue('.china-hub [name=item_name_cn]'),'大灯');await click('[data-cancel]');console.log("PASS preview");
 const samples=[];
 for(const item of ['крыло','дверь','фара'])samples.push(await p.createSupplierRequest(env,'test',{supplier_name:'Test',item_name:item,item_name_cn:'配件',car:'BYD Yuan UP',car_year:'2025',vin:'SAMPLE12345'}));
 await pg.setViewportSize({width:360,height:770});
 await pg.goto("https://test.local/admin/partners/");
 await pg.waitForSelector('a.card');
 await show();
 const chooseTest=()=>pg.locator("a.card").filter({hasText:"Test"}).click();
 if(process.env.MOBILE_PREVIEW)await pg.screenshot({path:process.env.MOBILE_PREVIEW+'-home.png'});
 await click('[data-create-request]');
 await pg.waitForSelector('[data-new-part]');
 await click('.partner-tool [data-dismiss]');
 await chooseTest();await click(".order-group summary");await pg.waitForSelector(".part");await show();
 assert.equal(await pg.locator('.order').count(),1);
 assert((await pg.locator('.order-group summary').textContent()).includes('¥ 540.00 / ≈$81.00'));
 assert.equal(await pg.locator('.part').count(),5);
 await fill('input[type=search]','SAMPLE12345');
 assert.equal(await pg.locator('.part').count(),3);
 await fill('input[type=search]','');
 if(process.env.MOBILE_PREVIEW)await pg.screenshot({path:process.env.MOBILE_PREVIEW+'-list.png'});
 await fill('input[type=search]',last.request.public_number);
 assert.equal(await pg.locator('.part').count(),1);
 await click('.part');await pg.waitForSelector('#chat');await show();
 await checkPrices('#log');
 await click('#log [data-client-reply]');
 await pg.waitForSelector('[data-retail]');
 assert.equal(await pg.locator('[data-retail]').count(),2);
 assert(await pg.locator('[data-copy]').isDisabled());
 assert.equal(lookups,0);
 await pg.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>window.clip=value},configurable:true}));
 await pg.locator('[data-retail]').nth(1).fill('7200');
 assert(await pg.locator('[data-copy]').isDisabled());
 if(process.env.REPLY_PREVIEW)await pg.screenshot({path:process.env.REPLY_PREVIEW+'-reply.png'});
 await click('[data-market] summary');
 assert.equal(lookups,0);
 await click('[data-lookup]');
 await pg.waitForSelector('[data-use]');
 assert.equal(lookups,2);
 if(process.env.REPLY_PREVIEW)await pg.screenshot({path:process.env.REPLY_PREVIEW+'-market.png'});
 await click('[data-use]');
 assert.equal(await pg.inputValue('[data-retail]'),'11000');
 await fill('[data-intro]','Можем предложить фары для BYD:');
 assert(await pg.locator('[data-copy]').isDisabled());
 assert((await pg.locator('[data-ai]').textContent()).includes('аналог'));
 await pg.locator('[data-review-check] input').check();
 await click('[data-copy]');
 const copied=await pg.evaluate(()=>window.clip);
 assert(copied.includes('для BYD')&&copied.includes('трещина на креплении')&&copied.replace(/\s/g,'').includes('11000грн'));
 assert(!/120|доллар|юан|¥|закуп|Магазин/.test(copied));
 assert(await pg.locator('.partner-tool').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 await click('.partner-tool [data-dismiss]');
 console.log('PASS AI variants, price gate, market only by click, edited retail clipboard');
 await pg.goBack();await pg.waitForSelector('.part');
 await pg.goForward();await pg.waitForSelector('#chat');
 await fill('#chat textarea','Проверка');
 await pg.reload();await pg.waitForSelector('#chat');
 assert.equal(await pg.inputValue('#chat textarea'),'Проверка');
 await fill('#chat textarea','');
 const choosePhoto=async source=>{
   const [picker]=await Promise.all([pg.waitForEvent('filechooser'),click('[data-pick='+source+']')]);
   assert.equal(await picker.element().getAttribute('capture'),source==='camera'?'environment':null);
   await picker.setFiles({name:'private-source.jpg',mimeType:'image/jpeg',buffer:Buffer.from(photo.prepared.attachment_data_url.split(',')[1],'base64')});
   await pg.waitForFunction(()=>document.querySelector('.preview img')?.naturalWidth>0||document.querySelector('#chat .error')?.textContent);
   assert.equal(await pg.locator('#chat .error').textContent(),'');
   await show();
 };
 const sendPhoto=async()=>{
   await click('#chat [type=submit]');
   await pg.waitForFunction(()=>document.querySelector('#chat textarea')?.value===''&&!document.querySelector('.preview img')&&document.querySelector('.mine img')?.naturalWidth>0);
 };
 await choosePhoto('camera');
 await click('[data-remove]');
 assert.equal(await pg.locator('.preview img').count(),0);
 await choosePhoto('gallery');
 await fill('textarea','Черновик');
 await click('.back');await pg.waitForSelector('.part');
 assert.equal(await pg.inputValue('[type=search]'),last.request.public_number);
 await click('.card');await pg.waitForSelector('#chat');
 assert.equal(await pg.inputValue('textarea'),'');
 assert.equal(await pg.locator('.preview img').count(),0);
 await checkPrices('#log');
 await click('#log [data-client-reply]');await pg.waitForSelector('[data-retail]');await click('.partner-tool [data-dismiss]');
 db.exec('SAVEPOINT quick');
 assert(await pg.locator('.composer [data-create-request]').isVisible());
 await click('[data-create-request]');
 assert.equal(await pg.inputValue('[name=supplier_name]'),'Test');
 await fill('[name=item_name]','фара');await fill('[name=car]','BYD Yuan UP');
 if(process.env.REPLY_PREVIEW)await pg.screenshot({path:process.env.REPLY_PREVIEW+'-create.png'});
 await click('[data-new-part] [type=submit]');
 await pg.waitForSelector('[name=item_name_cn]');
 assert.equal(ordersSent,0);assert.equal(await pg.inputValue('[name=item_name_cn]'),'大灯');
 await click('[data-new-part] [type=submit]');
 await pg.waitForSelector('.partner-tool',{state:'detached'});
 await pg.waitForSelector('main .panel h2');
 assert.equal(ordersSent,1);
 await click('[data-create-request]');
 await fill('[name=item_name]','фара');
 await click('[data-new-part] [type=submit]');await pg.waitForSelector('[name=item_name_cn]');
 await click('[data-new-part] [type=submit]');await pg.waitForSelector('.partner-tool',{state:'detached'});
 await pg.waitForSelector('main .panel h2');
 assert.equal(ordersSent,1);
 assert.equal(db.prepare("SELECT count(distinct order_id) n FROM supplier_requests WHERE supplier_id=? AND order_id!='test'").get(s.id).n,1);
 assert.equal(db.prepare('SELECT count(*) n FROM supplier_requests WHERE supplier_id=?').get(s.id).n,7);
 await pg.waitForTimeout(150);
 await pg.goBack();await pg.waitForSelector('main .panel h2');
 db.exec('ROLLBACK TO quick; RELEASE quick');
 await pg.goBack();await pg.waitForSelector('#chat');
 console.log('PASS mobile request from chat with preview and order creation');
 assert.equal(db.prepare("SELECT cn FROM supplier_room WHERE sender='supplier' ORDER BY id LIMIT 1").get().cn,cn);
 console.log('PASS chat currencies on supplier, admin and mobile, both general and part');
 await choosePhoto('camera');
 await pg.route('**/api/admin/supplier-hub',route=>route.abort(),{times:1});
 await click('#chat [type=submit]');
 await pg.waitForSelector('#chat .error:not(:empty)');
 assert.equal(await pg.locator('.preview img').count(),1);
 await sendPhoto();
 const sentPhoto=(await h.room(env,s,'supplier')).messages.at(-1);
 assert.equal(sentPhoto.attachment.name,'EVLine.jpg');
 assert.equal(sentPhoto.cn,'');
 await click('.back');await click('.part');await pg.waitForSelector('#chat');
 assert.equal(await pg.inputValue('textarea'),'Черновик');
 await pg.waitForSelector('.preview img');
 await fill('textarea','Здравствуйте');
 if(process.env.MOBILE_PREVIEW)await pg.screenshot({path:process.env.MOBILE_PREVIEW+'-photo.png'});
 await sendPhoto();
 const sentEvent=p.publicSupplierBundle(await p.loadSupplierRequestByToken(env,last.request.access_token)).tracking_events.find(e=>e.status==='sent'&&e.attachments.length);
 assert.equal(sentEvent.comment_cn,'你好');
 assert.equal(sentEvent.attachments[0].mime,'image/jpeg');
 await pg.locator('.mine').filter({hasText:'Здравствуйте'}).first().waitFor();
 await click('.back');await click('[data-tab=done]');await pg.waitForSelector('.empty');
 await pg.getByText('История оплат',{exact:false}).click();await pg.waitForSelector('article.panel');await show();
 await click('.back');await click('.back');await pg.waitForSelector('a.card');
 await pg.locator('a.card').filter({hasText:'BYD'}).click();await pg.waitForSelector('.tabs');
 assert.equal(await pg.locator('.part').count(),0);
 await click('#logout');await pg.waitForSelector('#auth');
 await fill('[name=key]','synthetic-admin');await click('#auth button');await pg.waitForSelector('.tabs');

 await show();console.log('PASS mobile manager login, switch, chats, history, drafts');
 const received=async()=>{
   await pg.waitForFunction(()=>[...document.querySelectorAll('.supplier-chat__attachment img')].some(im=>im.naturalWidth>0));
   await show();
 };
 await pg.goto('https://test.local/supplier/request/'+last.request.access_token);
 await received();
 await pg.goto('https://test.local/supplier/dashboard/'+d);
 await click('[data-tab=chats]');await click('[data-general]');await received();
 console.log('PASS camera and gallery, isolated drafts, retry, captions and both Chinese chat views');
 db.exec("SAVEPOINT grid");
 await pg.goto("https://test.local/supplier/dashboard/"+d+"?lang=zh");
 await openSheet();
 assert.equal(await pg.locator('.order-sheet').count(),1);
 await pg.selectOption('[data-common=type]','original');await pg.selectOption('[data-common=stock]','in_stock');
 await pg.locator('[data-unit]').first().fill('99');
 await click('[data-view=table]');
 assert.equal(await pg.locator('.quote-table tbody tr').count(),5);
 assert.equal(await pg.locator('.quote-table [data-unit]').count(),3);
 const firstPrice=pg.locator('.quote-table [data-unit]').first();
 assert.equal(await firstPrice.inputValue(),'99');
 await firstPrice.press('Enter');
 assert(await pg.locator('[data-unit]').nth(1).evaluate(el=>el===document.activeElement));
 await pg.keyboard.press('ArrowUp');
 assert(await firstPrice.evaluate(el=>el===document.activeElement));
 await pg.locator('[data-type]').nth(1).selectOption('oem');
 await pg.locator('[data-stock]').nth(1).selectOption('order_needed');
 await pg.locator('[data-unit]').first().evaluate(el=>{
   const e=new Event('paste',{bubbles:true,cancelable:true});
   Object.defineProperty(e,'clipboardData',{value:{getData:()=>'100\n20,50'}});el.dispatchEvent(e);
 });
 await fill('[data-freight]','10');
 await show();
 assert.equal(await pg.locator('[data-subtotal]').first().textContent(),'¥ 100.00 / ≈$15.00');
 if(process.env.GRID_PREVIEW)await pg.screenshot({path:process.env.GRID_PREVIEW+'-mobile.png',fullPage:true});
 await pg.setViewportSize({width:1280,height:1240});await show();
 assert((await pg.locator('.quote-table tbody tr').last().textContent()).includes('总价'));
 if(process.env.GRID_PREVIEW){
   await pg.evaluate(()=>window.scrollTo(0,0));
   await pg.locator('.order-sheet').screenshot({path:process.env.GRID_PREVIEW+'-example.png'});
 }
 if(process.env.GRID_PREVIEW)await pg.screenshot({path:process.env.GRID_PREVIEW+'-desktop.png',fullPage:true});
 await pg.setViewportSize({width:360,height:770});
 await click('[data-view=cards]');
 assert.equal(await pg.locator('.quote-table').count(),0);
 assert.equal(await pg.locator('[data-type]').nth(1).inputValue(),'oem');
 assert.equal(await pg.locator('[data-stock]').nth(1).inputValue(),'order_needed');
 assert.equal(await pg.locator('[data-freight]').inputValue(),'10');
 await click('[data-view=table]');
 assert.equal(await pg.locator('[data-unit]').count(),3);
 console.log('PASS editable table, keyboard navigation, card switch and overrides');
 assert.equal(await pg.locator('[data-unit]').nth(1).inputValue(),'20.50');
 const total=await pg.locator('[data-grid] output').textContent();
 assert(total.includes('¥ 130.50 / ≈$19.58'),total);
 assert.equal(await pg.locator('[data-equivalent]').first().textContent(),'/ ≈$15.00');
 await show();
 if(process.env.MOBILE_PREVIEW)await pg.screenshot({path:process.env.MOBILE_PREVIEW+'-sheet.png',fullPage:true});
 await click('.grid-excel summary');
 const [download]=await Promise.all([pg.waitForEvent('download',{timeout:5000}),click('[data-export-grid]')]);
 const bytes=fs.readFileSync(await download.path());
 assert.equal(bytes.subarray(0,2).toString(),'PK');
 await download.delete();
 for(const input of await pg.locator('[data-unit]').all())await input.fill('');
 await pg.locator('[data-import-grid]').setInputFiles({name:'prices.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:bytes});
 await pg.waitForFunction(()=>document.querySelector('[data-unit]')?.value==='100',null,{timeout:4000});
 assert.equal(await pg.locator('[data-unit]').nth(1).inputValue(),'20.5');
 assert(await pg.evaluate(async()=>{
   const excel=await import('/supplier/order-excel.js?v=1');
   const item={id:'SR-1',name:'车门 & <左>',qty:1,unit:'10'};
   try{excel.readPrices(excel.workbook([item]),[{...item,id:'SR-2'}]);return false}catch{return true}
 }));
 console.log('PASS Excel export, reimport and wrong order rejection');
 await click('[data-grid] button[type=submit]');
 await pg.waitForFunction(()=>document.querySelectorAll('[data-unit]').length===1);
 const prices=db.prepare("SELECT price_cny,quote_type,availability FROM supplier_quotes WHERE supplier_request_id NOT IN (?,?)").all(b.request.id,last.request.id);
 assert(prices.some(q=>q.quote_type==="oem"&&q.availability==="order_needed"&&q.price_cny===20.5));
 assert(total.includes(prices.reduce((v,x)=>v+x.price_cny,0).toFixed(2)));
 db.exec("ROLLBACK TO grid; RELEASE grid");
 db.exec('SAVEPOINT manyRows');
 for(let i=0;i<77;i++)await p.createSupplierRequest(env,'test',{supplier_name:'Test',item_name:'фара',item_name_cn:'大灯',car:'BYD Yuan UP',car_year:'2025',vin:'SAMPLE12345'});
 await pg.goto("https://test.local/supplier/dashboard/"+d+"?lang=zh");
 await openSheet();await click('[data-view=table]');
 assert.equal(await pg.locator('.quote-table tbody tr').count(),82);
 await pg.locator('[data-unit]').first().evaluate(input=>{
   const paste=new Event('paste',{bubbles:true,cancelable:true});
   Object.defineProperty(paste,'clipboardData',{value:{getData:()=>Array(80).fill('12').join('\n')}});
   input.dispatchEvent(paste);
 });
 assert.equal(await pg.locator('[data-unit]').last().inputValue(),'12');
 await pg.locator('[data-unit]').last().press('Enter');
 assert(await pg.locator('[data-freight]').evaluate(el=>document.activeElement===el));
 await pg.setViewportSize({width:320,height:690});await show();
 await click('[data-view=cards]');await show();
 assert.equal(await pg.locator('[data-unit]').last().inputValue(),'12');
 db.exec('ROLLBACK TO manyRows; RELEASE manyRows');
 console.log('PASS 82 rows, 80 pasted prices and returning to cards');
 for(const sample of samples)await p.deleteSupplierRequest(env,sample.request.id);
 console.log('PASS mobile order sheet and combined submission');
 await pg.goto('https://test.local/admin/supplier-invoice/');
 await pg.locator('[data-inv-editor] [name=amount]').evaluate(el=>{
   el.value='100';el.dispatchEvent(new Event('input',{bubbles:true}));
 });
 await pg.waitForFunction(()=>document.querySelector('[data-inv-pair]')?.textContent==='¥ 100.00 / ≈$15.00');
 assert.equal(await pg.inputValue('[data-inv-editor] [name=amount]'),'100');
 console.log('PASS invoice estimate without changing amount');
 assert.deepEqual(errors,[]);
}finally{await browser.close()}

}

db.exec("UPDATE orders SET item_name='фара Иван',car='BYD Song private' WHERE id='legacy'");
assert.equal((await dash("history",0,"Иван")).requests.length,0);
assert.equal((await dash("history",0,"private")).requests.length,0);
assert(!JSON.stringify(await dash("history")).includes("Иван"));

const payloadBytes=Buffer.alloc(5*1024*1024,65);
const pdf={attachment_name:"test.pdf",attachment_data_url:"data:application/pdf;base64,"+payloadBytes.toString("base64")};
await h.sendRoom(env,s,"manager",pdf);
const chat=await h.room(env,s,"supplier");
assert(JSON.stringify(chat).length<5000);
const mediaUrl=chat.messages.at(-1).attachment.url;
const mediaGet=(token,url)=>({env,params:{token},request:new Request("https://test.local"+url)});
const download=await dashApi(mediaGet(d,mediaUrl));
assert.equal(download.headers.get("Content-Type"),"application/pdf");
assert(Buffer.from(await download.arrayBuffer()).equals(payloadBytes));
const otherToken=db.prepare("SELECT dashboard_access_token FROM suppliers WHERE id<>? AND dashboard_access_token IS NOT NULL LIMIT 1").get(s.id);
assert.equal((await dashApi(mediaGet(otherToken.dashboard_access_token,mediaUrl))).status,404);
const extra=await p.createSupplierRequest(env,'test',{supplier_name:'Test',item_name:'фара',manager_comment:"Первая",manager_comment_cn:"第一"});
const extraId=extra.request.id;
assert.equal(extra.tracking_events[0].comment_translated,"Первая");
db.prepare("DELETE FROM supplier_tracking_events WHERE supplier_request_id=?").run(extraId);
await p.replySupplierRequestClarification(env,extraId,{manager_comment:"Вторая",comment_cn:"第二",...pdf});
const detail=p.publicSupplierBundle(await p.loadSupplierRequestByToken(env,extra.request.access_token));
assert.equal(detail.tracking_events.filter(v=>v.comment_translated==="Первая").length,1);
assert(JSON.stringify(detail).length<10000);
const fileUrl=detail.tracking_events.flatMap(v=>v.attachments)[0].url;
assert.equal((await api.onRequestGet(mediaGet(t,fileUrl))).status,404);
assert(Buffer.from(await (await api.onRequestGet(mediaGet(extra.request.access_token,fileUrl))).arrayBuffer()).equals(payloadBytes));
await p.deleteSupplierRequest(env,extraId);
assert.equal(db.prepare("SELECT COUNT(DISTINCT file_id) n FROM supplier_media_parts").get().n,1);
assert.equal((await api.onRequestGet(mediaGet(extra.request.access_token,fileUrl))).status,404);
console.log("PASS: 5 MiB attachments, isolated media, initial note, legacy privacy");

const callAdmin=async payload=>admin.onRequestPost({env,request:new Request('https://test.local/api/admin/supplier-hub',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})});
const refused=await p.updateSupplierRequestByToken(env,t,{status:'no_stock'});
assert.equal(refused.payment.status,"paid");
assert.equal((await callAdmin({id:s.id,thread:b.request.id,action:"refund",note:"Confirmed"})).status,200);
assert.equal((await dash("work")).requests.length,1);
for(let i=0;i<81;i++)await p.createSupplierRequest(env,'test',{item_name:'фара',supplier_name:'Test'});
n=0;const large=await dash('work');assert.equal(large.requests.length,82);assert(!large.more);assert(n<=3);
assert.equal((await dash('work',0,large.requests[11].public_number)).requests.length,82);
assert.equal((await p.listChinaPreorders(env,{grouped:true,limit:1})).length,83);
const rows=large.requests.filter(r=>r.status==='sent').map(r=>({number:r.public_number,type:'original',stock:'in_stock',quantity:r.quantity,unit:'12.30'}));
const bulk=(items,who=s,key=d)=>p.quoteOrder(env,who,{items,freight:'10.00'},key);
await assert.rejects(bulk(rows,{id:'supplier_byd'}),e=>e.status===409);
await assert.rejects(bulk([...rows,{...rows[0],number:'missing'}]),e=>e.status===409);
await assert.rejects(bulk([rows[0],rows[0]]),e=>e.status===422);
const offerResult=await bulk(rows);
assert.equal(offerResult.count,rows.length);
assert.equal(offerResult.total,(rows.reduce((n,r)=>n+r.quantity*1230,1000))/100);
await assert.rejects(bulk(rows),e=>e.status===409);
assert.equal(db.prepare("SELECT COUNT(*) n FROM supplier_quote_amounts WHERE freight_cny=10 AND unit_cny=12.30").get().n,1);
console.log('PASS unsplit 82 items, order search, quantity and one freight, invalid rows, supplier isolation and repeat');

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

const {supplierTranslationLooksMissing: invalid}=await import('../functions/_lib/supplier-translation.js');
assert(invalid("左前大灯","Правая передняя фара",{to:"ru"}));
assert(invalid("праве дзеркало","左后视镜"));
assert(!invalid("右侧后视镜","Зеркало справа",{to:"ru"}));
assert(!invalid("大概2天左右","Примерно 2 дня",{to:"ru"}));
assert(!invalid("请确认需要左侧还是右侧。","Подтвердите выбор левого или правого варианта.",{to:"ru"}));
assert(!invalid("Отправьте фотографии","请发照片"));

for(const [zh,ru] of [["3-5天","3–5 дней"],["12V","12 В"],["5kg","5 кг"],["两个","2 шт."]]){
  assert(!invalid(zh,ru,{to:"ru"}),zh);
  assert(!invalid(ru,zh),ru);
}
assert(invalid("AB-123-45","AB12345"));
assert(invalid("5kg","6 кг",{to:"ru"}));
