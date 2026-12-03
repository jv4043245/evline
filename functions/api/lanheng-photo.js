import { photoIdPattern } from '../_lib/lanheng-photos.js';

export async function onRequest({request,env}) {
  const id=new URL(request.url).searchParams.get('id') || '';
  if(request.method!=='GET'||!photoIdPattern.test(id)) return new Response(null,{status:404});
  let row;
  try {
    row=await env.DB.prepare(`SELECT p.mime,p.body FROM lanheng_catalog_photos p
      JOIN lanheng_catalog_entries e ON e.id=p.part_id
      WHERE p.id=? AND e.hidden=0 AND json_extract(e.payload,'$.media.asset')=p.id`).bind(id).first();
  } catch(error) {
    if(!/no such table: lanheng_catalog_photos/i.test(error.message)) throw error;
  }
  if(!row) return new Response(null,{status:404});
  return new Response(new Uint8Array(row.body),{headers:{
    'Content-Type':row.mime,'Cache-Control':'public, max-age=300','X-Content-Type-Options':'nosniff',
  }});
}
