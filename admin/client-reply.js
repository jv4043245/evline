import {summarizeMarketItem} from '../assets/js/market-comparison.js?v=20260914-vin';
import {finishMarketWork,marketProgressText} from '../assets/js/market-progress.js?v=20260914-vin';
import {pair} from './cash.js?v=3';

export const escapeText=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const esc=escapeText;
export function replyButton(message,r={},partNumber='',caption='Ответ клиенту'){
  if(!message?.trim())return '';
  const data={requestId:r.id,quoteId:r.quoteId,message,part:r.item_name_ru||r.item_name||'',car:[r.car,r.car_year].filter(Boolean).join(' '),code:partNumber};
  return `<button type="button" class="client-link" data-client-reply="${esc(JSON.stringify(data))}">${esc(caption)} ›</button>`;
}
export function combinedReply(quotes,r){
  const active=(quotes||[]).filter(q=>q.status!=='rejected'&&q.availability!=='no_stock'&&q.price_cny>0);
  if(active.length<2)return '';
  const types={original:'Оригинал',oem:'OEM',aftermarket:'Аналог',used:'Б/у'};
  const text=active.map(q=>[types[q.quote_type],q.availability==='in_stock'?'В наличии':'Под заказ',
    pair(q.unit_cny??q.price_cny),q.unit_cny==null?'за позицию':'за шт.',q.comment_ru||q.comment_translated||q.comment_cn].filter(Boolean).join(' · ')).join('\n');
  return replyButton(text,r,'','Все варианты для клиента');
}
export function panel(title){
  const d=document.createElement('dialog');
  d.className='partner-tool';
  d.setAttribute('aria-label',title);
  d.innerHTML=`<div class="pt-head"><strong>${esc(title)}</strong><button type="button" aria-label="Закрыть" data-dismiss>×</button></div><div class="pt-body"></div>`;
  document.body.append(d);
  d.querySelector('[data-dismiss]').onclick=()=>d.close();
  d.addEventListener('keydown',e=>e.stopPropagation());
  d.addEventListener('close',()=>d.remove(),{once:true});
  d.showModal();
  return d;
}
const currency={UAH:'грн',USD:'$'};
const money=value=>Number(value).toLocaleString('ru-RU',{maximumFractionDigits:2});
export function customerText(intro,lines,unit){
  if(!lines.length||!Object.hasOwn(currency,unit))return '';
  const output=[];
  for(const line of lines){
    const amount=line.price.trim().replace(',','.');
    if(!line.description.trim()||!/^\d{1,9}(?:\.\d{1,2})?$/.test(amount)||Number(amount)<=0)return '';
    output.push('• '+line.description.trim()+' — '+money(amount)+' '+currency[unit]);
  }
  return [intro.trim(),...output].filter(Boolean).join('\n');
}

const labels={original:'Оригинал',oem:'OEM',aftermarket:'Аналог',used:'Б/у',new:'Новая',in_stock:'В наличии',order_needed:'Под заказ',out_of_stock:'Нет в наличии',left:'Левая',right:'Правая',front:'Передняя',rear:'Задняя'};
const details=o=>[...new Set([o.part_type,o.condition,o.side,o.position,o.availability].map(x=>labels[x]).filter(Boolean))].join(' · ');
export function marketChoices(data){
  const rows=[];
  for(const item of data.summary?.items||[]){
    const offers=(data.offers||[]).filter(o=>o.item_key===item.key&&!o.feedback?.rejected&&
      ['exact','probable'].includes(o.match_type)&&Number(o.price_uah)>0&&Number(o.price_uah)<1e9&&
      (o.currency||'UAH')==='UAH'&&o.availability!=='out_of_stock');
    const {groups}=summarizeMarketItem(item,offers);
    for(const g of groups.filter(g=>g.seller_count>=2)){
      rows.push({name:'Средняя · '+g.seller_count+' продавцов',title:[item.label,details(g),g.technology].filter(Boolean).join(' · '),price:g.average_uah});
    }
    for(const o of offers){
      const url=o.product_url||o.source_url||'';
      rows.push({name:o.source_name||'Продавец',title:[o.title,details(o)].filter(Boolean).join(' · '),
        url:/^https?:\/\//i.test(url)?url:'',price:Number(o.price_uah),check:o.match_type!=='exact'||o.verified_product!==true});
    }
  }
  return rows;
}
function setupMarket(d,context,post,sync){
  const q=s=>d.querySelector(s),results=q('[data-offers]'),status=q('[data-progress]'),search=q('[data-lookup]');
  const fields=['car','query','part_number'].map(k=>q('[name='+k+']'));
  fields[0].value=context.car;
  fields[1].value=context.part;
  fields[2].value=context.code;
  let options=[];
  const reset=()=>{options=[];results.replaceChildren();status.textContent=''};
  fields.forEach(el=>el.oninput=reset);
  search.onclick=async()=>{
    const payload=Object.fromEntries(fields.map(el=>[el.name,el.value.trim()]));
    if(!payload.query&&!payload.part_number){status.textContent='Укажите деталь или артикул.';return}
    reset();status.textContent='Ищем предложения…';
    for(const el of [...fields,search])el.disabled=true;
    const lookup=body=>{if(!d.open)throw Error();return post('/api/admin/market-search',body)};
    try{
      const data=await finishMarketWork(await lookup(payload),run_id=>lookup({action:'continue',run_id}),r=>{status.textContent=marketProgressText(r)});
      if(!d.open)return;
      options=marketChoices(data);
      status.textContent=options.length?'Розница за штуку. Сверьте сторону, состояние и комплектацию. Средняя только по сопоставимым карточкам разных продавцов.':'Подходящих цен нет. Уточните модель или артикул.';
      results.innerHTML=options.map((o,i)=>`<div class="pt-offer">
        <b>${o.url?`<a target="_blank" rel="noopener noreferrer" href="${esc(o.url)}">${esc(o.name)} ↗</a>`:esc(o.name)}</b>
        <small>${o.check?'Проверить совпадение · ':''}${esc(o.title)}</small>
        <button type="button" data-use="${i}">Подставить ${money(o.price)} грн</button>
      </div>`).join('');
    }catch{status.textContent='Поиск недоступен. Повторите попытку или введите цену вручную.'}
    finally{for(const el of [...fields,search])el.disabled=false}
  };
  results.onclick=e=>{
    const b=e.target.closest('[data-use]');if(!b)return;
    const offer=options[+b.dataset.use],line=d.querySelectorAll('[data-variant]')[+q('[data-target]').value];
    if(!offer||!line)return;
    const price=line.querySelector('[data-retail]');
    if(q('[data-currency]').value!=='UAH'){status.textContent='Для цен рынка выберите гривну.';return}
    if((offer.check||price.value)&&!confirm((offer.check?'Совпадение не подтверждено. ':'')+'Подставить '+money(offer.price)+' грн в выбранный вариант?'))return;
    price.value=String(Number(offer.price.toFixed(2)));sync();
    q('[data-market]').open=false;price.focus();price.select();
  };
}

export function installReplies(post){
  document.addEventListener('click',e=>{
    const button=e.target.closest('[data-client-reply]');
    if(button)openReply(JSON.parse(button.dataset.clientReply),post);
  });
}
function openReply(context,post){
  const d=panel('Ответ клиенту'),q=s=>d.querySelector(s);
  q('.pt-body').innerHTML=`<div class="pt-source"><b>Закупка · только для менеджера</b><div>${esc(context.message)}</div></div>
    <small data-ai role="status">Готовим черновик…</small>
    <button type="button" data-manual>Заполнить вручную</button>
    <div data-editor hidden>
      <label>Начало сообщения<textarea rows="2" data-intro></textarea></label>
      <div class="pt-row"><b>Цена для клиента</b><select aria-label="Валюта клиента" data-currency><option value="UAH">грн</option><option value="USD">USD</option></select></div>
      <div data-lines></div>
      <button type="button" data-add>+ Вариант</button>
      <details data-market><summary>Цены в Украине</summary>
        <label>Автомобиль<input name="car" maxlength="140"></label>
        <label>Деталь<input name="query" maxlength="200"></label>
        <label>Артикул, если есть<input name="part_number" maxlength="80"></label>
        <button type="button" data-lookup>Найти цены в Украине</button>
        <small data-progress role="status"></small>
        <label>Подставить цену в<select data-target></select></label>
        <div data-offers></div>
      </details>
      <label hidden data-review-check><input type="checkbox"> Я сверил варианты и замечания с сообщением поставщика</label>
      <b>Клиент увидит</b><div class="pt-preview" data-text></div>
      <small role="status" data-state></small>
      <button type="button" class="pt-main" data-copy disabled>Скопировать ответ</button>
    </div>`;
  const rows=()=>[...d.querySelectorAll('[data-variant]')];
  const target=q('[data-target]'),copy=q('[data-copy]'),unit=q('[data-currency]');
  let manual=false,previous=unit.value;
  function sync(){
    const entries=rows().map(el=>({description:el.querySelector('textarea').value,price:el.querySelector('input').value}));
    const selected=target.value;
    target.innerHTML=entries.map((l,i)=>`<option value="${i}">${i+1}. ${esc(l.description.slice(0,52))}</option>`).join('');
    target.value=entries[selected]?selected:'0';
    const output=customerText(q('[data-intro]').value,entries,unit.value);
    q('[data-text]').textContent=output||[q('[data-intro]').value,...entries.map(l=>'• '+(l.description.trim()||'Описание')+' — '+(l.price.trim()||'ваша цена')+' '+currency[unit.value])].join('\n');
    const review=q('[data-review-check]');
    const unchecked=!review.hidden&&!review.querySelector('input').checked;
    q('[data-state]').textContent=!output?'Заполните описание и розничную цену каждого варианта.':unchecked?'Подтвердите проверку описания.':'';
    copy.disabled=!output||unchecked;
    for(const b of d.querySelectorAll('[data-delete]'))b.hidden=entries.length<=1;
  }
  function add(description=''){
    q('[data-lines]').insertAdjacentHTML('beforeend',`<div data-variant>
      <textarea rows="2" aria-label="Описание варианта" placeholder="Состояние, тип, дефекты">${esc(description)}</textarea>
      <div class="pt-row"><input aria-label="Цена для клиента" data-retail inputmode="decimal" placeholder="Ваша цена" maxlength="12"><button type="button" aria-label="Убрать вариант" data-delete>×</button></div></div>`);
    sync();
  }
  function edit(data){
    if(!d.open)return;
    q('[data-manual]').hidden=true;
    q('[data-ai]').textContent=data?.variants?.length?'Черновик ИИ. Сверьте варианты и дефекты с ответом поставщика.':'Заполните варианты по сообщению выше.';
    q('[data-editor]').hidden=false;
    q('[data-intro]').parentElement.before(q('[data-market]'));
    if(data?.review?.length){
      q('[data-ai]').textContent='Проверьте, всё ли учтено: '+data.review.join(', ')+'. При необходимости добавьте вариант или поправьте описание.';
      q('[data-ai]').className='pt-source';
      q('[data-review-check]').hidden=false;
      q('[data-review-check] input').onchange=sync;
    }
    q('[data-intro]').value=data?.part?'По вашему запросу «'+data.part+'» можем предложить:':'Можем предложить следующие варианты:';
    if(data?.variants?.length)data.variants.forEach(add);else add();
    setupMarket(d,{...context,part:context.part||data?.part||''},post,sync);
  }
  q('[data-manual]').onclick=()=>{manual=true;edit()};
  q('[data-editor]').oninput=e=>{if(e.target.matches('[data-intro],[data-variant] *'))sync()};
  q('[data-lines]').onclick=e=>{if(e.target.matches('[data-delete]')){e.target.closest('[data-variant]').remove();sync()}};
  unit.onchange=()=>{
    if(rows().some(el=>el.querySelector('input').value)&&!confirm('Сменить валюту и очистить введённые цены?')){unit.value=previous;return}
    previous=unit.value;rows().forEach(el=>el.querySelector('input').value='');sync();
  };
  q('[data-add]').onclick=()=>{add();rows().at(-1).querySelector('textarea').focus()};
  copy.onclick=async()=>{
    sync();if(copy.disabled)return;
    const value=q('[data-text]').textContent;
    try{await navigator.clipboard.writeText(value);q('[data-state]').textContent='Ответ скопирован'
      if(context.quoteId&&context.requestId&&rows().length===1){
        const price=Number(rows()[0].querySelector('input').value.trim().replace(',','.'));
        post('/api/admin/order-catalog',{reply:context.requestId,id:"q:"+context.quoteId,price,cc:unit.value})
          .then(()=>{q('[data-state]').textContent='Ответ скопирован · цена в каталоге сохранена'})
          .catch(()=>{q('[data-state]').textContent='Ответ скопирован · цену проверьте в каталоге'});
      }
    }
    catch{
      const range=document.createRange();range.selectNodeContents(q('[data-text]'));
      const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
      q('[data-state]').textContent=document.execCommand?.('copy')?'Ответ скопирован':'Текст выделен. Нажмите «Копировать».';
    }
  };
  post('/api/admin/client-reply',{part:context.part,message:context.message}).catch(()=>null).then(data=>{if(!manual)edit(data)});
}
