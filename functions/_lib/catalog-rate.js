import {cashSell} from './cash-rates.js';

export function maximum(html,cc,now=new Date()){
  const cash=cashSell(html,cc,now);
  const [day,month]=cash.date.split('.').map(Number);
  const date=new RegExp('(?:^|\\s)0?'+day+'\\s+'+'(?:'+'января февраля марта апреля мая июня июля августа сентября октября ноября декабря'.split(' ')[month-1]+'|'+'січня лютого березня квітня травня червня липня серпня вересня жовтня листопада грудня'.split(' ')[month-1]+')'+'\\s+\\d{1,2}:\\d\\d');
  const bank=html.split(/<h2[^>]*>Курс [^<]+ в банках (?:Киева|Києва)/i)[1]?.split('</table>')[0]||'';
  const rates=[];
  for(const row of bank.split('</tr>')){
    const cells=Array.from(row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi),m=>m[1].replace(/<[^>]+>/g,' ').trim());
    if(!date.test(cells.at(-1)||''))continue;
    const pair=cells[1]?.match(/^([\d.,]+)\s*\/\s*([\d.,]+)$/);
    if(!pair)continue;
    const [buy,sell]=pair.slice(1).map(s=>Number(s.replace(',','.')));
    if(buy>0&&sell>=buy&&sell<cash.rate*1.3)rates.push(sell);
  }
  if(cc==='USD'&&!rates.length)throw Error('No dated bank rates');
  return {...cash,rate:Math.max(cash.rate,...rates)};
}
let snapshot;
export async function catalogRates(){
  if(snapshot&&Date.now()-snapshot.time<600000)return snapshot;
  try{
    const [usd,cny]=await Promise.all(['USD','CNY'].map(async cc=>{
      const read=async lang=>{
        const r=await fetch('https://minfin.com.ua/'+lang+'currency/kiev/'+cc.toLowerCase()+'/',{signal:AbortSignal.timeout(5000)});
        if(!r.ok)throw Error('HTTP '+r.status);
        return maximum(await r.text(),cc);
      };
      return read('').catch(()=>read('ua/'));
    }));
    if(usd.date!==cny.date||usd.rate<=cny.rate)throw Error();
    snapshot={source:"Minfin",usd:usd.rate,cny:cny.rate,date:usd.date,time:Date.now()};
    return snapshot;
  }catch{
    try{
      const [mono,privat]=await Promise.all(['https://api.monobank.ua/bank/currency','https://api.privatbank.ua/p24api/pubinfo?exchange&coursid=5'].map(async url=>{
        const r=await fetch(url,{signal:AbortSignal.timeout(3500),cf:{cacheTtl:300,cacheEverything:true}});
        if(!r.ok)throw Error();
        return r.json();
      }));
      snapshot=bankRates(mono,privat);
      return snapshot;
    }catch{return {unavailable:true,reason:'Rate temporarily unavailable'}}
  }
}
export function bankRates(mono,privat,now=Date.now()){
 const quote=code=>mono.find(v=>v.currencyCodeA===code&&v.currencyCodeB===980&&v.date*1000<=now+60000&&now-v.date*1000<86400000*4);
 const a=Number(quote(840)?.rateSell),b=Number(privat.find(v=>v.ccy==='USD'&&v.base_ccy==='UAH')?.sale);
 const yuan=quote(156),cny=Number(yuan?.rateSell||yuan?.rateCross);
 if(!(a>0&&b>0&&cny>0&&Math.max(a,b)/Math.min(a,b)<1.15&&a/cny>4&&a/cny<10))throw Error('Invalid bank quotes');
 return {usd:Math.max(a,b),cny,source:'monobank / ПриватБанк',date:new Date(now).toLocaleDateString('de-DE',{timeZone:'Europe/Kyiv',day:'2-digit',month:'2-digit',year:'numeric'}),time:now};
}
