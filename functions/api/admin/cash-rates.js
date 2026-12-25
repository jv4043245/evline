import {json} from '../../_lib/http.js';

// Only the dated cash exchanger table is eligible. Never mix in bank or official rates.
export function cashSell(html,cc,now=new Date()){
  const heading=html.match(/<h2[^>]*>[^<]*(?:в обменных пунктах|в обмінних пунктах|в обмінниках)\s*<\/h2>/iu);
  if(!heading)throw Error('Missing cash table');
  const section=html.slice(heading.index,heading.index+16000).split('</table>')[0];
  const stamp=section.match(/(\d\d\.\d\d\.\d{4}),\s*(\d\d?:\d\d)/);
  const eligible=[0,1].map(days=>new Date(+now-86400000*days).toLocaleDateString('de-DE',{timeZone:'Europe/Kyiv',day:'2-digit',month:'2-digit',year:'numeric'}));
  if(!stamp||!eligible.includes(stamp[1])||!/Продаж/.test(section))throw Error('Missing or old quote');
  const row=section.split('<tr').find(r=>r.includes('>'+cc+'<'));
  const rates=[...(row||'').matchAll(/<div[^>]*type="exchanger"[^>]*>\s*([\d.,]+)</g)].map(m=>Number(m[1].replace(',','.')));
  if(rates.length!==2||!(rates[0]>0&&rates[1]>=rates[0]&&rates[1]<1000))throw Error('Invalid quote');
  return {rate:rates[1],date:stamp[1],time:stamp[2]};
}
let cached,expires=0;
export async function onRequestGet(){
  if(cached&&Date.now()<expires)return json(cached);
  try{
    const [cny,usd]=await Promise.all(['CNY','USD'].map(async cc=>{
      const response=await fetch('https://minfin.com.ua/currency/kiev/'+cc.toLowerCase()+'/',{signal:AbortSignal.timeout(6500),cf:{cacheTtl:600}});
      if(!response.ok)throw Error('Unavailable');
      return cashSell(await response.text(),cc);
    }));
    if(cny.date!==usd.date||usd.rate<=cny.rate)throw Error('Inconsistent quotes');
    cached={cny,usd};expires=Date.now()+600000;
    return json(cached);
  }catch{return json({unavailable:true})}
}
