import { adminUser, unauthorized } from '../../_lib/auth.js';
import { json } from '../../_lib/http.js';
import { boundedBytes } from '../../_lib/supplier-documents-telegram.js';
import { catalogInput, catalogSchema, publication, publishedParts } from '../../_lib/lanheng-catalog.js';
import { discoverPart } from '../../_lib/lanheng-discovery.js';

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
  const bytes = await boundedBytes(new Response(request.body,{headers:{'content-length':request.headers.get('content-length') || '0'}}),8192);
  let payload;
  try { payload = JSON.parse(new TextDecoder().decode(bytes)); } catch { return json({error:'Некоректні дані.'},{status:400}); }
  if (!payload || Array.isArray(payload) || typeof payload !== 'object') return json({error:'Некоректні дані.'},{status:400});
  if (action === 'suggest') return json(await discoverPart(env,catalogInput(payload)));
  if (action === 'publish') {
    if (!requestId.test(payload.requestId || '')) return json({error:'Некоректний номер запиту.'},{status:400});
    const id = 'lh-crm-' + payload.requestId;
    const part = publication(payload,id);
    await env.DB.prepare(catalogSchema).run();
    const value = JSON.stringify(part);
    await env.DB.prepare('INSERT OR IGNORE INTO lanheng_catalog_entries(id,payload,actor) VALUES(?,?,?)').bind(id,value,user.id).run();
    const stored = await env.DB.prepare('SELECT payload,hidden FROM lanheng_catalog_entries WHERE id=?').bind(id).first();
    if (stored?.payload !== value || stored.hidden) return json({error:'Цей запит уже використано. Почніть нову картку.'},{status:409});
    return json({part},{status:201});
  }
  if (action === 'hide') {
    if (!productId.test(payload.id || '')) return json({error:'Некоректний ідентифікатор.'},{status:400});
    await env.DB.prepare(catalogSchema).run();
    await env.DB.prepare('UPDATE lanheng_catalog_entries SET hidden=1 WHERE id=?').bind(payload.id).run();
    return json({ok:true});
  }
  return json({error:'Невідома дія.'},{status:400});
}
