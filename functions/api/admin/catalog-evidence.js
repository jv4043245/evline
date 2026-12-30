import {json} from '../../_lib/http.js';
import {catalog,ensureCatalog} from '../../_lib/order-catalog.js';
import {readParts} from '../../_lib/reviewed-parts.js';
import {original,queue,saveScan} from '../../_lib/catalog-scans.js';

const fail=()=>json({error:'Перевірте дані та оновіть список'},{status:422});
export async function onRequestGet({env,request}){
 const source=new URL(request.url).searchParams.get('source');
 if(!source){
  const files=await queue(env.DB);
  const exists=await env.DB.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='catalog_edits'").first();
  if(exists){
   const decisions=JSON.parse((await env.DB.prepare("SELECT data FROM catalog_edits WHERE source_id='scan-reviews'").first())?.data||'{}');
   for(const f of files)for(const item of f.items){
    const d=decisions[JSON.stringify([f.source,item.sku])];
    if(d&&d.number===f.orders)Object.assign(item,{original:item.sku,sku:d.sku,decision:d.decision,unknown:false});
   }
  }
  return json({files});
 }
 const {bytes,mime}=await original(env,source);
 if(!/^(image\/(jpeg|jpg|png|webp)|application\/pdf)$/.test(mime))return fail();
 return new Response(bytes,{headers:{'Content-Type':mime,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"}});
}
export async function onRequestPost({env,request}){
 const p=await request.json(),db=env.DB;
 await ensureCatalog(db);
 if(p.action==='scan')return json(await saveScan(db,p.source,await readParts(db),p.data,p.retry===true));
 const {rows}=await catalog(db,true,true);
 const listed=rows.filter(x=>x.state==='listed'&&x.reviewed);
 const now=new Date().toISOString();
 if(p.action==='audit'){
  if(!Array.isArray(p.items)||p.items.length>80||!p.items.length)return fail();
  const writes=[],seen=new Set();
  for(const v of p.items){
   const row=listed.find(r=>r.sku===v.sku&&r.number===v.number&&r.car===v.car);
   if(!row||seen.has(v.sku)||typeof v.auto!=='boolean'||!Number.isFinite(v.unit)||v.unit<0||v.unit>10000000||
    !['USD','CNY'].includes(v.cc)||!['invoice','order','none'].includes(v.kind))return fail();
   seen.add(v.sku);
   const audit={sku:row.sku,car:row.car,unit:v.unit,cc:v.cc,auto:v.auto,kind:v.kind,at:now};
   writes.push(db.prepare(`INSERT INTO catalog_edits(source_id,data,changed_at) VALUES(?,?,?) ON CONFLICT(source_id)
    DO UPDATE SET data=json_patch(catalog_edits.data,excluded.data),changed_at=excluded.changed_at`).bind(row.id,JSON.stringify({audit}),now));
  }
  if(p.reviews!==undefined){
   if(!Array.isArray(p.reviews)||!p.reviews.length||p.reviews.length>80)return fail();
   const files=await queue(db),reviews={};
   for(const v of p.reviews){
    const filesForLine=files.filter(f=>f.kind==='invoice'&&f.orders===v.number&&f.items.filter(i=>i.sku===v.original).length===1);
    if(filesForLine.length!==1||!['listed','used','conflict'].includes(v.decision)||
      !/^[A-Z0-9][A-Z0-9./-]{4,28}$/.test(v.sku))return fail();
    if(v.decision==='listed'&&!listed.some(r=>r.sku===v.sku&&r.number===v.number))return fail();
    const key=JSON.stringify([filesForLine[0].source,v.original]);
    if(reviews[key])return fail();
    reviews[key]={number:v.number,sku:v.sku,decision:v.decision,at:now};
   }
   writes.push(db.prepare(`INSERT INTO catalog_edits(source_id,data,changed_at) VALUES('scan-reviews',?,?)
    ON CONFLICT(source_id) DO UPDATE SET data=json_patch(catalog_edits.data,excluded.data),changed_at=excluded.changed_at`).bind(JSON.stringify(reviews),now));
  }
  if(p.apply===true)await db.batch(writes);
  return json({count:seen.size,reviewed:p.reviews?.length||0,allowed:p.items.filter(v=>v.auto).length});
 }
 const row=listed.find(r=>r.id===p.id&&r.sku===p.sku);
 if(!row)return fail();
 if(p.action==='allow'){
  const audit={...row.audit,sku:row.sku,car:row.car,auto:p.auto===true,at:now};
  await db.prepare(`INSERT INTO catalog_edits(source_id,data,changed_at) VALUES(?,?,?) ON CONFLICT(source_id)
    DO UPDATE SET data=json_patch(catalog_edits.data,excluded.data),changed_at=excluded.changed_at`).bind(row.id,JSON.stringify({audit}),now).run();
  return json({ok:true});
 }
 if(p.action==='photo'||p.action==='remove'){
  const removing=p.action==='remove';
  if(!removing){
   if(row.market?.conflict||row.market?.error==='identity')return fail();
   if(p.approved!==true||typeof p.image!=='string'||p.image.length>500000||!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(p.image))return fail();
   if(p.source==='own'){
    if(p.own!==true||p.car!==row.car)return fail();
   }else{
    const f=(await queue(db)).find(x=>x.source===p.source);
    if(!f||f.kind==='invoice')return fail();
   }
  }
  await db.prepare('CREATE TABLE IF NOT EXISTS catalog_photos(id TEXT PRIMARY KEY, source TEXT NOT NULL, jpeg TEXT NOT NULL)').run();
  const id=crypto.randomUUID();
  const writes=[db.prepare('DELETE FROM catalog_photos WHERE id=?').bind(row.edit.photo?.id||'')];
  if(!removing)writes.push(db.prepare('INSERT INTO catalog_photos VALUES(?,?,?)').bind(id,p.source,p.image));
  writes.push(db.prepare(`INSERT INTO catalog_edits(source_id,data,changed_at) VALUES(?,?,?) ON CONFLICT(source_id)
    DO UPDATE SET data=json_patch(catalog_edits.data,excluded.data),changed_at=excluded.changed_at`)
    .bind(row.id,JSON.stringify({photo:removing?null:{id,car:row.car,sku:row.sku}}),now));
  await db.batch(writes);
  return json({ok:true});
 }
 return fail();
}
