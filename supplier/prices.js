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
