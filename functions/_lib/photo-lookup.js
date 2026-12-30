const sites=new Set(('evsupplychina.com www.gnsgo.com senvelo.com connectdrive.al www.leoev.cn evzone.com.ua ru.evparto.com evparto.com innodrivecr.com www.motortec.com.cn evparts.az www.evcrate.com www.ebay.de carsapp.net kalininauto.ru zeekrspb.ru kitzapchasti.ru').split(' '));
const images=new Set([...sites,'cdn.evsupplychina.com','cdn.connectdrive.al']);
function valid(url,hosts){
 try{const u=new URL(url);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&hosts.has(u.hostname)}catch{return false}
}
const code=s=>String(s||'').toUpperCase().replace(/[ -]/g,'');
const key=(car,sku)=>String(car||'').trim().split(/\s/)[0].toUpperCase()+':'+code(sku);
function group(list){
 if(!Array.isArray(list)||!list.length||list.length>50000)throw Error('size');
 const map=new Map();
 for(const r of list){
  if(!Array.isArray(r)||r.length!==8||r.some(s=>typeof s!=='string'||s.length>600))throw Error('format');
  const [brand,sku,model,url,img,kind]=r;
  if(!brand||!model||!code(sku)||!valid(url,sites)||img&&!valid(img,images)||!['index','cross','exact','hold','lead'].includes(kind))throw Error('fields');
  const k=key(brand,sku);
  if(!map.has(k))map.set(k,[]);
  map.get(k).push(r);
 }
 return map;
}
export async function replaceLookup(db,list,date){
 if(!/^20\d\d-\d\d-\d\d$/.test(date))throw Error('date');
 const map=group(list),chunks=[];
 let chunk=[],size=0;
 for(const [k,v] of map){
  const row=JSON.stringify([k,v]),len=new TextEncoder().encode(row).length;
  if(len>250000)throw Error('group');
  if(size+len>250000){chunks.push('['+chunk.join(',')+']');chunk=[];size=0}
  chunk.push(row);size+=len+1;
 }
 chunks.push('['+chunk.join(',')+']');
 if(chunks.length>60)throw Error('limit');
 await db.prepare('CREATE TABLE IF NOT EXISTS catalog_photo_lookup (id TEXT PRIMARY KEY, data TEXT NOT NULL, stamp TEXT NOT NULL)').run();
 // Replace this auxiliary snapshot atomically, never write orders or storefront edits.
 await db.batch([db.prepare('DELETE FROM catalog_photo_lookup'),...chunks.map(c=>db.prepare(
  "INSERT INTO catalog_photo_lookup SELECT json_extract(value,'$[0]'),json_extract(value,'$[1]'),? FROM json_each(?)"
 ).bind(date,c))]);
 return map.size;
}
export async function attachLookup(db,result){
 const keys=x=>[x.sku,x.reviewed?.alias].filter(Boolean).map(s=>key(x.car,s));
 const ids=[...new Set(result.rows.flatMap(keys))];
 if(!ids.length)return result;
 try{
  const hits=await db.prepare('SELECT id,data,stamp FROM catalog_photo_lookup WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(ids)).all();
  const map=new Map(hits.results.map(r=>[r.id,JSON.parse(r.data)]));
  result.photoDate=hits.results[0]?.stamp;
  for(const x of result.rows){
   const seen=new Set(),matches=[];
   for(const k of keys(x))for(const r of map.get(k)||[]){
    if(seen.has(r[3]))continue;
    seen.add(r[3]);matches.push(r);
   }
   if(matches.length)x.references=matches;
  }
 }catch{result.photoUnavailable=true}
 return result;
}
