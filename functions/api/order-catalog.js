import {catalog} from '../_lib/order-catalog.js';
import {json} from '../_lib/http.js';
import {published} from '../_lib/catalog-backup.js';

// Only the anonymous storefront may use these keys. No request headers or query parameters.
const bootstrapEnd=Date.parse('2026-12-31T23:59:59Z');
const reset=Date.parse('2026-12-31T00:00:00Z');
const safeItems=items=>items.map(({car,sku,title,uk,alias,group})=>({car,sku,title,uk,alias,group}));
const headers={'cache-control':'public, max-age=60, s-maxage=120'};
async function get(store,key){
 try{return await store?.match(key)}catch{return null}
}
async function put(store,key,data,age){
 try{await store?.put(key,json(data,{headers:{'cache-control':'public, max-age='+age}}))}catch{/* caching is optional */}
}
export async function serveCatalog(context,read,store,now){
 const url=new URL(context.request.url);
 const key=url.origin+'/api/order-catalog?view=public-v1';
 const backup=key+'-snapshot';
 const cached=await get(store,key);
 if(cached)return new Response(cached.body,{headers:{...headers,'content-type':'application/json; charset=utf-8'}});
 if(now>=reset){
  try{
   const data=await read();
   if(!Array.isArray(data.items))throw Error();
   await Promise.all([put(store,key,data,600),put(store,backup,safeItems(data.items),86400)]);
   return json(data,{headers});
  }catch(err){
   console.error('catalog read failed',/daily row read limit/i.test(String(err))?'read limit':'unavailable');
  }
 }
 // Never serve an old price, image or availability claim on a failed refresh.
 let items=now<bootstrapEnd?published:null;
 try{
  const previous=await get(store,backup);
  if(previous)items=safeItems(await previous.json());
 }catch{}
 if(!items)return json({error:'catalog unavailable'},{status:503});
 const data={items,rate:null,date:'',fallback:true};
 await put(store,key,data,120);
 return json(data,{headers});
}
export function onRequestGet(context){
 return serveCatalog(context,()=>catalog(context.env.DB),globalThis.caches?.default,Date.now());
}
