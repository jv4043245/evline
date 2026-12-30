import {loadDocumentOriginal} from './supplier-document-storage.js';
import {matcher,candidate} from './catalog-evidence.js';
const create=`CREATE TABLE IF NOT EXISTS catalog_scans (
 source TEXT PRIMARY KEY, checked_at TEXT NOT NULL, facts TEXT, stage TEXT NOT NULL
)`;
export const sources=`SELECT 'invoice:'||v.id AS source,v.created_at AS stamp,'invoice' AS kind,v.mime AS mime,
 (SELECT group_concat(DISTINCT o.order_number) FROM supplier_document_links l JOIN orders o ON o.id=l.order_id
 WHERE l.document_id=d.id AND l.archived_at IS NULL AND o.type='parts' AND o.order_number NOT LIKE '%QA%') AS orders
 FROM supplier_documents d JOIN supplier_document_versions v ON v.document_id=d.id AND v.version=d.current_version
 WHERE d.kind='invoice' AND EXISTS (SELECT 1 FROM supplier_document_links l JOIN orders o ON o.id=l.order_id
  WHERE l.document_id=d.id AND l.archived_at IS NULL AND o.type='parts' AND o.order_number NOT LIKE '%QA%')
 UNION ALL SELECT 'image:'||i.id,i.created_at,'image',NULL,(SELECT order_number FROM orders WHERE id=r.order_id) FROM supplier_request_images i
 JOIN supplier_requests r ON r.id=i.supplier_request_id
 WHERE r.public_number NOT LIKE 'SR-QA-%' AND r.status!='draft'
 AND (i.image_type='quote' OR i.image_type GLOB 'attachment:*:supplier:*')
 UNION ALL SELECT 'room:'||id,created_at,'room',NULL,NULL FROM supplier_room
 WHERE sender='supplier' AND length(attachment)>0 AND json_valid(attachment)`;
export async function queue(db){
 await db.prepare(create).run();
 return (await db.prepare(`SELECT f.*,c.stage,c.facts,c.checked_at FROM (${sources}) f LEFT JOIN catalog_scans c USING(source)
 ORDER BY stamp DESC`).all()).results.map(({facts,...row})=>({...row,items:JSON.parse(facts||'[]')}));
}
const fail=(status=422)=>{throw Object.assign(Error('Cannot read catalog evidence'),{status})};
export async function original(env,source){
 const db=env.DB;
 const f=await db.prepare(`SELECT * FROM (${sources}) WHERE source=?`).bind(source).first();
 if(!f)fail(404);
 const id=source.slice(source.indexOf(':')+1);
 if(f.kind==='invoice'){
  const v=await db.prepare('SELECT * FROM supplier_document_versions WHERE id=?').bind(id).first();
  if(!v||v.bytes>10485760)fail();
  return {mime:v.mime,bytes:new Uint8Array(await (await loadDocumentOriginal(env,v)).arrayBuffer())};
 }
 const query=f.kind==='image'?'SELECT image_url url FROM supplier_request_images WHERE id=?':"SELECT json_extract(attachment,'$.url') url FROM supplier_room WHERE id=?";
 let url=(await db.prepare(query).bind(id).first())?.url;
 if(url?.startsWith('parts:')){
   const data=(await db.prepare('SELECT data FROM supplier_media_parts WHERE file_id=? ORDER BY seq').bind(url.slice(6)).all()).results;
   url=data.map(x=>x.data).join('');
 }
 const m=url?.match(/^data:(image\/(?:jpeg|jpg|png|webp)|application\/pdf);base64,/);
 if(!m||url.length>14000000)fail();
 const bin=atob(url.slice(m[0].length)),bytes=new Uint8Array(bin.length);
 for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
 return {mime:m[1],bytes};
}
export function invoiceFacts(raw,parts){
 const match=matcher(parts);
 const items=raw?.lines;
 if(!Array.isArray(items)||items.length>120)fail();
 const amount=v=>/^\d{1,8}(\.\d{1,2})?$/.test(String(v))?Math.round(+v*100):NaN;
 const results=[];
 let sum=0,valid=['unverified','CNY'].includes(raw.currency)&&amount(raw.total)>0;
 for(const i of items){
  const qty=+i.quantity,unit=amount(i.unit),line=amount(i.subtotal);
  if(!Number.isSafeInteger(qty)||qty<=0||!(line>=0)||!(unit>0)||line!==qty*unit)valid=false;
  sum+=line;
  if(typeof i.sku!=='string'||i.sku.length>50)fail();
  const hit=match(i.sku);
  const sku=String(i.sku||'').trim().toUpperCase();
  if(!hit.length&&i.fee===false&&candidate(sku))results.push({sku,unit:unit/100,qty,unknown:true});
  if(hit.length!==1||i.fee!==false||!parts.some(p=>p.sku===hit[0]&&[p.sku,p.alias].includes(String(i.sku).trim().toUpperCase())))continue;
  results.push({sku:hit[0],unit:unit/100,qty});
 }
 const balanced=valid&&sum===amount(raw.total);
 const when=/^\d{4}-\d{2}-\d{2}$/.test(raw.date)?raw.date:null;
 return results.map(r=>balanced&&results.filter(x=>x.sku===r.sku).length===1?
   {...r,balanced,unverified:raw.currency==='unverified',date:when}:{sku:r.sku,...(r.unknown?{unknown:true}:{}),balanced:false,date:when});
}

export async function saveScan(db,source,parts,data,retry=false){
 if(typeof source!=='string'||!(await db.prepare(`SELECT 1 FROM (${sources}) WHERE source=?`).bind(source).first()))fail(404);
 const stage=data?'done':'error',items=data?invoiceFacts(data,parts):[];
 await db.prepare(create).run();
 const result=await db.prepare(`INSERT INTO catalog_scans(source,checked_at,stage,facts) VALUES(?,?,?,?)
 ON CONFLICT(source) DO UPDATE SET checked_at=excluded.checked_at,stage=excluded.stage,facts=excluded.facts
 WHERE (catalog_scans.stage='error' OR (catalog_scans.facts='[]' AND excluded.stage='done')) AND ?=1`)
 .bind(source,new Date().toISOString(),stage,JSON.stringify(items),+retry).run();
 if(!result.meta.changes){
  const prev=await db.prepare('SELECT stage,facts FROM catalog_scans WHERE source=?').bind(source).first();
  return {stage:prev.stage,items:JSON.parse(prev.facts)};
 }
 return {stage,items};
}
