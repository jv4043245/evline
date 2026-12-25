let rates,until=0,loading;
const format=n=>n.toLocaleString('uk-UA',{minimumFractionDigits:2,maximumFractionDigits:2});
export function conversion(n){
  if(!(Number(n)>0))return '';
  return `<small class="cash-value" data-cny="${Number(n)}"></small>`;
}
export function showCash(api){
  const paint=()=>{
    const r=rates;
    document.querySelectorAll('[data-cny]').forEach(el=>{
      const uah=Number(el.dataset.cny)*r?.cny?.rate;
      el.textContent=r?'≈ $'+format(uah/r.usd.rate)+' · '+format(uah)+' ₴':'';
    });
    document.querySelectorAll('[data-cash-note]').forEach(el=>{
      const ru=document.documentElement.lang==='ru';
      el.textContent=r?(ru?'Обменники Киева · продажа':'Обмінники Києва · продаж')+
        ' · '+r.cny.date+' · ¥1 = '+format(r.cny.rate)+' ₴ ('+r.cny.time+') · $1 = '+format(r.usd.rate)+' ₴ ('+r.usd.time+')':
        (ru?'Курс обменников недоступен · цены в CNY':'Курс обмінників недоступний · ціни в CNY');
    });
  };
  if(Date.now()<until)return paint();
  if(!loading)loading=api('/api/admin/cash-rates').then(v=>{
    rates=v.cny?.rate>0&&v.usd?.rate>0?v:null;
  }).catch(()=>{rates=null}).finally(()=>{until=Date.now()+(rates?600000:60000);loading=null;paint()});
}
