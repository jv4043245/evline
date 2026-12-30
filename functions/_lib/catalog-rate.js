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
    snapshot={usd:usd.rate,cny:cny.rate,date:usd.date,time:Date.now()};
    return snapshot;
  }catch(e){return {unavailable:true,reason:/^(HTTP \d+|Missing cash table|Missing or old quote|Invalid quote|No dated bank rates)$/.test(e.message)?e.message:'Rate temporarily unavailable'}}
}
