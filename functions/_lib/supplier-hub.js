import {prepareMedia} from "./supplier-media.js";
import {text} from "./http.js";
import {sendTelegramMessageDetailed} from "./crm.js";
import {dictionaryRuToZh,translateSupplierText, supplierTranslationLooksMissing} from "./supplier-translation.js";
import {assertSupplierTextSafe, normalizeSupplierAttachment, supplierSpecificChatId} from "./supplier-portal.js";

const initialized = new WeakSet();
export async function ensureHub(env) {
  if (initialized.has(env.DB)) return;
  const ready = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='supplier_followup'").first();
  if (!ready) {
    for (const sql of schema) await env.DB.prepare(sql).run();
  }
  initialized.add(env.DB);
}
function check(ok,message="Invalid request",status=400) {
  if(!ok) throw Object.assign(new Error(message),{status});
}
export async function dashboardSupplier(env,token) {
  const supplier = await env.DB.prepare("SELECT id,display_name FROM suppliers WHERE dashboard_access_token=?").bind(token).first();
  check(supplier,"Supplier dashboard not found",404);
  await ensureHub(env);
  return supplier;
}
export async function markRead(env,sid,thread,reader,seen) {
  await ensureHub(env);
  check(seen && Number.isFinite(Date.parse(seen)) && Date.parse(seen)<=Date.now()+5000);
  await env.DB.prepare(`INSERT INTO supplier_reads VALUES (?,?,?,?)
    ON CONFLICT(supplier_id,thread,reader) DO UPDATE SET seen=MAX(seen,excluded.seen)`)
    .bind(sid,thread,reader,new Date(seen).toISOString()).run();
}
export async function dashboard(env,supplier,params) {
  const tab=params.get("tab"), history=tab==="history", chats=tab==="chats";
  const offset=Math.max(0,parseInt(params.get("offset"))||0);
  const q=text(params.get("q")).slice(0,80);
  if(history)return historyPage(env,supplier,q,offset);
  const where= chats ? "r.status!='draft'" :
    "r.status NOT IN ('draft','closed','canceled','china_warehouse') AND COALESCE(f.resolution,'')=''";
  const sql=`WITH eligible AS (SELECT r.order_id AS internal_group, CASE
    WHEN r.status IN ('sent','viewed') AND p.id IS NULL THEN 1
    WHEN p.status='paid' AND r.status IN ('accepted','purchased','problem') THEN 2
    ELSE 4 END AS priority,
    MIN(r.public_number) OVER(PARTITION BY r.order_id) AS parcel_group,
    qt.price_cny AS line_total,
    r.public_number,r.car,r.car_year,r.item_name_cn,r.item_name_ru,r.quantity,r.access_token,
    r.status,r.updated_at,r.created_at,r.item_name,r.vin,f.received_at,
    p.status AS payment_status,p.paid_at,p.requested_amount,p.requested_currency,p.paid_amount,p.paid_currency,
    a.unit_cny,a.freight_cny, qt.part_number,
    (SELECT MAX(created_at) FROM supplier_tracking_events e WHERE e.supplier_request_id=r.id AND e.status='sent') AS last_reply,
    COALESCE(rd.seen,'') AS seen
    FROM supplier_requests r LEFT JOIN supplier_payments p ON p.id=COALESCE(NULLIF(r.payment_id,''),
    (SELECT id FROM supplier_payments WHERE supplier_request_id=r.id ORDER BY created_at DESC LIMIT 1)) AND p.supplier_request_id=r.id
    LEFT JOIN supplier_quotes qt ON qt.id=COALESCE(NULLIF(p.supplier_quote_id,''),NULLIF(r.selected_quote_id,''),
      (SELECT id FROM supplier_quotes WHERE supplier_request_id=r.id AND status!='rejected' ORDER BY created_at DESC,rowid DESC LIMIT 1))
    LEFT JOIN supplier_quote_amounts a ON a.quote_id=qt.id
    LEFT JOIN supplier_followup f ON f.request_id=r.id
    LEFT JOIN supplier_reads rd ON rd.thread=r.id AND rd.supplier_id=r.supplier_id AND rd.reader='supplier'
    WHERE r.supplier_id=? AND r.public_number NOT LIKE 'SR-QA-%' AND ${where}),
    matched AS (SELECT internal_group,MIN(CASE WHEN priority<4 THEN priority WHEN last_reply>seen THEN 3 ELSE 4 END) AS queue,
      MAX(updated_at) AS recent,MAX(last_reply>seen) AS fresh
      FROM eligible GROUP BY internal_group HAVING ?='' OR MAX(instr(lower(
      COALESCE(item_name_cn,'')||' '||COALESCE(item_name,'')||' '||COALESCE(car,'')||' '||
      COALESCE(vin,'')||' '||COALESCE(part_number,'')||' '||public_number),lower(?)))>0),
    ranked AS (SELECT *,row_number() OVER(ORDER BY ${chats?'fresh DESC':'queue'}, recent DESC,internal_group) AS pos FROM matched)
    SELECT e.*,g.pos FROM ranked g JOIN eligible e USING(internal_group)
    WHERE pos>? AND pos<=? ORDER BY pos,e.priority,e.created_at,e.public_number`;
  const {results}=await env.DB.prepare(sql).bind(supplier.id,q,q,offset,offset+31).all();
  const requests=results.filter(row=>row.pos<=offset+30).map(({internal_group,pos,...row})=>row);
  const unread=await env.DB.prepare(`SELECT
    (SELECT COUNT(*) FROM supplier_room m WHERE supplier_id=? AND sender='manager' AND created_at>
    COALESCE((SELECT seen FROM supplier_reads WHERE supplier_id=m.supplier_id AND thread='' AND reader='supplier'),'')) AS general,
    (SELECT COUNT(DISTINCT e.supplier_request_id) FROM supplier_tracking_events e WHERE supplier_id=? AND status='sent' AND created_at>
    COALESCE((SELECT seen FROM supplier_reads WHERE supplier_id=e.supplier_id AND thread=e.supplier_request_id AND reader='supplier'),'')) AS parts`)
    .bind(supplier.id,supplier.id).first();
  return {supplier:{display_name:supplier.display_name},requests,more:results.some(r=>r.pos>offset+30),unread};
}
export async function room(env,supplier,reader,before) {
  await ensureHub(env);
  const rows=await env.DB.prepare(`SELECT id,sender,ru,cn,json_remove(attachment,'$.url') AS attachment,created_at FROM supplier_room
    WHERE supplier_id=? AND id<? ORDER BY id DESC LIMIT 21`).bind(supplier.id,Number(before)||Number.MAX_SAFE_INTEGER).all();
  const other=await env.DB.prepare("SELECT seen FROM supplier_reads WHERE supplier_id=? AND thread='' AND reader=?")
    .bind(supplier.id,reader==="manager"?"supplier":"manager").first();
  return {messages:rows.results.slice(0,20).reverse().map(m=>({...m,attachment:m.attachment?{...JSON.parse(m.attachment),url:"/api/supplier/dashboard/"+encodeURIComponent(supplier.dashboard_access_token)+"?media="+m.id}:null})),more:rows.results.length>20,seen:other?.seen||""};
}
export async function sendRoom(env,supplier,sender,payload,telegram=null) {
  await ensureHub(env);
  const input=text(payload.message).slice(0,2000);
  const attachment=normalizeSupplierAttachment(payload);
  check(input||attachment,"Message text or attachment is required");
  assertSupplierTextSafe(input);
  const recent=await env.DB.prepare("SELECT COUNT(*) AS n FROM supplier_room WHERE supplier_id=? AND sender=? AND created_at>?")
    .bind(supplier.id,sender,new Date(Date.now()-60000).toISOString()).first();
  check(recent.n<30,"Please try again later",429);
  const incoming=sender==="supplier";
  const direction=incoming?{from:"zh-CN",to:"ru"}:{from:"ru",to:"zh-CN"};
  const translated=await translateSupplierText(env,input,direction);
  const missing=supplierTranslationLooksMissing(input,translated,direction);
  check(incoming||!missing,"Перевод недоступен. Повторите отправку или напишите по-китайски.",503);
  const ru=incoming?translated:input,cn=incoming?input:translated;
  const file=await prepareMedia(env,attachment?.url);
  const [result]=await env.DB.batch([env.DB.prepare(`INSERT INTO supplier_room(supplier_id,sender,ru,cn,attachment,created_at,telegram_chat,telegram_message)
    VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(telegram_chat,telegram_message) DO NOTHING`)
    .bind(supplier.id,sender,ru,cn,attachment?JSON.stringify({...attachment,url:file.url}):null,new Date().toISOString(),telegram?.chat||null,telegram?.id||null),...file.writes]);
  const chat=supplierSpecificChatId(env,{supplier_id:supplier.id,supplier_name:supplier.display_name});
  if(incoming && chat){
    try {
      const sent=await sendTelegramMessageDetailed(env,chat,[
        "Общий чат · "+supplier.display_name,missing?"⚠ Перевод недоступен":ru,cn!==ru||missing?cn:"",attachment?"Вложение в CRM":""
      ].filter(Boolean).join("\n"));
      await env.DB.prepare("UPDATE supplier_room SET telegram_chat=?,telegram_message=? WHERE id=? AND supplier_id=?")
        .bind(String(sent.chat_id),String(sent.message_id),result.meta.last_row_id,supplier.id).run();
    } catch {console.warn("Supplier room notification unavailable");}
  }
}
export async function replyRoom(env,chat,id,parent,messageId,message){
  if(!id)return false;
  await ensureHub(env);
  const supplier=await env.DB.prepare(`SELECT s.id,s.display_name FROM supplier_room m JOIN suppliers s ON s.id=m.supplier_id
    WHERE telegram_chat=? AND telegram_message IN (?,?) ORDER BY m.id DESC LIMIT 1`).bind(chat,id,parent||"").first();
  if(!supplier)return false;
  await sendRoom(env,supplier,"manager",{message},{chat,id:messageId});
  return true;
}
export async function preview(env,payload) {
  const item=text(payload.item_name),description=text(payload.request_text),note=text(payload.manager_comment);
  assertSupplierTextSafe(item,description,note,payload.car);
  const [item_name_cn,request_text_cn,manager_comment_cn]=await Promise.all([item,description,note].map(s=>translateSupplierText(env,s)));
  return {item_name_cn,request_text_cn,manager_comment_cn};
}

const schema=[
  "CREATE TABLE IF NOT EXISTS supplier_room (\n id INTEGER PRIMARY KEY, supplier_id TEXT NOT NULL, sender TEXT NOT NULL,\n ru TEXT NOT NULL, cn TEXT NOT NULL, attachment TEXT, created_at TEXT NOT NULL,\n telegram_chat TEXT, telegram_message TEXT, UNIQUE(telegram_chat,telegram_message)\n)",
  "CREATE INDEX IF NOT EXISTS supplier_room_supplier ON supplier_room(supplier_id,id)",
  "CREATE TABLE IF NOT EXISTS supplier_reads (\n supplier_id TEXT NOT NULL, thread TEXT NOT NULL, reader TEXT NOT NULL, seen TEXT NOT NULL,\n PRIMARY KEY(supplier_id,thread,reader)\n)",
  "CREATE TABLE IF NOT EXISTS supplier_quote_amounts (\n quote_id TEXT PRIMARY KEY REFERENCES supplier_quotes(id) ON DELETE CASCADE,\n unit_cny REAL NOT NULL, freight_cny REAL NOT NULL\n)",
  "CREATE TABLE IF NOT EXISTS supplier_followup (\n request_id TEXT PRIMARY KEY REFERENCES supplier_requests(id) ON DELETE CASCADE,\n received_at TEXT, resolution TEXT, resolved_by TEXT, resolved_at TEXT\n)",
  "CREATE INDEX IF NOT EXISTS supplier_event_thread_date ON supplier_tracking_events(supplier_request_id,created_at)"
];
// Past purchases are read directly from the ledger. Do not fabricate requests,
// reconstruct unit prices from total payments or expose order text/retail prices.
export const ledgerJoin=`FROM supplier_payments p
  JOIN orders o ON o.id=p.order_id
  LEFT JOIN supplier_requests r ON r.id=p.supplier_request_id AND r.order_id=p.order_id
  LEFT JOIN suppliers s ON s.id=r.supplier_id OR (
    COALESCE(p.supplier_request_id,'')='' AND COALESCE(p.supplier_quote_id,'')=''
    AND lower(trim(p.supplier_name))=lower(trim(s.display_name))
    AND (SELECT COUNT(*) FROM suppliers s2 WHERE lower(trim(s2.display_name))=lower(trim(p.supplier_name)))=1)
  LEFT JOIN supplier_quotes qt ON qt.id=p.supplier_quote_id AND qt.supplier_request_id=r.id
  LEFT JOIN supplier_quote_amounts a ON a.quote_id=qt.id
  LEFT JOIN supplier_followup f ON f.request_id=r.id
  WHERE p.status='paid' AND p.paid_amount>0
    AND (r.id IS NULL OR r.status NOT IN ('draft','canceled','no_stock'))
    AND COALESCE(r.public_number,'') NOT LIKE 'SR-QA-%'
    AND (trim(COALESCE(p.supplier_name,''))='' OR s.id IS NULL OR lower(trim(s.display_name))=lower(trim(p.supplier_name)))`;
// Legacy orders were written for internal use. Only publish catalog terms and
// recognized vehicle names. Apply search after projection, including on old pages.
function legacyLabel(value){
  const source=text(value);
  if(!/^[а-яёіїєґ ()«»,.-]{1,90}$/iu.test(source))return "";
  const cn=dictionaryRuToZh(source);
  return /^[\p{Script=Han}（）()«»,. -]+$/u.test(cn)?cn:"";
}
function legacyCar(value){
  const v=text(value).replace(/\s+/g," ");
  const match=v.match(/^(BYD|Zeekr|Toyota|Lexus|Geely|Honda|Volkswagen|VW|Audi|Tesla|Nissan|Xpeng|Avatr|Denza|Chery|Li Auto|Lixiang|Nio|Xiaomi|Hyundai|Kia|BMW|Mazda|Ford|Volvo)(?= |$)/i);
  if(!match)return "";
  return /^( (?:001|007|009|7X|X|Mix|FR|GT|DM-i|EV|Plus|Pro|Max|Yuan|Song|Qin|Han|Tang|Seal|Dolphin|Seagull|Atto|Ocean|Champion|Camry|Corolla|RAV4|bZ4X|Prius|Highlander|Model|Y|S|3|[A-Z]{1,2}[-.]?\d{1,2}|20[12]\d)){0,4}$/i.test(v.slice(match[0].length))?v:match[0];
}
export async function historyCounts(env){
  const {results}=await env.DB.prepare(`SELECT s.id,count(*) AS n ${ledgerJoin} GROUP BY s.id`).all();
  return Object.fromEntries(results.map(v=>[v.id||"unassigned",v.n]));
}
async function historyPage(env,supplier,q,offset){
  const sql=`SELECT COALESCE(r.public_number,p.payment_number) AS public_number,
    r.access_token,r.quantity,r.status,r.item_name_cn,r.vin,
    CASE WHEN r.id IS NULL THEN o.item_name ELSE COALESCE(r.item_name_ru,r.item_name) END AS item_name,
    CASE WHEN r.id IS NULL AND EXISTS(SELECT 1 FROM supplier_payments p2 WHERE p2.order_id=p.order_id AND p2.status='paid'
      AND lower(trim(p2.supplier_name))<>lower(trim(p.supplier_name))) THEN 1 ELSE 0 END AS mixed,
    CASE WHEN r.id IS NULL THEN o.car ELSE r.car END AS car,r.car_year,qt.part_number,a.unit_cny,a.freight_cny,
    p.paid_at,p.requested_amount,p.requested_currency,p.paid_amount,p.paid_currency,p.created_at AS recorded_at
    ${ledgerJoin} AND s.id=?
    ORDER BY COALESCE(NULLIF(p.paid_at,''),p.created_at) DESC,p.id LIMIT ? OFFSET ?`;
  const requests=[];
  const limit=q?200:31;
  let skip=q?offset:0;
  for(let cursor=q?0:offset;requests.length<31;cursor+=limit){
    const {results}=await env.DB.prepare(sql).bind(supplier.id,limit,cursor).all();
    for(const {mixed,vin,...r} of results){
      if(!r.access_token){
        r.item_name_cn=(!mixed&&legacyLabel(r.item_name))||"配件";
        r.item_name="";
        r.car=mixed?"":legacyCar(r.car);
      }
      const fields=[r.item_name_cn,r.item_name,r.car,r.part_number,vin,r.public_number];
      if(q&&!fields.join(" ").toLowerCase().includes(q.toLowerCase()))continue;
      if(skip){skip--;continue;}
      requests.push(r);
      if(requests.length===31)break;
    }
    if(results.length<limit)break;
  }
  return {requests:requests.slice(0,30),more:requests.length>30,supplier:{display_name:supplier.display_name}};
}
