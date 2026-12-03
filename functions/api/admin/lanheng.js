import { adminUser, unauthorized } from '../../_lib/auth.js';
import { json } from '../../_lib/http.js';
import { boundedBytes } from '../../_lib/supplier-documents-telegram.js';
import { catalogInput, catalogSchema, publication, publishedParts } from '../../_lib/lanheng-catalog.js';
import { discoverPart } from '../../_lib/lanheng-discovery.js';
import { photoSchema, prepareListingPhoto, storePhoto } from '../../_lib/lanheng-photos.js';

const requestId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const productId = /^lh-crm-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

export async function onRequest({request,env}) {
  const user = adminUser(request,env);
  if (!user) return unauthorized();
  if (!['andrii','owner'].includes(user.id)) return json({error:'Цей розділ доступний Андрію та власнику.'},{status:403});
  const { action } = Object.fromEntries(new URL(request.url).searchParams);
  if (request.method === 'GET') return json({ parts:(await publishedParts(env.DB)).slice(-40).reverse() });
  if (request.method !== 'POST') return json({error:'Method not allowed'},{status:405,headers:{allow:'GET, POST'}});
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') || '')) {
    return json({error:'Очікується JSON.'},{status:415});
  }
  if (!request.body) return json({error:'Некоректні дані.'},{status:400});
  const maxBytes=['publish','photo'].includes(action)?1_160_000:8192;
  const bytes = await boundedBytes(new Response(request.body,{headers:{'content-length':request.headers.get('content-length') || '0'}}),maxBytes);
  let payload;
  try { payload = JSON.parse(new TextDecoder().decode(bytes)); } catch { return json({error:'Некоректні дані.'},{status:400}); }
  if (!payload || Array.isArray(payload) || typeof payload !== 'object') return json({error:'Некоректні дані.'},{status:400});
  if (action === 'suggest') return json(await discoverPart(env,catalogInput(payload),payload));
  if (action === 'publish') {
    if (!requestId.test(payload.requestId || '')) return json({error:'Некоректний номер запиту.'},{status:400});
    const id = 'lh-crm-' + payload.requestId;
    const part = publication(payload,id);
    const photo=await prepareListingPhoto(payload.photoChoice,payload.requestId);
    if(photo) part.media=photo.media;
    await env.DB.prepare(catalogSchema).run();
    const value = JSON.stringify(part);
    const write=env.DB.prepare('INSERT OR IGNORE INTO lanheng_catalog_entries(id,payload,actor) VALUES(?,?,?)').bind(id,value,user.id);
    if(photo) {
      await env.DB.prepare(photoSchema).run();
      await env.DB.batch([write,storePhoto(env.DB,id,value,photo)]);
    } else await write.run();
    const stored = await env.DB.prepare('SELECT payload,hidden FROM lanheng_catalog_entries WHERE id=?').bind(id).first();
    if (stored?.payload !== value || stored.hidden) return json({error:'Цей запит уже використано. Почніть нову картку.'},{status:409});
    return json({part},{status:201});
  }
  if(action==='photo') {
    const id=payload.id;
    if (!productId.test(id || '') || !requestId.test(payload.requestId || '')) return json({error:'Некоректний ідентифікатор.'},{status:400});
    await env.DB.prepare(catalogSchema).run();
    const stored=await env.DB.prepare('SELECT payload,hidden FROM lanheng_catalog_entries WHERE id=?').bind(id).first();
    if(!stored||stored.hidden) return json({error:'Картку не знайдено.'},{status:404});
    const part=JSON.parse(stored.payload);
    const photo=await prepareListingPhoto(payload.photoChoice,payload.requestId);
    part.media=photo?.media || null;
    delete part.photo;
    const value=JSON.stringify(part);
    await env.DB.prepare(photoSchema).run();
    const write=env.DB.prepare('UPDATE lanheng_catalog_entries SET payload=? WHERE id=? AND hidden=0 AND payload=?').bind(value,id,stored.payload);
    const removeOld=env.DB.prepare(`DELETE FROM lanheng_catalog_photos WHERE part_id=? AND id!=?
      AND EXISTS(SELECT 1 FROM lanheng_catalog_entries WHERE id=? AND payload=? AND hidden=0)`).bind(id,photo?.media.asset || '',id,value);
    const changed=await env.DB.batch([write,...(photo?[storePhoto(env.DB,id,value,photo)]:[]),removeOld]);
    if(!changed[0].meta?.changes) return json({error:'Картку вже змінено. Оновіть сторінку.'},{status:409});
    return json({part});
  }
  if (action === 'hide') {
    if (!productId.test(payload.id || '')) return json({error:'Некоректний ідентифікатор.'},{status:400});
    await env.DB.prepare(catalogSchema).run();
    await env.DB.prepare('UPDATE lanheng_catalog_entries SET hidden=1 WHERE id=?').bind(payload.id).run();
    return json({ok:true});
  }
  return json({error:'Невідома дія.'},{status:400});
}
