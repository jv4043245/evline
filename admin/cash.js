import {prepareCash,cashInfo,pair} from '../supplier/prices.js?v=2';
export {pair};
export {chatPrices,rateKey} from '../supplier/prices.js?v=2';
export const loadCash=api=>prepareCash(()=>api('/api/admin/cash-rates'));
const format=n=>n.toLocaleString('uk-UA',{minimumFractionDigits:2,maximumFractionDigits:2});
export function conversion(n){
  if(!(Number(n)>0))return '';
  return `<small class="cash-value" data-cny="${Number(n)}"></small>`;
}
export function showCash(api){
  const paint=()=>{
    const r=cashInfo();
    document.querySelectorAll('[data-cny]').forEach(el=>{
      const uah=Number(el.dataset.cny)*r?.cny?.rate;
      el.textContent=r?'≈ ' + format(uah)+' ₴':'';
    });
    document.querySelectorAll('[data-cash-note]').forEach(el=>{
      const ru=document.documentElement.lang==='ru';
      el.textContent=r?(r.previous?(ru?'Последний доступный курс · ':'Останній доступний курс · '):'')+(ru?'Обменники Киева · продажа':'Обмінники Києва · продаж')+
        ' · '+r.cny.date+' · ¥1 = '+format(r.cny.rate)+' ₴ ('+r.cny.time+') · $1 = '+format(r.usd.rate)+' ₴ ('+r.usd.time+')':
        (ru?'Курс обменников недоступен · исходная валюта':'Курс обмінників недоступний · вихідна валюта');
    });
  };
  paint();
}
