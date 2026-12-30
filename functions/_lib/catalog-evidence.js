// Pure read path. Never call a portal handler (it can acknowledge a message).
const N=s=>String(s||'').normalize('NFKC').toUpperCase().trim();
const token=/[A-Z0-9]+(?:[./-][A-Z0-9]+)*/g;
export const fresh=(stamp,now=Date.now())=>{
 const age=now-Date.parse(stamp);
 return age>=0&&age<30*86400000;
};
export function matcher(parts){
 const map=new Map();
 for(const p of parts)for(const code of [p.sku,p.alias].filter(Boolean)){
   const key=N(code);
   map.set(key,map.has(key)&&map.get(key)!==p.sku?null:p.sku);
 }
 return text=>[...new Set((N(text).match(token)||[]).map(v=>map.get(v)).filter(Boolean))];
}
// Text and OCR are suggestions only. Never infer a unit price from a payment.
export function extract(text,match){
 const out=[];
 for(const line of N(text).slice(0,30000).split(/\r?\n/)){
   const hits=match(line);
   if(!hits.length)continue;
   let value;
   const marked=[...line.matchAll(/(?:单价|單價|ЗА ШТ\.?|ЦІНА ЗА ОДИНИЦЮ|UNIT PRICE)\s*[:=]?\s*(?:CNY|RMB|¥|元)?\s*(\d{1,7}(?:[.,]\d{1,2})?)(?=\s*(?:元|¥|CNY|RMB|$))|(\d{1,7}(?:[.,]\d{1,2})?)\s*(?:¥|元|CNY|RMB)\s*\/\s*(?:件|个|ШТ|PC)/gu)];
   const bad=/运费|包装|合计|总价|不含税|美元|USD|\$|套|一对|缺货|无货|ИТОГО|ДОСТАВ|СУММА|КОМПЛЕКТ|TOTAL|EUR/i.test(line);
   if(hits.length===1&&!bad&&marked.length===1&&/¥|元|\bCNY\b|\bRMB\b/.test(line))
     value=Number((marked[0][1]||marked[0][2]).replace(',','.'));
   for(const sku of hits)out.push({sku,...(value>0?{unit:value}:{})});
 }
 return out;
}
export const messagesSQL=`SELECT 'part' AS kind,e.created_at AS stamp,e.supplier_id AS sid,e.order_id AS oid,e.comment_cn AS body
 FROM supplier_tracking_events e JOIN supplier_requests r ON r.id=e.supplier_request_id AND r.supplier_id=e.supplier_id
 WHERE e.status='quoted' AND r.public_number NOT LIKE 'SR-QA-%' AND length(e.comment_cn)>0
 UNION ALL SELECT 'tg',m.created_at,m.supplier_id,m.order_id,coalesce(nullif(m.text_cn,''),m.text_ru)
 FROM supplier_telegram_messages m JOIN supplier_requests r ON r.id=m.supplier_request_id
 WHERE m.direction='supplier_to_manager' AND r.public_number NOT LIKE 'SR-QA-%'
 UNION ALL SELECT 'room',created_at,supplier_id,NULL,coalesce(nullif(cn,''),ru) FROM supplier_room WHERE sender='supplier'
 ORDER BY stamp DESC LIMIT 4000`;
export const candidate=sku=>/^(?=.{6,28}$)(?=.*\d)[A-Z0-9]+(?:[./-][A-Z0-9]+)*$/.test(sku)&&!/^[A-Z0-9]{17}$|^0\d{9}$|^\d{11,}$|^380\d{9}$|^20\d\d[./-]\d\d[./-]\d\d$/.test(sku);
export function addMessages(rows,parts,messages){
 const match=matcher(parts),seen=new Set();
 const index=new Map(),incoming=new Map();
 for(const r of rows)if(r.sku){
  const k=N(r.sku);
  if(!index.has(k))index.set(k,[]);
  index.get(k).push(r);
 }
 for(const m of messages){
  const body=N(m.body);
  for(const m1 of body.matchAll(/(?:零件号|配件号|原厂编号|件号|АРТИКУЛ|OEM|PART NUMBER|SKU)\s*[:：#]?\s*([A-Z0-9./-]+)/g)){
    const sku=m1[1];
    if(candidate(sku)&&!match(sku).length&&!index.has(sku)&&!incoming.has(sku)){
      incoming.set(sku,{sku,date:m.stamp,kind:m.kind});
    }
  }
  for(const code of body.match(token)||[])for(const r of index.get(code)||[])r.mentioned=true;
  for(const f of extract(body,match)){
    const k=[f.sku,m.sid,m.oid,body].join('|');
    if(seen.has(k))continue;
    seen.add(k);
    for(const r of index.get(f.sku)||[]){
      r.mentioned=true;
      if(r.reviewed&&(r.hints?.length||0)<10)(r.hints??=[]).push({...f,kind:m.kind,date:m.stamp});
    }
  }
 }
 return [...incoming.values()];
}
// A historical sale establishes the supplier for a known SKU, never a price.
export const ownershipSQL=`SELECT p.order_id AS oid, min(s.id) AS owner FROM supplier_payments p
 LEFT JOIN supplier_requests r ON r.id=p.supplier_request_id AND r.order_id=p.order_id
 LEFT JOIN suppliers s ON (s.id=r.supplier_id OR
 (coalesce(p.supplier_request_id,'')='' AND coalesce(p.supplier_quote_id,'')=''
 AND lower(trim(p.supplier_name))=lower(trim(s.display_name))
 AND (SELECT count(*) FROM suppliers z WHERE lower(trim(z.display_name))=lower(trim(p.supplier_name)))=1))
 WHERE p.status='paid' AND p.paid_amount>0
 GROUP BY p.order_id HAVING count(*)=count(s.id) AND count(DISTINCT s.id)=1
 AND min(CASE WHEN coalesce(p.supplier_name,'')='' OR lower(trim(p.supplier_name))=lower(trim(s.display_name)) THEN 1 ELSE 0 END)=1`;
export function reconcile(rows,parts,owners,fx,prices,now=Date.now()){
 const match=matcher(parts),byCode=new Map(),owner=new Map(owners.map(x=>[x.oid,x.owner]));
 for(const r of rows)if(r.reviewed&&!byCode.has(r.reviewed.sku))byCode.set(r.reviewed.sku,r);
 for(const q of rows){
  if(!q.id.startsWith('q:'))continue;
  const found=match(q.rawTitle);
  const code=q.rawSku?match(q.rawSku)[0]||N(q.rawSku):found.length===1?found[0]:'';
  const r=byCode.get(code)||byCode.get(q.sku);
  if(!r)continue;
  // Avoid a second listing (including one which would bypass a manager's hide).
  q.linked=true;
  const caption=N(q.rawTitle).replace(code,'').replace(/[()[\]—:,]/g,' ').trim();
  const identified=!caption||[r.reviewed.ru,r.reviewed.uk].map(N).includes(caption);
  const strict=(!q.sku||q.sku===code)&&N(q.car)===N(r.car)&&q.eligible&&!q.invalid&&!q.notes&&q.variant==='original'&&q.state!=='hidden'&&q.cost>0&&
    owner.get(r.oid)===q.sid&&!!q.sid&&N(q.rawCar)===N(r.car)&&
    (!q.rawSku?identified:N(q.rawSku)===code&&found.every(k=>k===code))&&fresh(q.quoted,now);
  (r.offers??=[]).push({strict,unit:q.cost,date:q.quoted,kind:'quote',number:q.number,variant:q.variant,edit:q.edit,itemPrice:q.itemPrice});
 }
 for(const r of byCode.values()){
  const config=r.edit.audit;
  if(config?.sku===r.sku&&config.car===r.car)r.audit=config;
  if(r.state!=='listed')continue;
  const offers=(r.offers||[]).filter(x=>x.strict).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));
  const q=offers[0];
  if(q&&r.offers.some(x=>!x.strict&&Date.parse(x.date)>=Date.parse(q.date))){
    r.checkPrice=true;continue;
  }
  if(!q||r.priceChecked||!r.audit?.auto||r.edit.hide||r.edit.price>0)continue;
  const base=r.audit.cc==='CNY'?r.audit.unit:null;
  if(offers.some(x=>x.unit!==q.unit)||base&&Math.abs(q.unit-base)>base*.20){
    r.checkPrice=true;continue;
  }
  const manual=q.edit.price>0;
  if(manual&&!fresh(q.edit.confirmed||q.edit.contact,now))continue;
  r.pair=manual?prices(q.edit.price,q.edit.cc,fx):q.itemPrice>0?prices(q.itemPrice,'UAH',fx):prices(q.unit*2,'CNY',fx);
  r.priceChecked=!!r.pair;
  r.origin=manual||q.itemPrice>0?'manager':'quote';
  r.asOf=q.date;
 }
}
