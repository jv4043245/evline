import {json} from '../../_lib/http.js';
import {catalog} from '../../_lib/order-catalog.js';
import {discover,shop,readPage,product,same} from '../../_lib/catalog-market.js';

const invalid=()=>json({error:'Оновіть каталог та перевірте дані'},{status:422});
const day=86400000;
const sites=new Set(['mahina.in.ua','evzone.com.ua','kitaec.ua','evsupplychina.com','piese-byd.md','www.evcrate.com','official-zeekr.kz','www.leoev.cn','kalininauto.ru','jingkun.sihuiyun.cn','kitzapchasti.ru','www.cinaautoparts.com','www.ebay.de','www.pieces-byd.fr','prom.ua','evparto.com','evparto.es']);
function safe(s){
 if(typeof s!=='string'||s.length>500||!/^https:\/\/[a-z0-9.-]+\//.test(s)||/[\s\\<>"']/.test(s))return false;
 try{return sites.has(new URL(s).hostname)}catch{return false}
}
const identity=r=>({sku:r.sku,car:r.car,title:r.title,alias:r.reviewed.alias||''});
function observation(r,x,now){
 if(!same(r,x)||!Array.isArray(x.links)||x.links.length>3||!x.links.every(safe)||
   x.url!==''&&!safe(x.url)||!['USD','UAH','MDL'].includes(x.currency)||
   !Number.isFinite(x.price)||x.price<0||x.price>10000000||((x.price||x.photo)&&!x.url)||
   !['out','stock','order','unknown'].includes(x.status)||!/^\d{0,3}$/.test(x.delivery)||
   typeof x.note!=='string'||x.note.length>400||typeof x.conflict!=='boolean'||typeof x.photo!=='boolean'||
   !(Date.parse(x.at)<=now)||typeof x.at!=='string'||x.at.length>32)return null;
 const {url,links,price,currency,status,delivery,photo,at,note,conflict}=x;
 const data={...identity(r),url,links,price,currency,status,delivery,photo,at,note,conflict};
 if(shop(url)){
  if(typeof x.vendorTitle!=='string'||!x.vendorTitle||x.vendorTitle.length>300||
     typeof x.vendorSku!=='string'||!x.vendorSku||x.vendorSku.length>80||currency!=='UAH')return null;
  data.vendorTitle=x.vendorTitle;data.vendorSku=x.vendorSku;
 }
 return data;
}
function save(db,key,old,data,now){
 const {previous,...last}=old||{};
 const value={...data,version:crypto.randomUUID(),changed:new Date(now).toISOString()};
 if(old&&key.startsWith('market:'))value.previous=last;
 return db.prepare('INSERT INTO catalog_edits(source_id,data,changed_at) VALUES(?,?,?) ON CONFLICT(source_id) DO UPDATE SET data=excluded.data,changed_at=excluded.changed_at WHERE json_extract(catalog_edits.data,\'$.version\')=?')
   .bind(key,JSON.stringify(value),value.changed,old?.version||'');
}
const reason=e=>/^(http\d{3}|size|identity|unavailable|index)$/.test(e.message)?e.message:e.name==='TimeoutError'?'timeout':'network';
async function refresh(m,now){
 try{
  const result=product(await readPage(m.url),m);
  return {...m,...result,at:new Date(now).toISOString(),attempt:now,error:''};
 }catch(e){
  return {...m,attempt:now,error:e.message==='identity'||m.error==='identity'?'identity':reason(e)};
 }
}
// One bounded request per step. Only fixed public index files and validated product paths are fetched.
// Never send CRM text, order identifiers, auth headers or search terms to any third party.
async function indexStep(db,rows,old,now,retry){
 if(old?.next>now&&!(retry&&old.error&&(!old.failed||now-old.failed>=60000)))return json({done:true,error:old.error||false});
 const root='https://mahina.in.ua/sitemap';
 const pending=old?.pending||[];
 let next,writes=[],count=0;
 try{
  if(!pending.length){
   const index=await readPage(root+'.xml',500000);
   const files=[...new Set([...index.matchAll(/<loc>https:\/\/mahina\.in\.ua\/sitemap-products-ru\.part(\d{1,3})\.xml<\/loc>/g)].map(x=>x[1]))].slice(0,32);
   if(!files.length)throw Error('index');
   next={pending:files,next:0};
  }else{
   if(!/^\d{1,3}$/.test(pending[0]))throw Error('index');
   const xml=await readPage(root+'-products-ru.part'+pending[0]+'.xml',12000000);
   if(!xml.includes('</urlset>'))throw Error('index');
   const missing=rows.filter(r=>!r.market?.url);
   for(const [sku,url] of discover(xml,missing.map(r=>r.reviewed)).slice(0,40)){
    if(!shop(url))continue;
    const r=missing.find(r=>r.sku===sku);
    const data={...r.market,...identity(r),url,links:[],price:0,photo:false,conflict:true,note:r.market?.note||'Нова сторінка. Звірте модель, виконання та комплектність.'};
    writes.push(save(db,'market:'+sku,r.market,data,now));count++;
   }
   next={pending:pending.slice(1),next:pending.length===1?now+30*day:0};
  }
 }catch(e){next={pending,next:now+day,failed:now,error:reason(e)}}
 writes.push(save(db,'market-index',old,next,now));
 await db.batch(writes);
 return json({done:!!next.next&&!count,count,error:next.error||false});
}
export async function onRequestPost({request,env}){
 const db=env.DB,now=Date.now(),p=await request.json();
 if(!p||typeof p!=='object')return invalid();
 // Automated access is separate from rights to display any photograph.
 // Only enable for the agreed catalog scope after recording written permission.
 if(env.MAHINA_CATALOG_PERMISSION!=='confirmed'&&['tick','refresh','weekly'].includes(p.action)){
  if(p.action==='tick')return json({done:true,paused:true,count:0});
  return json({error:'Автоперевірку джерела призупинено'},{status:403});
 }
 const {rows}=await catalog(db,true,true);
 const list=rows.filter(r=>r.state==='listed'&&r.reviewed);
 const values=(await db.prepare("SELECT source_id,data FROM catalog_edits WHERE source_id LIKE 'market%'").all()).results;
 const map=new Map(values.map(v=>[v.source_id,JSON.parse(v.data)]));
 for(const r of list){
  const m=map.get('market:'+r.sku);
  r.market=same(r,m)?m:null;
 }
 if(p.action==='seed'){
  if(!Array.isArray(p.items)||!p.items.length||p.items.length>80)return invalid();
  const seen=new Set(),writes=[];
  for(const x of p.items){
   const r=list.find(v=>v.sku===x?.sku);
   if(!r||seen.has(r.sku)||map.has('market:'+r.sku))return invalid();
   const m=observation(r,x,now);
   if(!m)return invalid();
   seen.add(r.sku);
   writes.push({...m,version:crypto.randomUUID(),changed:new Date(now).toISOString()});
  }
  // One atomic import. A concurrent seed cannot overwrite a reviewed observation.
  const payload=JSON.stringify(writes);
  if(payload.length>90000)return invalid();
  const applied=p.apply===true?(await db.prepare(`INSERT INTO catalog_edits(source_id,data,changed_at)
   SELECT 'market:'||json_extract(value,'$.sku'),value,json_extract(value,'$.changed') FROM json_each(?)
   WHERE NOT EXISTS (SELECT 1 FROM catalog_edits WHERE source_id IN (
    SELECT 'market:'||json_extract(value,'$.sku') FROM json_each(?)))`).bind(payload,payload).run()).meta.changes:0;
  return json({count:writes.length,applied});
 }
 if(p.action==='tick'){
  const due=list.find(({market:m})=>m&&!m.ignored&&shop(m.url)&&
    (!m.at||now-Date.parse(m.at)>=(m.weekly?7:30)*day)&&(!m.attempt||now-m.attempt>=day));
  if(!due)return indexStep(db,list.filter(r=>!map.has('market:'+r.sku)||r.market),map.get('market-index'),now,p.retry===true);
  const m=due.market;
  const data=await refresh(m,now);
  await save(db,'market:'+m.sku,m,data,now).run();
  return json({count:1,error:data.error||false,done:false});
 }
 const r=list.find(v=>v.sku===p.sku),m=r?.market;
 if(!m||m.version!==p.version)return invalid();
 let data;
 if(p.action==='rollback'&&m.previous)data=m.previous;
 else if(p.action==='weekly')data={...m,weekly:!m.weekly};
 else if(p.action==='ignore')data={...m,ignored:!m.ignored};
 else if(p.action==='verified'&&m.conflict&&!m.error&&p.checked===true)data={...m,conflict:false,verifiedAt:new Date(now).toISOString()};
 else if(p.action==='refresh'&&shop(m.url)&&!m.ignored&&!(now-m.attempt<60000))data=await refresh(m,now);
 else return invalid();
 const result=await save(db,'market:'+r.sku,m,data,now).run();
 return result.meta.changes?json({ok:true,error:data.error||false}):invalid();
}
