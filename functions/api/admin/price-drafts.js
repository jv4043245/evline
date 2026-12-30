// Supplier offers are private. This table is deliberately not joined to catalog_edits,
// orders, payments, or the public storefront. Reviewed titles survive a repeated upload.
import {approvedOffer} from '../../_lib/price-publication.js';
import {ensureCatalog} from '../../_lib/order-catalog.js';
import {json} from '../../_lib/http.js';
const init = db => db.prepare('CREATE TABLE IF NOT EXISTS catalog_price_drafts (seq INTEGER PRIMARY KEY, fingerprint TEXT NOT NULL UNIQUE, code TEXT NOT NULL, payload TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1, updated TEXT NOT NULL)').run();
const bad = (error='Перевірте формат прайсу',status=422)=>json({error},{status});
const limit=20;
const fields={brand:45,model:90,name:165,uk:165,cn:200,alt:75,price:650,quality:100,source:95,warning:240,size:130,group:18,decision:15,cc:8,date:10};
export function normalizeOffer(raw){
 if(!raw || typeof raw!=='object')throw Error();
 const sku=String(raw.sku||'').trim().toUpperCase();
 if(!/^[A-Z0-9][A-Z0-9.\/-]{4,34}$/.test(sku)||(!/\d/.test(sku)&&!(raw.brand==='Li Auto'&&/^[A-Z]{3}-[A-Z]{3,6}$/.test(sku)))||/^(?:[A-Z0-9]{17}|380\d{9}|0\d{9})$/.test(sku))throw Error();
 const row={sku};
 for(const [k,max] of Object.entries(fields)){
  const v=raw[k]??'';
  if(typeof v!=='string'||v.length>max||/[<>@\x00-\x08\x0b-\x1f]|(?:^|[^a-z0-9])[A-HJ-NPR-Z0-9]{17}\b|https?:\/\/|\+\s?\d{9,}/i.test(v))throw Error();
  row[k]=v.trim();
 }
 if(!row.name&&!row.cn)throw Error();
 if(!['','CNY','USD','UAH'].includes(row.cc)||row.date&&!/^\d{4}-\d{2}-\d{2}$/.test(row.date))throw Error();
 const thumb=raw.thumb||'';
 if(typeof thumb!=='string'||thumb.length>60000||thumb&&!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(thumb))throw Error();
 return {...row,thumb};
}
const digest=async str=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(str))),b=>b.toString(16).padStart(2,'0')).join('');
export async function onRequestGet({env,request}){
 const params=new URL(request.url).searchParams;
 const before=Number(params.get('before')||Number.MAX_SAFE_INTEGER);
 if(!Number.isSafeInteger(before)||before<=0)return bad();
 const term=(params.get('q')||'').trim().toUpperCase().replace(/[\s-]/g,'');
 if(term.length>45)return bad();
 const db=env.DB;
 await init(db);
 await ensureCatalog(db);
 const {results}=await db.prepare('SELECT seq,payload,revision,(SELECT json_extract(data,\'$.draft\') FROM catalog_edits WHERE source_id=\'offer:\'||code) AS listed FROM catalog_price_drafts WHERE seq<? '+(term?'AND instr(code,?)>0 ':'')+'ORDER BY seq DESC LIMIT 21').bind(before,...(term?[term]:[])).all();
 return json({more:results.length>limit,rows:results.slice(0,limit).map(x=>({...JSON.parse(x.payload),seq:x.seq,revision:x.revision,listed:x.listed===x.seq}))});
}
export async function onRequestPost({env,request}){
 if(!request.headers.get('content-type')?.includes('application/json'))return bad();
 if(Number(request.headers.get('content-length'))>1500000)return bad();
 const db=env.DB;
 let payload,rows;
 try{
  const body=await request.text();
  if(body.length>1500000)return bad();
  payload=JSON.parse(body);
  if(!payload.action){
  if(!Array.isArray(payload.rows)||!payload.rows.length||payload.rows.length>limit)return bad();
  rows=payload.rows.map(normalizeOffer);
  }
 }catch{return bad()}
 const now=new Date().toISOString();
 await init(db);
 if(payload.action){
  const {seq,revision,action,choice}=payload;
  if(!Number.isSafeInteger(seq)||!Number.isSafeInteger(revision)||!['list','withdraw'].includes(action))return bad();
  await ensureCatalog(db);
  const row=(await db.prepare('SELECT code,payload FROM catalog_price_drafts WHERE seq=? AND revision=?').bind(seq,revision).all()).results[0];
  if(!row)return bad('Оновіть чернетку',409);
  const key='offer:'+row.code;
  if(action==='withdraw'){
   const change=await db.prepare("DELETE FROM catalog_edits WHERE source_id=? AND json_extract(data,'$.draft')=?").bind(key,seq).run();
   return change.meta.changes?json({saved:1}):bad('Оновіть список',409);
  }
  let publicData;
  try{publicData=approvedOffer(JSON.parse(row.payload),choice)}catch{return bad('Звірте модель, код, назви UA та RU. Для ціни потрібні валюта, варіант і свіжа дата.')}
  const result=await db.prepare(`INSERT INTO catalog_edits (source_id,data,changed_at)
    SELECT ?,?,? WHERE EXISTS (SELECT 1 FROM catalog_price_drafts WHERE seq=? AND revision=?)
    ON CONFLICT(source_id) DO NOTHING`).bind(key,JSON.stringify({...publicData,draft:seq}),now,seq,revision).run();
  if(!result.meta.changes)return bad('Цей код вже додано або чернетку змінено',409);
  return json({saved:1});
 }
 if(payload.edit){
  const {seq,revision}=payload.edit;
  if(!Number.isSafeInteger(seq)||!Number.isSafeInteger(revision)||rows.length!==1)return bad();
  const item=rows[0];
  await ensureCatalog(db);
  const result=await db.prepare("UPDATE catalog_price_drafts SET payload=?,revision=revision+1,updated=? WHERE seq=? AND revision=? AND code=? AND NOT EXISTS (SELECT 1 FROM catalog_edits WHERE source_id='offer:'||code AND json_extract(data,'$.draft')=?)").bind(JSON.stringify(item),now,seq,revision,item.sku.replaceAll('-',''),seq).run();
  if(!result.meta.changes)return bad('Чернетка змінилася. Оновіть список',409);
  return json({saved:1});
 }
 const statements=await Promise.all(rows.map(async row=>{
  const data=JSON.stringify(row);
  return db.prepare('INSERT INTO catalog_price_drafts (fingerprint,code,payload,updated) VALUES(?,?,?,?) ON CONFLICT(fingerprint) DO NOTHING')
   .bind(await digest(data),row.sku.replaceAll('-',''),data,now);
 }));
 const result=await db.batch(statements);
 return json({saved:result.reduce((sum,x)=>sum+x.meta.changes,0)});
}
