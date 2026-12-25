import {json,readPayload,text} from "../../_lib/http.js";
import {auditActor,recordAuditEvent} from "../../_lib/audit-log.js";
import {dashboard,historyCounts,room,sendRoom,preview,ensureHub,markRead} from "../../_lib/supplier-hub.js";

export async function onRequestGet({env,request}){
  await ensureHub(env);
  const q=new URL(request.url).searchParams;
  if(q.get("id")){
    const s=await env.DB.prepare("SELECT id,display_name,dashboard_access_token FROM suppliers WHERE id=?").bind(q.get("id")).first();
    if(!s)return json({error:"Поставщик не найден"},{status:404});
    if(q.get("tab")==="history"){
      const page=await dashboard(env,s,q);
      for(const row of page.requests)delete row.access_token;
      return json(page);
    }
    return json({...await room(env,s,"manager",q.get("before")),link:"/supplier/dashboard/"+s.dashboard_access_token+"?lang=zh"});
  }
  const {results}=await env.DB.prepare(`SELECT s.id,s.display_name,
    (SELECT COUNT(*) FROM supplier_room m WHERE m.supplier_id=s.id AND sender='supplier' AND m.created_at>
    COALESCE((SELECT seen FROM supplier_reads WHERE supplier_id=s.id AND thread='' AND reader='manager'),'')) AS unread
    FROM suppliers s ORDER BY unread DESC,s.display_name`).all();
  return json({suppliers:results,counts:await historyCounts(env)});
}
export async function onRequestPost({env,request}){
  const p=await readPayload(request);
  if(p.action==="preview")return json(await preview(env,p));
  await ensureHub(env);
  const actor=auditActor(request,env);
  const s=await env.DB.prepare("SELECT id,display_name FROM suppliers WHERE id=?").bind(text(p.id)).first();
  if(!s)return json({error:"Поставщик не найден"},{status:404});
  const r=p.thread?await env.DB.prepare("SELECT * FROM supplier_requests WHERE id=? AND supplier_id=?").bind(p.thread,s.id).first():null;
  if(p.thread&&!r)return json({error:"Запрос не найден"},{status:404});
  if(p.action==="handled"&&r){
    await markRead(env,s.id,r.id,"handled",p.seen);
    await recordAuditEvent(env,{actor:auditActor(request,env),action:'supplier_request.handled',entity_type:'supplier_request',entity_id:r.id});
    return json({ok:true});
  }
  if(p.action==="read"){
    await markRead(env,s.id,r?.id||"","manager",p.seen);
    return json({ok:true});
  }
  if(p.action==="message")await sendRoom(env,s,"manager",p);
  else if(p.action==="rotate"){
    await env.DB.batch([
      env.DB.prepare("UPDATE suppliers SET dashboard_access_token=lower(hex(randomblob(32))),updated_at=? WHERE id=?").bind(new Date().toISOString(),s.id),
      env.DB.prepare("UPDATE supplier_requests SET access_token=lower(hex(randomblob(32))) WHERE supplier_id=?").bind(s.id)
    ]);
  }else if(p.action==="sent"&&r){
    await env.DB.prepare("UPDATE supplier_requests SET sent_at=? WHERE id=? AND COALESCE(sent_at,'')=''").bind(new Date().toISOString(),r.id).run();
  }else if(r&&r.status==="no_stock"&&["refund","replacement"].includes(p.action)&&text(p.note)){
    await env.DB.prepare(`INSERT INTO supplier_followup(request_id,resolution,resolved_at,resolved_by) VALUES(?,?,?,?)
      ON CONFLICT(request_id) DO UPDATE SET resolution=excluded.resolution,resolved_by=excluded.resolved_by,resolved_at=excluded.resolved_at`)
      .bind(r.id,p.action+" · "+text(p.note).slice(0,500),new Date().toISOString(),actor).run();
  }else return json({error:"Недопустимое действие"},{status:400});
  await recordAuditEvent(env,{actor,action:"supplier."+p.action,entity_type:"supplier",entity_id:s.id,entity_label:s.display_name,details:{request:r?.public_number||"",note:text(p.note).slice(0,500)}});
  return json({ok:true});
}
