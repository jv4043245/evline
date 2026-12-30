import {catalog,ensureCatalog,sourceSQL,expand} from '../../_lib/order-catalog.js';
import {json} from '../../_lib/http.js';
export async function onRequestGet({env}){return json(await catalog(env.DB,true))}
export async function onRequestPost({env,request}){
 const db=env.DB,p=await request.json();
 const fail=msg=>json({error:msg},{status:422});
 const rows=expand((await db.prepare(sourceSQL).all()).results);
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
