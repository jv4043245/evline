import {withApproved} from './price-publication.js';
import {guard} from './catalog-market.js';
import {reconcile,ownershipSQL,messagesSQL,addMessages} from './catalog-evidence.js';
import {enrich,historicalCard} from './reviewed-parts.js';
import {catalogRates} from './catalog-rate.js';
const ddl=`CREATE TABLE IF NOT EXISTS catalog_edits (
  source_id TEXT PRIMARY KEY, data TEXT NOT NULL, changed_at TEXT NOT NULL
)`;
export const ensureCatalog=db=>db.prepare(ddl).run();
// Project existing rows on read. One row per source, no write to orders or lead statuses.
export const sourceSQL=`WITH lines AS (
 SELECT 'q:'||q.id AS id,q.order_id,q.supplier_request_id AS request_id,
 q.created_at AS quoted,max(q.updated_at,r.updated_at) AS activity,
 coalesce(nullif(r.car,''),o.car,'') AS car,coalesce(nullif(r.item_name_ru,''),r.item_name,'') AS title,
 coalesce(q.part_number,'') AS sku,q.quote_type AS variant,a.unit_cny AS cost,'CNY' AS currency,q.quantity AS qty,
 CASE WHEN r.status='quoted' AND q.status='new' AND q.availability IN ('in_stock','order_needed')
 AND q.quantity>0 AND q.quantity=r.quantity AND a.unit_cny>0 AND a.freight_cny>=0
 AND abs(a.unit_cny*q.quantity+a.freight_cny-q.price_cny)<0.005 THEN 1 ELSE 0 END AS eligible,
 (length(coalesce(q.comment_cn,''))>0 OR length(coalesce(q.comment_ru,''))>0) AS notes
 FROM supplier_quotes q JOIN supplier_requests r ON r.id=q.supplier_request_id AND r.order_id=q.order_id AND q.supplier_id=r.supplier_id
 JOIN orders o ON o.id=q.order_id LEFT JOIN supplier_quote_amounts a ON a.quote_id=q.id
 WHERE r.public_number NOT LIKE 'SR-QA-%' AND r.status!='draft'
 UNION ALL
 SELECT 'i:'||i.id,i.order_id,NULL,i.created_at,i.updated_at,o.car,i.title,i.sku,'',i.unit_cost_uah,'UAH',i.quantity,0,0
 FROM order_items i JOIN orders o ON o.id=i.order_id
 WHERE NOT EXISTS (SELECT 1 FROM supplier_quotes q WHERE q.order_id=i.order_id AND q.part_number=i.sku AND i.sku!='')
 UNION ALL
 SELECT 'o:'||o.id,o.id,NULL,o.created_at,o.updated_at,o.car,substr(o.item_name,1,12000),'','',NULL,'CNY',1,0,0
 FROM orders o WHERE (EXISTS(SELECT 1 FROM supplier_payments p WHERE p.order_id=o.id AND p.status='paid') OR (o.item_name LIKE '%¥%' AND o.item_name LIKE '%—%'))
 AND NOT EXISTS(SELECT 1 FROM order_items i WHERE i.order_id=o.id)
 AND NOT EXISTS(SELECT 1 FROM supplier_quotes q WHERE q.order_id=o.id)
)
SELECT l.*,o.order_number,o.status,
 (SELECT sr.supplier_id FROM supplier_requests sr WHERE sr.id=l.request_id) AS sid,
 substr(o.manager_notes,1,1800) AS noteCodes,
 EXISTS(SELECT 1 FROM supplier_payments WHERE order_id=o.id AND status='paid' AND paid_amount>0) AS bought,
 (lower(coalesce(o.loss_reason,'')) IN ('spam','duplicate','test','no_stock','invalid') OR coalesce(o.loss_reason,'') LIKE '%дубл%') AS invalid,
 max(o.updated_at,l.activity,coalesce(o.next_action_at,''),
 coalesce((SELECT max(created_at) FROM admin_audit_log WHERE order_id=o.id AND action LIKE 'order.%'),''),
 coalesce((SELECT max(updated_at) FROM telegram_intake_chats WHERE order_id=o.id),''),
 coalesce((SELECT max(updated_at) FROM supplier_telegram_messages WHERE order_id=o.id),''),
 coalesce((SELECT max(created_at) FROM order_status_events WHERE order_id=o.id),''),
 coalesce((SELECT max(updated_at) FROM supplier_requests WHERE order_id=o.id),''),
 coalesce((SELECT max(updated_at) FROM supplier_quotes WHERE order_id=o.id),'')) AS touched,
 (o.payment_status NOT IN ('unknown','unpaid') OR coalesce(o.paid_at,'')!='' OR coalesce(o.ordered_at,'')!='' OR coalesce(o.delivered_at,'')!='' OR coalesce(o.completed_at,'')!='' OR o.revenue_uah!=0 OR o.purchase_cost_uah!=0
 OR coalesce(o.tracking_number,'')!='' OR coalesce(o.tracking_url,'')!=''
 OR EXISTS(SELECT 1 FROM bank_incoming WHERE order_id=o.id)
 OR EXISTS(SELECT 1 FROM accounting_entries WHERE order_id=o.id AND amount_minor>0)
 OR EXISTS(SELECT 1 FROM supplier_payments WHERE order_id=o.id AND (status!='canceled' OR paid_amount>0))
 OR EXISTS(SELECT 1 FROM supplier_tracking_events WHERE order_id=o.id AND tracking_number!='')
 OR EXISTS(SELECT 1 FROM supplier_quotes WHERE order_id=o.id AND status IN ('accepted','selected'))
 OR EXISTS(SELECT 1 FROM order_documents WHERE order_id=o.id AND status='ready')) AS blocked,
 (SELECT max(unit_price_uah) FROM order_items WHERE order_id=o.id AND sku=l.sku AND l.sku!='' AND unit_price_uah>0
 HAVING count(*)=1) AS itemPrice
 FROM lines l JOIN orders o ON o.id=l.order_id WHERE o.type='parts' AND o.order_number NOT LIKE '%QA%'
 ORDER BY l.quoted DESC,l.id`;
const day=86400000;
const safeCar=/^(BYD|Denza|Zeekr|Geely|Lynk & Co|Xiaomi|Xpeng|NIO|Jetour|Chery|Volkswagen|Toyota|Audi|BMW|Li Auto|Avatr|Tesla|Leapmotor|Hongqi|Voyah|Honda|Mazda|Ford|Smart|Kia|Hyundai)( (?:[a-z0-9.-]{1,10})){1,5}$/i;
const safePart=/^(?=.{2,90}$)(?:(?:передн[а-яії]+|задн[а-яії]+|лев[а-я]+|лів[а-яі]+|прав[а-яії]+|нижн[а-яії]+|верхн[а-яії]+|в сборе|у зборі|амортизационная|зарядного|порта|стойка|стійка|дверь|двері|бампер|крыло|крило|фара|фонарь|ліхтар|поворотный|кулак|подвески|рычаг|важіль|диск|колеса|капот|стекло|скло|амортизатор|крышка|лючок|зарядки|пиропредохранитель|підкрилок|подкрылок|зеркало|дзеркало|молдинг|лобовое|лобового|накладка|датчик|панель|ручка|двери|дверей|радиатор|радіатор|решетка|бампера|ступица|подшипник|тормозной|колодки|насос|камер[аы]|крепление|компрессор|кронштейн|мотор|фильтр|масла|двигателя|клипса|пружина|стабилизатора|рулевая|тяга|проводов|коса|противотуманный|колпак|фаркоп|бачок|арки|деталь)(?: |$)){1,9}$/iu;
const clean=v=>String(v||'').trim().replace(/\s+/g,' ');
const validSku=s=>/^[a-z\d][a-z\d./-]{4,28}$/i.test(s)&&/\d/.test(s)&&!/^0+$|^0\d{9}$|^380\d{9}$|^[a-z\d]{17}$/i.test(s);
const money=n=>Math.round(n*100)/100;
export function prices(value,currency,fx){
  if(!fx||fx.unavailable||!(value>0)||!['USD','UAH','CNY'].includes(currency))return null;
  const uah=money(currency==='USD'?value*fx.usd:currency==='CNY'?value*fx.cny:value);
  const usd=currency==='USD'?money(value):money(uah/fx.usd);
  return uah>0&&usd>0&&isFinite(usd)&&isFinite(uah)?{uah,usd}:null;
}
// Only parse the explicit line formats produced by the supplier invoice workflow.
// A legacy note is not by itself proof of a supplier quote. Require review.
export function expand(rows,parts=[]){return enrich(splitLines(rows),parts)}
function splitLines(rows){
 return rows.flatMap(x=>{
   if(!x.id.startsWith('o:'))return [x];
   const found=new Map();
   const parts=String(x.title||'').split(/\n| {2,}|(?<=¥|оригинал) (?=[A-Z0-9-]{5,28} — )/);
   // The manager sometimes pastes the per-line CNY quote in notes.
   if(!String(x.title).includes('¥')&&x.bought){
     for(const line of String(x.noteCodes||'').split(/\r?\n/)){
       const m=line.trim().match(/^(\d{8}-\d{2})(?: \/ [A-Z0-9-]+)? — ([^—]{2,95}) — (\d+) ¥, оригинал$/);
       if(m&&Number(m[3])>0){
         const id=x.id+':'+m[1];
         if(found.has(id))return [x];
         found.set(id,{...x,id,sku:m[1],title:m[2],cost:Number(m[3]),qty:1,notes:1,eligible:0,variant:'original'});
       }
     }
   }
   for(const part of parts){
     const text=part.trim();
     const a=text.match(/^([^—]{2,95}) — (?:арт\. ([a-z0-9-]{5,28}) — )?([\d ]+) ¥(?:,| —) (оригинал|неоригинал(?: \(китайский бренд\))?)$/i);
     const b=text.match(/^([a-z0-9-]{5,28}) — ([^—]{2,95}) — (\d+) шт\. × ([\d ]+) ¥ = ([\d ]+) ¥, оригинал$/i);
     const c=text.match(/^([a-z0-9-]{5,28}) — ([^—]{2,95}) — ([\d ]+) ¥(?:\/шт\., (\d+) шт\. = ([\d ]+) ¥)?$/i);
     const number=v=>Number(v.replaceAll(' ',''));
     if(!a&&!b&&!c)continue;
     const title=a?a[1]:(b||c)[2],sku=a?a[2]||'':(b||c)[1],qty=Number(b?.[3]||c?.[4]||1),cost=number(a?a[3]:b?b[4]:c[3]);
     const sum=b?.[5]||c?.[5];
     if((sku&&!validSku(sku))||!qty||!cost||(sum&&qty*cost!==number(sum))||/доставка|упаковка/i.test(title))continue;
     const id=x.id+':'+(sku||title);
     if(found.has(id))return [{...x,title:'Перевірити повторні рядки рахунку'}];
     const variant=c?'':a?.[4].startsWith('не')?'aftermarket':'original';
     found.set(id,{...x,id,sku,title,cost,qty,notes:1,eligible:1,variant});
   }
   return found.size?[...found.values()]:[{...x,title:clean(x.title).slice(0,12000)}];
 });
}
export function project(x,edit={},fx,now=Date.now()){
  const raw=clean(x.sku).toUpperCase();
  // A BYD numeric OEM number followed by its factory reference and a Chinese caption.
  const paired=raw.match(/^(\d{8}-\d{2}) (?:[A-Z0-9]+-[A-Z0-9/]+)(?:_[\p{Script=Han}]+(?:_[A-Z0-9]+)?)?$/u);
  const car=clean(edit.car||x.car).replace(/, (20\d{2})$/,' $1');
  const title=clean(edit.title||x.title).slice(0,180)
   .replace(/^Лючок зарядного порта в сборе \(крышка, основание и механизм открывания и закрывания\)$/i,'Лючок зарядного порта в сборе');
  const sku=clean(edit.sku||paired?.[1]||raw).toUpperCase();
  const last=Math.max(Date.parse(x.touched),Date.parse(x.quoted),Date.parse(edit.contact||'1970-01-01T00:00:00Z'));
  const idle=Math.floor((now-last)/day);
  const stale=!(now-Date.parse(edit.confirmed||x.quoted)<=30*day);
  const open=['new','accepted','proposal_sent','awaiting_payment'].includes(x.status);
  const lost=!x.invalid&&!x.blocked&&((open&&idle>=14)||(x.status==='canceled'&&!x.invalid));
  const manual=edit.price>0, retail=manual?edit.price:x.itemPrice>0?x.itemPrice:money(2*x.cost);
  const cc=manual?edit.cc:x.itemPrice>0?'UAH':x.currency;
  const pair=prices(retail,cc,fx);
  const needs=!safeCar.test(car)||/\d{6}/.test(car)||!validSku(sku)||(!safePart.test(title)&&!edit.checked)||!title||title.length>100||(!safePart.test(title)&&!edit.title)||(!edit.checked&&(x.notes||x.variant==='used'));
  // Reviewed product identities are separate from a current offer. No price
  // from an invoice, no order metadata and no stock claim on the public page.
  const approved=x.reviewed&&!x.invalid&&x.status!=='canceled'&&
    (x.bought||(!x.blocked&&open&&idle>=14))&&sku===x.reviewed.sku&&car===x.reviewed.car&&title===x.reviewed.uk;
  const state=edit.hide?'hidden':approved?'listed':x.blocked||!x.eligible?'draft':needs?'review':!lost?'waiting':stale||!pair?'refresh':'visible';
  return {eligible:!!x.eligible,invalid:!!x.invalid,notes:!!x.notes,itemPrice:x.itemPrice,oid:x.order_id,sid:x.sid,rawSku:x.sku,rawCar:x.car,rawTitle:x.title,reviewed:x.reviewed,priceChecked:!!edit.confirmed&&!stale&&manual,id:x.id,number:x.order_number,status:x.status,car,title,sku,variant:x.variant,qty:x.qty,
    cost:x.cost,currency:x.currency,quoted:x.quoted,idle,state,pair,edit,source:manual?'manager':x.itemPrice>0?'order':'double'};
}
export function storefront(rows){
 const cards=new Map();
 for(const x of rows){
   if(!x.sku||x.linked)continue;
   const key=[x.car.toLowerCase(),x.sku.replace(/[- ]/g,''),x.variant].join('|');
   if(cards.has(key))continue;
   cards.set(key,x.state==='listed'?historicalCard(x):x.state==='visible'?{car:x.car,title:x.title,sku:x.sku,variant:x.variant,...x.pair}:null);
 }
 return [...cards.values()].filter(Boolean).sort((a,b)=>(a.rank??-1)-(b.rank??-1));
}
export async function catalog(db,admin=false,skipRates=false){
 if(admin)await ensureCatalog(db);
 const exists=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='catalog_edits'").first();
 const [lines,changes,fx]=await Promise.all([db.prepare(sourceSQL).all(),exists?db.prepare("SELECT * FROM catalog_edits").all():{results:[]},skipRates?null:catalogRates()]);
 const map=new Map(changes.results.map(x=>[x.source_id,JSON.parse(x.data)]));
 const rows=expand(lines.results,map.get('approved-parts')||[]).map(x=>project(x,map.get(x.id)||{hide:map.get('o:'+x.order_id)?.hide},fx));
 const parts=map.get('approved-parts')||[];
 if(parts.length){
   const owners=rows.some(x=>x.id.startsWith('q:'))?(await db.prepare(ownershipSQL).all()).results:[];
   reconcile(rows,parts,owners,fx,prices);
   guard(rows,map,admin);
 }
 let incoming=[];
 if(admin){
   incoming=addMessages(rows,parts,(await db.prepare(messagesSQL).all()).results);
   for(const row of rows){
     delete row.itemPrice;delete row.rawTitle;delete row.rawSku;delete row.rawCar;delete row.oid;delete row.sid;
     if(row.linked&&row.state==='visible')row.state='duplicate';
   }
 }
 const seen=new Set();
 for(const row of rows){
   const key=[row.car.toLowerCase(),row.sku.replace(/[- ]/g,''),row.variant].join('|');
   if(['listed','visible'].includes(row.state)&&seen.has(key))row.state='duplicate';
   if(row.sku&&!row.linked)seen.add(key);
 }
 return admin?{rows,incoming,fx:fx?.unavailable?null:fx}:{items:withApproved(storefront(rows),map,fx,prices),source:fx?.source,reason:fx?.reason,date:fx?.date||'',rate:fx?.usd||null};
}
