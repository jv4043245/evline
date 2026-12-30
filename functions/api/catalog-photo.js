import {catalog} from '../_lib/order-catalog.js';
export async function onRequestGet({env,request}){
 const id=new URL(request.url).searchParams.get('id');
 const missing=()=>new Response(null,{status:404});
 if(!/^[a-f0-9-]{36}$/.test(id||''))return missing();
 const exists=await env.DB.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='catalog_photos'").first();
 if(!exists)return missing();
 const row=await env.DB.prepare('SELECT jpeg FROM catalog_photos WHERE id=?').bind(id).first();
 if(!row||!(await catalog(env.DB,false,true)).items.some(x=>x.photo===id))return missing();
 const bin=atob(row.jpeg.split(',')[1]),bytes=new Uint8Array(bin.length);
 for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
 return new Response(bytes,{headers:{'Content-Type':'image/jpeg','X-Content-Type-Options':'nosniff','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; sandbox"}});
}
