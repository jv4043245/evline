// Display only. All writes and totals use the original currency.
let rates,until=0,pending;
export async function prepareCash(fetchRates){
  if(Date.now()<until)return;
  if(!pending)pending=(async()=>{
    let timer;
    try{
      const data=await Promise.race([fetchRates(),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),4000)})]);
      rates=data?.cny?.rate>0&&data?.usd?.rate>data.cny.rate&&data.cny.date===data.usd.date?data:null;
    }catch{rates=null}
    finally{clearTimeout(timer);until=Date.now()+(rates&&!rates.previous?600000:60000)}
  })().finally(()=>{pending=null});
  return pending;
}
export const cashInfo=()=>rates;
export const usdPerYuan=()=>rates?rates.cny.rate/rates.usd.rate:0;
export const fixed=n=>(Math.round(n*100+Math.abs(n)*100*Number.EPSILON)/100).toFixed(2);
export function pair(value,currency='CNY'){
  const n=Number(value||0),c=currency||'CNY';
  if(!Number.isFinite(n))return '—';
  const base=fixed(n);
  if(!rates||!['CNY','USD','UAH'].includes(c))return c==='CNY'?'¥ '+base:c==='USD'?'$'+base:c==='UAH'?base+' ₴':base+' '+c;
  if(c==='USD')return '≈¥ '+fixed(n/usdPerYuan())+' / $'+base;
  if(c==='UAH')return '≈¥ '+fixed(n/rates.cny.rate)+' / ≈$'+fixed(n/rates.usd.rate)+' · '+base+' ₴';
  return '¥ '+base+' / ≈$'+fixed(n*usdPerYuan());
}

// Display-only annotations for free text. Preserve the original punctuation and
// never infer a currency from an unlabelled quantity, phone, SKU or tracking ID.
const currency=String.raw`(?:美元|美金|人民币元?|元人民币|块钱|元|юан(?:ей|ів|ями|ях|ем|я|и|ь|ю|і)?|доллар(?:ов|а|ы|ах|ів)?(?:[ ]+США)?|долл\.?|долар(?:ів|а|и)?(?:[ ]+США)?|dollars?|yuan|rmb|cny|usd|us\$|[¥$])`;
const figure=String.raw`(?:\d{1,3}(?:[ ,.\u00a0\u202f]\d{3}){1,3}|\d{1,10})(?:[.,]\d{1,2})?`;
const moneyPattern=new RegExp(`(${currency})[ \\t]*?(${figure})|(${figure})[ \\t]*(${currency})`,'giu');
const letters=/[a-zа-яёіїє_]/iu;
function findPrices(text){
  const tokens=[];
  // Full-width characters occupy one UTF-16 unit each, so indices remain valid.
  const normalized=text.replace(/[０-９．＄]/g,c=>String.fromCharCode(c.charCodeAt(0)-65248)).replace(/￥/g,'¥');
  for(const match of normalized.matchAll(moneyPattern)){
    const start=match.index;
    let end=start+match[0].length;
    const left=normalized.slice(0,start),right=normalized.slice(end);
    const unit=match[1]||match[4],amount=match[2]||match[3];
    if(letters.test(left.slice(-1))||/\d$/.test(left)||/https?:\/\/\S*$/i.test(left))continue;
    if(match[1]&&(/^(?:\d|[.,]\d|[a-zа-яё_])/i.test(right)||unit==='元'))continue;
    if(match[4]&&(letters.test(right[0]||'')||/^\d/.test(right)||/\d[.,]$/.test(left)))continue;
    if(/(?:日元|JPY|HKD|CAD|AUD|SGD|NZD|港币|港元|澳元|加元)\s*$/i.test(left)||/^\s*(?:JPY|日元|港元|澳元|加元)/i.test(right))continue;
    const value=Number(amount.replace(/[ ,.\u00a0\u202f](?=\d{3}(?!\d))/g,'').replace(',','.'));
    if(!Number.isFinite(value)||value<=0)continue;
    const usd=/^(?:美|дол|doll|usd|us\$|\$)/iu.test(unit);
    if(match[1]){
      const suffix=right.match(usd?/^(?:美元|美金|USD\b)/i:/^(?:元人民币|元|人民币|CNY\b|RMB\b)/i);
      if(suffix)end+=suffix[0].length;
    }
    const prev=tokens.at(-1);
    const token={start,end,value,usd,raw:text.slice(start,end)};
    if(prev&&prev.usd!==usd&&/^[ \t]*(?:[\/=≈~／]|[(（])[ \t]*(?:[≈~(（][ \t]*)*$/.test(text.slice(prev.end,start))){
      prev.paired=token.paired=true;
    }
    tokens.push(token);
  }
  return tokens;
}
export function chatPrices(text,original=''){
  const raw=String(text||''),rate=usdPerYuan();
  if(!rate)return raw;
  const matches=findPrices(raw);
  const annotation=t=>' (≈'+(t.usd?'¥'+fixed(t.value/rate):'$'+fixed(t.value*rate))+')';
  let result='',offset=0;
  for(const token of matches){
    result+=raw.slice(offset,token.end);
    if(!token.paired)result+=annotation(token);
    offset=token.end;
  }
  result+=raw.slice(offset);
  // If translation omitted the currency, include the labelled original separately.
  if(original&&original!==text){
    const missing=findPrices(String(original)).filter(t=>!t.paired&&!matches.some(m=>m.usd===t.usd&&m.value===t.value));
    if(missing.length)result+='\n'+missing.map(t=>t.raw+annotation(t)).join(' · ');
  }
  return result;
}
export const rateKey=()=>rates?[rates.cny.date,rates.cny.time,rates.usd.time,usdPerYuan(),!!rates.previous].join('|'):'';
