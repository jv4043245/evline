import {attachLookup} from '../../_lib/photo-lookup.js';
import {queue} from '../../_lib/catalog-scans.js';
import {catalog,ensureCatalog,sourceSQL,expand} from '../../_lib/order-catalog.js';
import {parseParts,readParts} from '../../_lib/reviewed-parts.js';
import {json} from '../../_lib/http.js';
export async function onRequestGet({env}){return json(await attachLookup(env.DB,await catalog(env.DB,true)))}
export async function onRequestPost({env,request}){
 const db=env.DB,p=await request.json();
 const fail=msg=>json({error:msg},{status:422});
 await ensureCatalog(db);
 const products=await readParts(db);
 const input=(await db.prepare(sourceSQL).all()).results;
 if('checkParts' in p||'addParts' in p){
   let parts;
   try{parts=parseParts(p.checkParts??p.addParts)}catch{return fail('Перевірте формат файлу й унікальність артикулів')}
   // An operator can approve invoice-only lines after reviewing a paid order.
   // Only the linked current invoice may supply a missing reference.
   if(parts.some(p=>p.invoiceOrder)){
    const files=await queue(db);
    const canonical=s=>s.replaceAll('-','');
    const used=new Set(products.map(p=>canonical(p.sku)));
    for(const part of parts.filter(p=>p.invoiceOrder)){
     const key=canonical(part.sku);
     const hits=files.filter(f=>f.kind==='invoice'&&f.orders===part.invoiceOrder&&f.stage==='done')
       .flatMap(f=>f.items.filter(i=>canonical(i.sku)===key));
     if(hits.length!==1||!hits[0].balanced||!hits[0].unit||
        used.has(key)&&!products.some(p=>p.sku===part.sku&&p.invoiceOrder===part.invoiceOrder))
       return fail('Перевірте артикул і зв’язок з оплаченим рахунком');
     used.add(key);
    }
   }
   const keys=new Set(expand(input,parts).filter(x=>x.reviewed).map(x=>x.sku));
   if('checkParts' in p)return json({count:parts.length,matched:keys.size});
   if(!keys.size)return fail('Немає збігів');
   if(parts.some(p=>p.invoiceOrder&&!keys.has(p.sku)))return fail('Не знайдено оплачену позицію');
   const all=new Map(products.map(x=>[x.sku,x]));
   for(const part of parts)if(keys.has(part.sku))all.set(part.sku,part);
   const data=JSON.stringify([...all.values()].map((part,rank)=>({...part,rank})));
   const result=await db.prepare("INSERT INTO catalog_edits(source_id,data,changed_at) VALUES('approved-parts',?,?) ON CONFLICT(source_id) DO UPDATE SET data=excluded.data,changed_at=excluded.changed_at WHERE catalog_edits.data=?").bind(data,new Date().toISOString(),JSON.stringify(products)).run();
   if(!result.meta.changes)return fail('Оновіть список і повторіть імпорт');
   return json({count:keys.size});
 }
 const rows=expand(input,products);
 const now=new Date().toISOString();
 let id=p.id,data;
 if(p.reply){
   const matches=rows.filter(x=>x.request_id===p.reply&&x.id===p.id&&x.eligible&&x.qty===1);
   if(matches.length!==1)return fail('Неоднозначна позиція');
   id=matches[0].id;
   data={price:p.price,cc:p.cc,contact:now};
 }else{
   if(!rows.some(x=>x.id===id))return fail('Оновіть сторінку');
   data={price:p.price,cc:p.cc,hide:!!p.hide,checked:!!p.checked};
   for(const k of ['car','sku','title']){
     const v=String(p[k]||'').trim();
     if(v.length>100||/[<@>+:\n]|[0-9]{11,}/.test(v)&&k!=='sku')return fail('Перевірте назву, модель та код');
     data[k]=v;
   }
   if(p.contact)data.contact=now;
   if(p.confirmed)data.confirmed=now;
 }
 if(!Number.isFinite(data.price)||data.price<0||data.price>1e8||!['UAH','USD'].includes(data.cc)||(p.reply&&!data.price))return fail('Перевірте ціну');
 await ensureCatalog(db);
 await db.prepare(`INSERT INTO catalog_edits(source_id,data,changed_at) VALUES(?,?,?)
 ON CONFLICT(source_id) DO UPDATE SET data=json_patch(catalog_edits.data,excluded.data),changed_at=excluded.changed_at`)
 .bind(id,JSON.stringify(data),now).run();
 return json({ok:true});
}
