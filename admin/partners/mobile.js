import {conversion,showCash,loadCash,pair,chatPrices,rateKey} from '../cash.js?v=3';
import {installReplies,replyButton,combinedReply} from '../client-reply.js?v=2';
import {newRequest} from './new-request.js?v=2';
installReplies(api);
const newButton='<button type="button" class="pt-new" data-create-request>+ Новая заявка</button>';
const main=document.querySelector('main'), logout=document.querySelector('#logout');
const authKey='evline_admin_token', hub='/api/admin/supplier-hub', endpoint='/api/admin/partners';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=v=>v?esc(String(v).slice(0,10).split('-').reverse().join('.')):'';
const stamp=v=>v&&!isNaN(Date.parse(v))?new Date(v).toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'';
const amount=(v,c)=>pair(v,esc(c||'CNY'));
const icon=d=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+d+'"/></svg>';
const chatIcon=icon('M3 4h18v13H9l-6 4z M7 9h10M7 13h6');
const drafts=new Map(), filters=new Map(), positions=new Map();
let epoch=0, data, route, pending=false, serial=0;
const hash=(id='',thread='')=>'#'+new URLSearchParams(Object.fromEntries(Object.entries({id,thread}).filter(([,v])=>v)));
const back=(id,title)=>'<a class="back" href="'+esc(hash(id))+'">'+esc(title)+'</a>';
const empty=s=>'<p class="empty">'+esc(s)+'</p>';
const dot=n=>n?'<span class="badge">'+n+' нов.</span>':'';
const loginKey=()=>localStorage.getItem(authKey);
function signIn(){
  sessionStorage.removeItem('crmDraft');
  epoch++;serial++;data=null;drafts.clear();photos.clear();positions.clear();filters.clear();logout.hidden=true;
  main.innerHTML='<form class="panel" id="auth"><h1>Поставщики</h1><p>Вход для менеджеров EVLine</p><label>Ключ доступа к CRM<input type="password" name="key" autocomplete="current-password" required></label><button class="primary">Войти</button><p role="alert" class="error"></p></form>';
}
async function api(path,body,method='POST',key=loginKey()){
  const res=await fetch(path,{method:body?method:'GET',cache:'no-store',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
  if(res.status===401){
    if(key===loginKey()&&!logout.hidden)signIn();
    throw Error('Проверьте ключ доступа к CRM');
  }
  const d=await res.json();
  if(!res.ok)throw Error(/[а-яё]/i.test(d.error)?d.error:'Не удалось выполнить запрос. Повторите позже.');
  return d;
}
function home(d){
  const pending=d.suppliers.reduce((n,s)=>n+s.waiting,0);
  return '<h1>Поставщики</h1>'+newButton+'<p class="muted">Ждём поставщика · '+pending+'</p>'+
    (d.suppliers.map(s=>`<a class="card" href="${esc(hash(s.id))}">
      <span class="avatar">${esc(s.display_name.slice(0,3).toUpperCase())}</span>
      <div class="grow"><strong>${esc(s.display_name)}</strong>${dot(s.unread+s.general)?'<div>'+dot(s.unread+s.general)+'</div>':''}
      ${s.replies?`<strong>Нужен наш ответ · ${s.replies}</strong>`:""}<small>В работе ${s.active} · Выполнено ${s.done}</small>
      ${s.payments?'<small>Оплат в истории · '+s.payments+'</small>':''}</div></a>`).join('')||empty('Поставщиков пока нет'));
}
const statusNames={sent:'Ждём ответ',viewed:'Просмотрено',needs_info:'Нужно уточнение',quoted:'Есть цена',
  accepted:'Согласовано',purchased:'Выкуплено',china_tracking:'В пути по Китаю',china_warehouse:'На складе в Китае',
  problem:'Проблема',closed:'Закрыто',canceled:'Отменено',no_stock:'Нет поставки'};
function status(r){
  let label=statusNames[r.status]||'В работе', style='';
  if(r.status==='no_stock')label=r.resolution?'Отказ урегулирован':r.paid_amount>0?'Нужен возврат или замена':'Нет поставки';
  if(['accepted','purchased','sent','quoted','viewed'].includes(r.status)){
    if(r.payment_status==='paid')label='Оплачено · ждём трек';
    else if(r.payment_status==='partial')label='Частично оплачено';
    else if(['requested','needs_review'].includes(r.payment_status))label='Ждём оплату';
    else if(r.status==='sent'&&r.received_at)label='Получено · ждём ответ';
    if(['sent','viewed'].includes(r.status))style='wait';
  }
  if(['needs_info','problem','no_stock'].includes(r.status)&&!r.resolution)style='issue';
  return '<span class="pill '+style+'">'+label+'</span>';
}
function directory(d){
  const {id,thread}=route, paid=thread==='payments', f=route.filter;
  const tabs=[['open','В работе'],['done','Выполнено'],['all','Все']];
  if(d.items.some(r=>r.needs_reply&&r.bucket==='open')||f.tab==='reply') tabs.unshift(['reply','Ответить']);
  return back(paid?id:'',paid?d.name:'Поставщики')+'<h1>'+esc(paid?'Оплаты · '+d.name:d.name)+'</h1>'+
    (paid?'':`${newButton}<a class="card" href="${esc(hash(id,'general'))}"><span class="avatar">${chatIcon}</span>
    <div class="grow"><strong>Общий чат</strong><span class="snip">${esc(d.last?.ru|| (d.last?'Вложение':'Написать поставщику'))}</span></div>${dot(d.last?.unread)}</a>
    <div class="row"><b>Заявки</b><a href="${esc(hash(id,'payments'))}">История оплат ›</a></div>
    <nav class="tabs">${tabs.map(([key,label])=>{
      const rows=d.items.filter(r=>key==='all'||r.bucket===key||(key==='reply'&&r.needs_reply&&r.bucket==='open'));
      return '<button data-tab="'+key+'" aria-pressed="'+(f.tab===key)+'">'+label+' '+rows.length+(rows.some(r=>r.unread)?' · '+rows.filter(r=>r.unread).length+' нов.':'')+'</button>';
    }).join('')}</nav>`)+
    '<input type="search" placeholder="Деталь, заказ, авто или VIN" aria-label="Поиск" value="'+esc(f.q)+'"><div id="list">'+list(d)+'</div>';
}
const expanded=new Set();
main.addEventListener('toggle',e=>{
  const key=e.target.dataset.group;
  if(key&&e.target.isConnected&&!route.filter.q)e.target.open?expanded.add(key):expanded.delete(key);
},true);
function list(d){
  const f=route.filter, paid=route.thread==='payments';
  const q=f.q.trim().toLowerCase();
  const rows=d.items.filter(r=>(paid||q||f.tab==='all'||r.bucket===f.tab||(f.tab==='reply'&&r.needs_reply&&r.bucket==='open'))&&
    [r.public_number,r.order_number,r.payment_number,r.item_name,r.car,r.car_year,r.vin,r.part_number].join(' ').toLowerCase().includes(q));
  if(!rows.length)return empty(q?'Ничего не найдено':paid?'Оплат пока нет':f.tab==='done'?'Завершённых заявок нет':'Здесь пока нет заявок');
  if(paid){
    queueMicrotask(()=>showCash(api));
    return '<small data-cash-note></small>'+rows.map(r=>{
    const tag=r.id?'a':'article';
    return `<${tag} class="panel" style="display:block;color:inherit" ${r.id?'href="'+esc(hash(route.id,r.id))+'"':''}>
      <div class="row"><small>${r.paid_at?date(r.paid_at):'Запись от '+date(r.created_at)}</small><b>${amount(r.paid_amount,r.paid_currency)}</b></div>
      <p>${esc(r.item_name||r.car||'Запчасти')}</p><small>${esc([r.order_number,r.payment_number,r.part_number].filter(Boolean).join(' · '))}${r.unit_cny!=null?' · '+amount(r.unit_cny)+'/шт.':''}</small></${tag}>`;
  }).join('');
  }
  queueMicrotask(()=>showCash(api));
  const orders=new Map();
  for(const r of rows){
    const k=r.order_id||r.order_number||r.public_number;
    if(!orders.has(k))orders.set(k,[]);
    orders.get(k).push(r);
  }
  return '<small data-cash-note></small>'+(q?'<small>По всем статусам · '+rows.length+'</small>':'')+[...orders].map(([num,items])=>{
    const first=items[0];
    const priced=items.filter(r=>r.price>0&&!['no_stock','canceled'].includes(r.status));
    const total=priced.reduce((n,r)=>n+Math.round(r.price*100),0)/100;
    const caption=items.length>1?`<details class="order-group" data-group="${esc(num)}" ${q||expanded.has(num)?'open':''}><summary>${esc(first.car||first.order_number||'Заказ')} · ${items.length} поз.
      <small>${esc(first.order_number)} · С ценой ${priced.length}/${items.length}${items.some(r=>r.unread)?' · Новое':''}</small>
      ${total?`<b>${amount(total)}</b>${conversion(total)}`:''}</summary>`:'';
    return caption+`<section class="order"><div><div class="row"><b>${esc([first.car,first.car_year].filter(Boolean).join(' ')||'Запчасти')}</b><a href="/admin/?tab=orders&order=${encodeURIComponent(first.order_id)}">${esc(first.order_number||'Заказ')} ›</a></div>
      ${first.vin?'<small>'+esc(first.vin)+'</small>':''}</div>`+
      items.map(r=>`<a class="part" href="${esc(hash(route.id,r.id))}">
        <div class="row"><small>${esc(r.public_number)} · ${date(r.updated_at)}</small>${dot(r.unread)}</div>
        <b>${esc(r.item_name||'Деталь')}${r.quantity>1?' × '+Number(r.quantity):''}</b>
        ${r.snippet?'<span class="snip">'+esc(r.snippet)+'</span>':''}
        <div class="row">${r.needs_reply&&r.bucket==='open'?'<span class="pill issue">Наш ответ</span>':status(r)}${r.price?'<b>'+(r.selected_quote_id?'':'Вариант · ')+amount(r.price)+'</b>':''}<span class="next">›</span></div>
        ${conversion(r.price)}
      </a>`).join('')+'</section>'+(caption?'</details>':'');
  }).join('');
}
function attachment(a){
  const url=a.url||a.image_url;
  if(!/^(https:\/\/|\/api\/supplier\/)/i.test(url))return '';
  return '<a target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+
    (a.mime==='application/pdf'?'PDF · '+esc(a.name):'<img loading="lazy" src="'+esc(url)+'" alt="Фото детали">')+'</a>';
}
const inbound=['quoted','needs_info','no_stock','china_tracking','china_warehouse','problem'];
function events(d){
  if(d.messages)return d.messages.map(m=>({mine:m.sender==='manager',ru:m.ru,cn:m.cn,at:m.created_at,files:m.attachment?[m.attachment]:[]}));
  const r=d.request, items=[];
  if(r.request_text)items.push({mine:true,ru:r.request_text,at:r.created_at});
  if(r.manager_comment&&!d.events.some(e=>e.status==='sent'&&e.comment_translated===r.manager_comment))
    items.push({mine:true,ru:r.manager_comment,at:r.created_at});
  for(const e of d.events.slice().reverse()){
    const info=[['needs_info','no_stock','china_tracking','china_warehouse','problem'].includes(e.status)?statusNames[e.status]:'',e.tracking_number].filter(Boolean).join(' · ');
    if(e.comment_cn||e.comment_translated||info||e.attachments?.length)
      items.push({mine:e.status==='sent',ru:e.comment_translated,cn:e.comment_cn,at:e.created_at,files:e.attachments,info});
  }
  for(const q of d.quotes){
    const type={original:'Оригинал',oem:'OEM',aftermarket:'Аналог',used:'Б/у'}[q.quote_type];
    const price=q.unit_cny!=null?amount(q.unit_cny)+' × '+q.quantity+' + доставка '+amount(q.freight_cny)+' = '+amount(q.price_cny):amount(q.price_cny);
    const info=[type,q.availability==='in_stock'?'В наличии':'Под заказ',q.part_number,q.purchase_days?q.purchase_days+' дн.':'',price].filter(Boolean).join(' · ');
    const comment=q.comment_ru||q.comment_translated;
    const duplicate=d.events.some(e=>e.status==='quoted'&&e.comment_cn===q.comment_cn&&Math.abs(Date.parse(e.created_at)-Date.parse(q.created_at))<5000);
    items.push({at:q.created_at,info,code:q.part_number,quote:true,ru:duplicate?'':comment,cn:duplicate?'':q.comment_cn,files:q.images});
  }
  return items.sort((a,b)=>a.at.localeCompare(b.at));
}
function log(d){
  queueMicrotask(()=>showCash(api));
  const seen=d.seen||d.request?.supplier_seen;
  return (d.more?'<button class="link" data-earlier>Предыдущие сообщения ↑</button>':'')+
    (events(d).map(m=>`<article class="msg ${m.mine?'mine':''}">
      <small>${m.mine?'EVLine':esc(d.name)} · ${stamp(m.at)}${m.mine&&seen>=m.at?' · Прочитано':''}</small>
      ${m.info?'<b>'+esc(m.info)+'</b>':''}${m.ru||m.cn?'<p>'+esc(chatPrices(m.ru||m.cn,m.cn))+'</p>':''}
      ${m.cn&&m.cn!==m.ru&&m.ru?'<details><summary>中文</summary>'+esc(m.cn)+'</details>':''}
      ${(m.files||[]).map(attachment).join('')}
      ${!m.mine&&(m.ru||m.cn||m.quote)?replyButton([m.quote?m.info:'',chatPrices(m.ru||m.cn,m.cn)].filter(Boolean).join('\n'),d.request,m.code):''}</article>`).join('')||empty('Сообщений пока нет'));
}
// Only keep a compressed draft in this tab, scoped to the supplier and thread.
const photos=new Map();
async function preparePhoto(file){
  if(file.size>24*1024*1024)throw Error('Фото больше 24 МБ. Выберите снимок поменьше.');
  if(file.type && !/^image\/(jpeg|jpg|png|webp|heic|heif|avif)$/i.test(file.type))
    throw Error('Выберите фотографию в формате JPG, PNG или WebP.');
  const url=URL.createObjectURL(file);
  const image=new Image(), canvas=document.createElement('canvas');
  try{
    image.src=url;
    await image.decode();
    // Redraw even small files so GPS, EXIF and the original filename stay on the device.
    const scale=Math.min(1,1920/Math.max(image.naturalWidth,image.naturalHeight));
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
    canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='white';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    for(const quality of [.88,.77,.65,.52,.4]){
      const jpeg=canvas.toDataURL('image/jpeg',quality);
      if(jpeg.startsWith('data:image/jpeg;base64,')&&jpeg.length<=1500000)return jpeg;
    }
  }catch{
    throw Error('Не удалось открыть фото. Попробуйте JPG или сделайте новый снимок.');
  }finally{
    URL.revokeObjectURL(url);
    canvas.width=canvas.height=0;
  }
  throw Error('Не удалось сжать фото. Выберите снимок поменьше.');
}
function photoControls(){
  return `<div class="photo-tools">
    ${route.thread==='general'?'<button type="button" class="pt-quick" data-create-request>+ Заявка</button>':''}
    <input type="file" id="gallery" accept="image/*" hidden>
    <input type="file" id="camera" accept="image/*" capture="environment" hidden>
    <button type="button" data-pick="gallery">${icon('M3 4h18v16H3z M3 16l5-5 5 5 3-3 5 5 M16 8a1 1 0 1 0 0 .1z')}Галерея</button>
    <button type="button" data-pick="camera">${icon('M2 7h5l2-3h6l2 3h5v13H2z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0')}Камера</button>
    </div><div class="preview" role="status"></div>`;
}
function updatePhoto(){
  const form=main.querySelector('#chat');
  if(!form)return;
  const photo=photos.get(route.key);
  const sending=pending===route.key;
  const preview=form.querySelector('.preview');
  form.querySelector('.recipient')?.remove();preview.replaceChildren();
  if(photo?.url){
    const img=document.createElement('img');
    img.src=photo.url;
    img.alt='Фото к отправке';
    preview.append(img);
    const recipient=document.createElement('strong');
    recipient.textContent='Фото → '+data.name+' · '+(data.request?.public_number||'Общий чат');
    preview.after(recipient);recipient.className='recipient';
    if(!sending)preview.insertAdjacentHTML('beforeend','<button type="button" class="link" data-remove>Убрать фото</button>');
  }
  if(photo?.busy||sending)preview.append(sending?'Отправляем…':'Подготовка фото…');
  form.elements.message.readOnly=sending;
  form.elements.message.required=!photo?.url;
  for(const b of form.querySelectorAll('button'))b.disabled=sending||!!photo?.busy;
  form.querySelector('[type=submit]').disabled=!!pending||!!photo?.busy;
  form.querySelector('[role=alert]').textContent=photo?.error||'';
}
main.addEventListener('change',async e=>{
  const input=e.target;
  if(!input.matches('#chat input[type=file]'))return;
  const file=input.files?.[0];
  if(!file)return;
  input.value='';
  const key=route.key, draft={busy:true};
  photos.set(key,draft);
  updatePhoto();
  try{draft.url=await preparePhoto(file)}
  catch(err){draft.error=err.message}
  draft.busy=false;
  if(route.key===key&&photos.get(key)===draft){
    updatePhoto();
    scrollTo(0,document.body.scrollHeight);
  }
});
function thread(d){
  const r=d.request, draft=drafts.get(route.key)||'';
  return back(route.id,d.name+' · '+(r?r.public_number+' · '+r.item_name+' × '+r.quantity:'Общий чат'))+
    (r?`<section class="panel"><div class="row"><small>${esc(r.public_number)} · ${esc(r.order_number)}</small>${status(r)}</div>
    <h2>${esc(r.item_name)} × ${Number(r.quantity)}</h2><small>${esc([r.car,r.car_year,r.vin].filter(Boolean).join(' · '))}</small>
    ${r.paid_amount>0?'<p>Оплачено '+amount(r.paid_amount,r.paid_currency)+'</p>':''}
    ${r.resolution?'<p>'+esc(r.resolution.replace(/^refund/,'Возврат').replace(/^replacement/,'Замена'))+'</p>':''}
    ${combinedReply(d.quotes,r)}
    ${d.images.map(attachment).join('')}
    <button type="button" class="client-link" data-create-request>+ Деталь к этому заказу</button>
    <small data-cash-note></small>${d.quotes?.length?`${d.quotes.filter(q=>q.status!=='rejected').map(q=>`<b>${amount(q.price_cny)}</b> ${conversion(q.price_cny)}`).join('')}`:''}</section>`:'<h1>Общий чат · '+esc(d.name)+'</h1><small data-cash-note></small>')+
    '<div id="log">'+log(d)+'</div>'+
    (r&&['quoted','needs_info','problem','no_stock'].includes(d.events[0]?.status)?'<button class="link" type="button" data-handled>Ответ не требуется</button>':'')+
    (r&&['closed','canceled'].includes(r.status)?empty('Заявка закрыта'):`<form id="chat" class="composer">
      <small>${esc(d.name)} · ${r?esc(r.public_number):'Общий чат'} · Перевод на китайский</small>
      ${photoControls()}
      <div class="bar"><textarea name="message" rows="1" maxlength="2000" required aria-label="Сообщение" placeholder="Написать ${esc(d.name)}">${esc(draft)}</textarea>
      <button type="submit" class="primary" aria-label="Отправить" ${pending?'disabled':''}>${icon('M3 3l18 9-18 9 3-9zM6 12h15')}</button></div><div role="alert" class="error"></div></form>`);
}
function mark(d){
  const r=d.request;
  const seen=r?d.events.find(e=>inbound.includes(e.status))?.created_at:d.messages.filter(m=>m.sender==='supplier').at(-1)?.created_at;
  if(!seen||document.hidden||seen<=r?.manager_seen||route.seen===seen)return;
  const active=route;
  active.seen=seen;
  api(hub,{action:'read',id:active.id,thread:r?.id,seen}).catch(()=>{active.seen=null});
}
async function refresh(poll=false,before=null){
  const active=route, run=++serial, {id,thread:tid,key}=active;
  const conversation=tid&&tid!=='payments';
  const args=new URLSearchParams({id});
  if(tid==='payments')args.set('payments','1');
  else if(tid)args.set('thread',tid);
  if(before)args.set('before',before);
  try{
    const [d]=await Promise.all([api(endpoint+'?'+args),id&&loadCash(api)]);
    if(active!==route||run!==serial)return;
    d.rateKey=rateKey();
    if(d.messages&&data?.messages){
      if(before)d.messages.push(...data.messages);
      else if(poll){
        const prev=data.messages.filter(m=>m.id<d.messages[0]?.id);
        if(prev.length){d.messages.unshift(...prev);d.more=data.more}
      }
    }
    if(poll&&data&&JSON.stringify(d)===JSON.stringify(data)&&!document.querySelector('#stale')){
      if(conversation)mark(d);
      return;
    }
    const oldHeight=document.body.scrollHeight,near=oldHeight-innerHeight-scrollY<120;
    const partial=(poll||before)&&data;
    data=d;
    if(partial&&conversation&&!!main.querySelector('#chat')===!['closed','canceled'].includes(d.request?.status)){
      document.querySelector('#log').innerHTML=log(d);
      if(d.request){
        const template=document.createElement('template');
        template.innerHTML=thread(d);
        main.querySelector('.panel').replaceWith(template.content.querySelector('.panel'));
      }
    }else if(partial&&id&&document.activeElement?.type==='search'){
      main.querySelector('#list').innerHTML=list(d);
    }else main.innerHTML=!id?home(d):conversation?thread(d):directory(d);
    if(conversation){
      updatePhoto();
      if(before)scrollBy(0,document.body.scrollHeight-oldHeight);
      else if(!poll||near)scrollTo(0,document.body.scrollHeight);
      mark(d);
    }else if(!poll)scrollTo(0,positions.get(key)||0);
    document.querySelector('#stale')?.remove();
  }catch(e){
    if(run!==serial||active!==route)return;
    if(!data)main.innerHTML=back(id&&tid?id:'',id&&tid?'К поставщику':'Поставщики');
    if(!main.querySelector('#stale'))main.insertAdjacentHTML('afterbegin','<button id="stale" class="error">Данные не обновлены · Повторить</button>');
  }
}
function navigate(){
  if(!loginKey())return signIn();
  if(route&&data)positions.set(route.key,scrollY);
  const key=location.hash, params=new URLSearchParams(key.slice(1));
  const id=params.get('id')||'', tid=id?params.get('thread'):'';
  if(!filters.has(key))filters.set(key,{tab:history.state?.filterTab||'open',q:history.state?.session===sessionStorage.getItem('crmDraft')?history.state?.query||'':''});
  if(!sessionStorage.getItem('crmDraft'))sessionStorage.setItem('crmDraft',crypto.randomUUID());
  if(history.state?.draft&&history.state.session===sessionStorage.getItem('crmDraft')&&!drafts.has(key))drafts.set(key,history.state.draft);
  route={id,thread:tid,key,filter:filters.get(key)};
  logout.hidden=false;data=null;main.innerHTML='<p role="status">Загрузка…</p>';
  refresh();
}
main.addEventListener('input',e=>{
  if(e.target.name==='message'){
    drafts.set(route.key,e.target.value);
    history.replaceState({...history.state,draft:e.target.value,session:sessionStorage.getItem('crmDraft')},'');
  }
  if(e.target.type==='search'){
    route.filter.q=e.target.value;
    history.replaceState({...history.state,query:route.filter.q,session:sessionStorage.getItem('crmDraft')},'');
    main.querySelector('#list').innerHTML=list(data);
  }
});
main.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(!b)return;
  if(b.hasAttribute('data-create-request')){
    newRequest({api,suppliers:route.id?[{id:route.id,display_name:data.name}]:data.suppliers,order:data.request,
      done:(id,tid)=>{history.pushState({},'',hash(id,tid));navigate()}});
    return;
  }
  if(b.hasAttribute('data-handled')){
    b.disabled=true;
    api(hub,{action:'handled',id:route.id,thread:route.thread,seen:data.events[0].created_at})
      .then(()=>{b.textContent='Готово'}).catch(error=>{alert(error.message);b.disabled=false});
    return;
  }
  if(b.dataset.pick){
    document.getElementById(b.dataset.pick).click();
    return;
  }
  if(b.hasAttribute('data-remove')){
    photos.delete(route.key);updatePhoto();
    return;
  }
  if(b.dataset.tab){
    route.filter.tab=b.dataset.tab;history.replaceState({...history.state,filterTab:route.filter.tab,query:""},'');route.filter.q='';
    main.innerHTML=directory(data);
  }
  if(b.id==='stale')refresh(!!data);
  if(b.hasAttribute('data-earlier'))refresh(false,data.messages[0].id);
});
main.addEventListener('submit',async e=>{
  e.preventDefault();
  const form=e.target, active=route, session=epoch;
  const error=form.querySelector('[role=alert]');
  error.textContent='';
  if(form.id==='auth'){
    const button=form.querySelector('button');
    button.disabled=true;
    const key=form.elements.key.value.trim();
    try{
      await api('/api/admin/session',{},'POST',key);
      if(epoch!==session)return;
      localStorage.setItem(authKey,key);navigate();
    }catch(e){error.textContent=e.message;button.disabled=false}
    return;
  }
  const message=form.elements.message.value.trim();
  const {id,thread:tid,key}=active;
  const photo=photos.get(key);
  if((!message&&!photo?.url)||pending||photo?.busy||location.hash!==key)return;
  const attachment=photo?.url?{attachment_data_url:photo.url,attachment_name:'EVLine.jpg',attachment_mime:'image/jpeg'}:{};
  pending=key;updatePhoto();
  try{
    if(tid==='general')await api(hub,{action:'message',id,message,...attachment});
    else await api('/api/admin/supplier-requests/'+encodeURIComponent(tid)+'?compact=1',{manager_comment:message,...attachment},'PATCH');
    if(session!==epoch)return;
    if(drafts.get(key)?.trim()===message)drafts.delete(key);
    photos.delete(key);
    if(route.key===key) history.replaceState({...history.state,draft:''},'');
    if(route.key===key&&main.querySelector('#chat')){
      main.querySelector('#chat textarea').value='';
      await refresh(true);
      if(route===active)scrollTo(0,document.body.scrollHeight);
    }
  }catch(e){
    if(session===epoch)photos.set(key,{url:photo?.url,error:/[а-яё]/i.test(e.message)?e.message:'Не удалось отправить. Проверьте соединение и повторите.'});
  }finally{
    pending=false;updatePhoto();
  }
});
logout.onclick=()=>{localStorage.removeItem(authKey);signIn()};
window.addEventListener('storage',e=>{if(e.key===authKey||!e.key){signIn();if(loginKey())navigate()}});
if('scrollRestoration' in history)history.scrollRestoration='manual';
window.addEventListener('hashchange',navigate);
window.addEventListener('pageshow',e=>{if(e.persisted)navigate()});
function poll(){
  if(!document.hidden&&!document.querySelector('.partner-tool[open]')&&!pending&&loginKey()&&data&&!main.querySelector('details[open],input[type=search]:focus'))refresh(true);
}
setInterval(poll,15000);
document.addEventListener('visibilitychange',poll);
navigate();

main.addEventListener('click',e=>{
  const a=e.target.closest('a[href^="#"]');
  if(!a||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  e.preventDefault();
  if(a.classList.contains('back') && history.state?.parent===(route.thread?route.id:"")){
    history.back();return;
  }
  if(a.classList.contains('back'))history.replaceState({},'',a.href);
  else history.pushState({parent:new URL(a.href).hash.includes('thread=')?route.id:''},'',a.href);
  navigate();
});
window.addEventListener("beforeunload",e=>{
  if(photos.size||pending){e.preventDefault();e.returnValue=''}
});
