// The approved vocabulary is stored only in CRM.
export function parseParts(text){
 if(typeof text!=='string'||!text.trim()||text.length>60000)throw Error('Bad format');
 const seen=new Set();
 const label=s=>s&&s.length<=95&&!/[<>:@+\\\u0000-\u001f]|\d{6,}/u.test(s);
 const code=s=>/^[A-Z0-9][A-Z0-9./-]{4,28}$/.test(s)&&/\d/.test(s)&&!/^0\d{9}$|^380\d{9}$|^[A-Z0-9]{17}$/.test(s);
 return text.trim().split(/\r?\n/).map((line,rank)=>{
   const [car,sku,group,ru,uk,alias,invoiceOrder,extra]=line.split('|').map(x=>x.trim());
   if(!label(car)||!label(ru)||!label(uk)||!code(sku)||alias&&!code(alias)||invoiceOrder!==undefined&&!/^O-\d{6,9}$/.test(invoiceOrder)||extra!==undefined||
     !['light','wheel','body','service','electric','glass','other'].includes(group)||seen.has(sku))throw Error('Invalid line '+(rank+1));
   seen.add(sku);
   return {car,sku,group,ru,uk,alias,rank,...(invoiceOrder?{invoiceOrder}:{})};
 });
}
export const readParts=async db=>JSON.parse((await db.prepare("SELECT data FROM catalog_edits WHERE source_id='approved-parts'").all()).results[0]?.data||'[]');
const normalize=s=>String(s||'').normalize('NFKC').toUpperCase();
export function enrich(rows,reviewedParts=[]){
 const bySku=new Map(reviewedParts.map(p=>[p.sku,p]));
 return rows.flatMap(x=>{
   if(!x.id.startsWith('o:'))return [x];
   const body=normalize(x.title);
   const text=body+' '+normalize(x.noteCodes).split('\n').map(v=>v.match(/АРТИКУЛ:\s*([A-Z0-9-]+)/)?.[1]||'').join(' ');
   const parts=x.sku?[bySku.get(normalize(x.sku))].filter(p=>p&&!p.invoiceOrder):reviewedParts.filter(p=>{
     if(p.invoiceOrder)return p.invoiceOrder===x.order_number&&x.bought&&x.id==='o:'+x.order_id;
     const ix=text.indexOf(p.sku);
     if(ix<0)return false;
     if(ix&&!/[^A-Z0-9]/.test(text[ix-1]))return false;
     const suffix=text.slice(ix+p.sku.length);
     return !/^[A-Z0-9]/.test(suffix)||(p.alias&&suffix.startsWith(p.alias));
   });
   if(!parts.length){
     if(x.sku)return [x];
     // Isolated references without a verified application remain private.
     const refs=new Set(body.match(/\b(?:\d{8}-\d{2}|[A-Z]\d{2}[A-Z]\d{6,10}|[A-Z]{2,6}-\d{7}[A-Z0-9-]*|[A-Z]\d[A-Z]\d{6}[A-Z]|[A-Z]\d{10}[A-Z]{2})\b/g)||[]);
     return [refs.size===1?{...x,sku:[...refs][0],notes:1}:x];
   }
   return parts.map(part=>{
     const id=x.sku||parts.length===1&&!part.invoiceOrder?x.id:x.id+':'+part.sku;
     const money=body.split(part.sku)[1]?.match(/^ — 1 ШТ\. — ([\d ]+) ¥/);
     return {...x,id,sku:part.sku,car:part.car,title:part.uk,reviewed:part,
       cost:money?Number(money[1].replaceAll(' ','')):x.cost};
   });
 });
}
export function historicalCard(row){
 const p=row.reviewed;
 if(!p||row.state!=='listed')return null;
 return {car:p.car,sku:p.sku,title:p.ru,uk:p.uk,group:p.group,alias:p.alias,rank:p.rank,
   ...(row.edit?.photo?.sku===p.sku&&row.edit.photo.car===p.car?{photo:row.edit.photo.id}:{}),
   ...(row.priceChecked&&row.pair?row.pair:{})};
}
