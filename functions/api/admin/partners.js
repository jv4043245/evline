import {json} from "../../_lib/http.js";
import {ensureHub,room,ledgerJoin,historyCounts} from "../../_lib/supplier-hub.js";
import {listChinaPreorders} from "../../_lib/supplier-portal.js";

// This route inherits the same manager authentication as /api/admin/orders.
// Never infer fulfilment from payment alone.
const inbox=`WITH threads AS (
 SELECT r.id,r.supplier_id,r.public_number,r.status,r.updated_at,r.item_name,r.car,r.car_year,
 r.selected_quote_id,r.vin,r.quantity,r.order_id,o.order_number,f.received_at,f.resolution,p.status payment_status,p.paid_amount,
 COALESCE((SELECT e.status FROM supplier_tracking_events e WHERE e.supplier_request_id=r.id AND e.created_at>COALESCE(done.seen,'')
 ORDER BY e.created_at DESC,e.rowid DESC LIMIT 1) IN ('quoted','needs_info','problem','no_stock'),0) AS needs_reply,
 CASE WHEN r.status IN ('closed','china_warehouse') THEN 'done'
      WHEN r.status='canceled' OR (r.status='no_stock' AND (f.resolution IS NOT NULL OR COALESCE(p.paid_amount,0)=0)) THEN 'stopped'
      ELSE 'open' END AS bucket,
 EXISTS(SELECT 1 FROM supplier_tracking_events e WHERE e.supplier_request_id=r.id
   AND e.status IN ('quoted','needs_info','no_stock','china_tracking','china_warehouse','problem')
   AND e.created_at>COALESCE(rd.seen,'')) AS unread
 FROM supplier_requests r LEFT JOIN orders o ON o.id=r.order_id
 LEFT JOIN supplier_followup f ON f.request_id=r.id
 LEFT JOIN supplier_reads done ON done.supplier_id=r.supplier_id AND done.thread=r.id AND done.reader='handled'
 LEFT JOIN supplier_reads rd ON rd.supplier_id=r.supplier_id AND rd.thread=r.id AND rd.reader='manager'
 LEFT JOIN supplier_payments p ON p.id=COALESCE(NULLIF(r.payment_id,''),
  (SELECT id FROM supplier_payments WHERE supplier_request_id=r.id ORDER BY created_at DESC LIMIT 1))
  AND p.supplier_request_id=r.id
 WHERE r.public_number NOT LIKE 'SR-QA-%' AND r.status!='draft')`;

export async function onRequestGet({env,request}){
  await ensureHub(env);
  const params=new URL(request.url).searchParams;
  const id=params.get("id"), thread=params.get("thread");
  if(!id){
    const {results}=await env.DB.prepare(inbox+`
      SELECT s.id,s.display_name,
       COUNT(CASE WHEN t.bucket='open' THEN 1 END) AS active,
       COUNT(CASE WHEN t.bucket='done' THEN 1 END) AS done,
       COUNT(CASE WHEN t.needs_reply AND t.bucket='open' THEN 1 END) AS replies,
       COUNT(CASE WHEN t.status IN ('sent','viewed') AND NOT t.needs_reply THEN 1 END) AS waiting,
       COALESCE(SUM(t.unread),0) AS unread,
       EXISTS(SELECT 1 FROM supplier_room m WHERE m.supplier_id=s.id AND m.sender='supplier'
         AND m.created_at>COALESCE((SELECT seen FROM supplier_reads WHERE supplier_id=s.id AND reader='manager' AND thread=''),'')) AS general
      FROM suppliers s LEFT JOIN threads t ON t.supplier_id=s.id GROUP BY s.id
      ORDER BY general DESC, COALESCE(SUM(t.unread),0) DESC, active DESC,s.display_name COLLATE NOCASE`).all();
    const counts=await historyCounts(env);
    return json({suppliers:results.map(s=>({...s,payments:counts[s.id]||0}))});
  }
  const supplier=await env.DB.prepare("SELECT id,display_name,dashboard_access_token FROM suppliers WHERE id=?").bind(id).first();
  if(!supplier)return json({error:"Поставщик не найден"},{status:404});
  const name=supplier.display_name;
  if(thread==="general")return json({name,...await room(env,supplier,"manager",params.get("before"))});
  if(thread){
    const [b]=await listChinaPreorders(env,{status:"all",managerThread:thread,managerSupplier:id,limit:1});
    if(!b)return json({error:"Запрос не найден"},{status:404});
    const r=b.request;
    return json({name,request:{id:r.id,public_number:r.public_number,item_name:r.item_name,
      car:r.car,car_year:r.car_year,vin:r.vin,quantity:r.quantity,status:r.status,
      request_text:r.request_text_ru||r.request_text,manager_comment:r.manager_comment_ru||r.manager_comment,
      created_at:r.created_at,order_id:r.order_id,order_number:b.order.order_number,received_at:r.received_at,resolution:r.resolution,
      payment_status:b.payment?.status,paid_amount:b.payment?.paid_amount,paid_currency:b.payment?.paid_currency,
      supplier_seen:r.supplier_seen,manager_seen:r.manager_seen},
      images:b.request_images,events:b.tracking_events,quotes:b.quotes});
  }
  if(params.has("payments")){
    const {results}=await env.DB.prepare(`SELECT r.id,r.public_number,o.order_number,p.payment_number,COALESCE(r.vin,o.vin) vin,
      COALESCE(r.item_name,o.item_name) item_name, COALESCE(r.car,o.car) car,
      p.paid_amount,p.paid_currency,p.paid_at,p.created_at,a.unit_cny,qt.part_number
      ${ledgerJoin} AND s.id=? ORDER BY COALESCE(NULLIF(p.paid_at,''),p.created_at) DESC,p.id`).bind(id).all();
    return json({name,items:results});
  }
  const {results}=await env.DB.prepare(inbox+` SELECT t.*,
    (SELECT COALESCE(NULLIF(e.comment_translated,''),e.comment_cn) FROM supplier_tracking_events e
     WHERE e.supplier_request_id=t.id ORDER BY e.created_at DESC LIMIT 1) AS snippet,
    (SELECT q.price_cny FROM supplier_quotes q WHERE q.supplier_request_id=t.id
     ORDER BY (q.id=(SELECT selected_quote_id FROM supplier_requests WHERE id=q.supplier_request_id)) DESC,q.created_at DESC,q.rowid DESC LIMIT 1) AS price
    FROM threads t WHERE supplier_id=? ORDER BY needs_reply DESC,unread DESC,updated_at DESC,id`).bind(id).all();
  const last=await env.DB.prepare(`SELECT m.sender,m.ru,m.created_at,
    EXISTS(SELECT 1 FROM supplier_room x WHERE x.supplier_id=m.supplier_id AND x.sender='supplier' AND x.created_at>
      COALESCE((SELECT seen FROM supplier_reads WHERE supplier_id=m.supplier_id AND reader='manager' AND thread=''),'')) AS unread
    FROM supplier_room m WHERE supplier_id=? ORDER BY m.id DESC LIMIT 1`).bind(id).first();
  return json({name,items:results,last});
}
