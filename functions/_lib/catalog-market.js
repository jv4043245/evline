// Private observations. A retail reference can veto an automatic price, never supply one.
const day=86400000;
export const shop=url=>/^https:\/\/mahina\.in\.ua\/(?:ua\/)?catalog\/[a-z0-9_-]+\/[a-z0-9_-]+\/$/i.test(url);
export function same(r,m){
 return !!m&&r.car===m.car&&r.sku===m.sku&&r.title===m.title&&(r.reviewed?.alias||'')===m.alias;
}
export function current(m,now=Date.now()){
 return !!m?.price&&!m.ignored&&!m.error&&Date.parse(m.at)<=now&&now-Date.parse(m.at)<(m.weekly?7:30)*day;
}
export function compare(r,m,now=Date.now()){
 if(!current(m,now)||m.currency!=='UAH'||m.status==='out'||!r.pair?.uah||!r.priceChecked)return null;
 return 100*(r.pair.uah-m.price)/m.price;
}
export function guard(rows,map,admin,now=Date.now()){
 for(const r of rows){
  if(r.state!=='listed'||!r.reviewed)continue;
  const m=map.get('market:'+r.sku);
  if(!same(r,m))continue;
  const delta=compare(r,m,now);
  const hold=m.conflict||m.error==='identity'||(delta!==null&&Math.abs(delta)>20);
  if(admin)r.market={...m,automatic:shop(m.url),current:current(m,now),delta,hold:!!hold};
  // Never overwrite a manager's explicit price or any underlying CRM field.
  if(hold&&r.origin==='quote'){r.priceChecked=false;r.checkPrice=true}
 }
}
export function discover(xml,parts){
 const found=new Map(),codes=new Map();
 for(const p of parts)for(const id of [p.sku,p.alias].filter(Boolean)){
  const key=id.toLowerCase().replace(/[^a-z0-9]/g,'_');
  codes.set(key,codes.has(key)&&codes.get(key)!==p.sku?null:p.sku);
 }
 // URL suffix is a lead only. The actual item must still match structured product fields.
 for(const [,url,slug] of xml.matchAll(/<loc>(https:\/\/mahina\.in\.ua\/catalog\/[\w-]+\/([\w-]+)\/)<\/loc>/g)){
  const pieces=slug.split('_').slice(-8);
  while(pieces.length){
   const sku=codes.get(pieces.join('_'));
   if(sku){found.set(sku,found.has(sku)?null:url);break}
   pieces.shift();
  }
 }
 return [...found].filter(([,v])=>v);
}
function dataError(){throw Error('identity')}
export function product(html,m){
 const items=[];
 for(const [,block] of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
  if(block.length>100000)continue;
  try{const p=JSON.parse(block);if(p['@type']==='Product')items.push(p)}catch{}
 }
 if(items.length!==1)dataError();
 const p=items[0],o=p.offers;
 const fields=(p.additionalProperty||[]).filter(x=>/^(Кросс?номер|Артикул)$/i.test(x.name)).map(x=>x.value);
 const ids=[p.sku,p.mpn,...fields].filter(Boolean).map(v=>String(v).trim().toUpperCase());
 if(!ids.includes(m.sku)&&!(m.alias&&ids.includes(m.alias)))dataError();
 if(m.vendorSku&&p.sku!==m.vendorSku||m.vendorTitle&&m.vendorTitle!==p.name)dataError();
 if(!p.name||p.name.length>300||!p.sku||p.sku.length>80||o?.priceCurrency!=='UAH'||!(+o.price>0&&+o.price<=10000000))dataError();
 if(o.url&&o.url!==m.url)dataError();
 const text=html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]*>|&nbsp;|&#160;/g,' ').replace(/\s+/g,' ');
 const visible=text.match(/(Поставка \d{1,3} (?:днів|дней|день|дня|дні)|В наявності|В наличии|Нет в наличии|Немає в наявності)\s*([\d ]+)\s*грн/i);
 if(!visible||Number(visible[2].replaceAll(' ',''))!==+o.price)throw Error('unavailable');
 const status=/^(Нет|Немає)/i.test(visible[1])?'out':/^В /i.test(visible[1])?'stock':'order';
 return {vendorSku:p.sku,vendorTitle:p.name,price:+o.price,currency:'UAH',status,
  delivery:status==='order'?visible[1].match(/\d+/)[0]:'',photo:!!p.image?.length};
}
export async function readPage(url,limit=2000000){
 const res=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(11000),headers:{Accept:'text/html, application/xhtml+xml, application/xml','Accept-Language':'uk-UA,uk;q=0.9,ru;q=0.7','User-Agent':'EVLineMarketResearch/2.0 (+https://evline.com.ua/)'}});
 if(!res.ok){await res.body?.cancel();throw Error('http'+res.status)}
 if(!res.body||Number(res.headers.get('content-length'))>limit)throw Error('size');
 const reader=res.body.getReader(),decoder=new TextDecoder();
 let data='',n=0;
 while(true){
  const {done,value}=await reader.read();
  if(done)break;
  n+=value.byteLength;
  if(n>limit){await reader.cancel();throw Error('size')}
  data+=decoder.decode(value,{stream:true});
 }
 return data+decoder.decode();
}
