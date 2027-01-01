(()=>{
 const ru=document.documentElement.lang==='ru',t=(a,b)=>ru?a:b;
 const options=[t('Позвоните','Дзвоніть'),'Telegram','Viber','WhatsApp'];
 const key='ev32_reply';
 const selects=[];
 for(const phone of document.querySelectorAll('#request #phone,#consult #phone,#partner-phone')){
  const form=phone.form;
  const select=document.createElement('select');
  select.name='replyVia';select.setAttribute('aria-label',t('Как с вами связаться?','Як з вами зв’язатися?'));
  for(const [i,label] of options.entries())select.add(new Option(label,String(i)));
  try{const i=Number(sessionStorage.getItem(key));if(options[i])select.selectedIndex=i}catch{}
  select.addEventListener('change',()=>{
   for(const field of selects)field.selectedIndex=select.selectedIndex;
   try{sessionStorage.setItem(key,select.value)}catch{}
  });
  selects.push(select);
  const wrap=document.createElement('div');
  wrap.style.cssText='display:flex;flex-wrap:wrap;gap:6px;align-items:center;min-width:0';
  phone.style.cssText+=';flex:1 1 138px;width:100%;min-width:0';
  select.style.cssText='flex:1 0 112px;max-width:100%;width:auto;font:700 14px var(--face);color:var(--accent);background:#f4f8f7;border:1px solid #b9cbcb;border-radius:12px;min-height:44px;padding:4px 6px;cursor:pointer';
  // Keep the partner phone label associated only with the phone.
  const label=phone.closest('label');
  if(label){label.htmlFor=phone.id;label.after(wrap)}else phone.before(wrap);
  wrap.append(phone,select);
  function normalize(){
   const digits=phone.value.trim().replace(/[\s()\-]/g,'');
   if(/^[1-9]\d{8}$/.test(digits)){
    phone.value='+380'+digits;
    phone.dispatchEvent(new Event('input',{bubbles:true}));
   }
  }
  form.addEventListener('submit',normalize,true);
  phone.addEventListener('blur',normalize);
 }
})();
window.sendRequest=async(form,values)=>{
 const ru=document.documentElement.lang==='ru',t=(r,u)=>ru?r:u;
 if(form.getAttribute('aria-busy')==='true')return false;
 let status=form.parentElement.querySelector('.delivery-status');
 if(!status){
  status=document.createElement('p');status.className='delivery-status';status.setAttribute('role','status');
  status.style.cssText='font-size:14px;line-height:1.45;overflow-wrap:anywhere;grid-column:1/-1';
  form.after(status);
 }
 const submit=form.querySelector('[type=submit]')||form.querySelector('button:not([type])');
 const locked=[...document.querySelectorAll('form:not([hidden]),.sto-tabs,.modes,button[data-brand],[data-pick],[data-catalog],[data-example],#join,.brand-tab,.language')].filter(n=>!n.inert);
 locked.forEach(n=>n.inert=true);
 form.setAttribute('aria-busy','true');
 if(submit)submit.disabled=true;
 status.style.color='inherit';status.textContent=t('Отправляем…','Надсилаємо…');
 try{
  const list=Array.from(values.files||[]);
  if(list.reduce((n,f)=>n+f.size,0)>20*1024*1024)throw Error(t('Общий размер файлов больше 20 МБ. Уберите часть вложений.','Загальний розмір файлів понад 20 МБ. Видаліть частину вкладень.'));
  if(!window.evSubmit)throw Error(t('Обновите страницу или позвоните нам.','Оновіть сторінку або зателефонуйте нам.'));
  const channel=form.querySelector('[name=replyVia]')?.selectedOptions[0]?.textContent||'';
  const channelText=t('Связь · ','Зв’язок · ')+channel;
  const reply=await window.evSubmit({...values,message:[values.message,channelText].filter(Boolean).join('\n'),files:list});
  if(!reply?.ok||!reply.lead_id)throw Error(t('Не получили подтверждение.','Не отримали підтвердження.'));
  status.remove();
  const result=document.querySelector('#result');
  const note=result.querySelector('small,em');
  const eta=values.kind==='programming'||form.id==='partner'?t('Свяжемся в рабочее время.','Зв’яжемося в робочий час.'):'';
  const number=String(reply.lead_number||reply.lead_id);
  note.textContent=[channelText,eta,reply.preview?t('Заявка не отправлена.','Заявку не надіслано.'):''].filter(Boolean).join(' · ');
  if(!reply.preview){
   form.dataset.accepted='yes';
   result.querySelector('.eyebrow,h3').textContent=t('Заявку получили','Заявку отримали');
   result.querySelector('.eyebrow,h3').textContent+=' № '+number;
   const link=document.createElement('a');
   link.href='https://t.me/evline_'+(values.kind==='programming'?'tech':'support')+'?text='+encodeURIComponent(t('Заявка № ','Заявка № ')+number);
   link.target='_blank';link.rel='noopener noreferrer';
   link.textContent=t('Дослать файлы в Telegram','Додати файли в Telegram');
   link.style.cssText='font-weight:750;color:var(--accent);padding:8px 0';
   result.querySelector('.after-send')?.remove();link.className='after-send';
   result.querySelector('#edit').before(link);
   const edit=result.querySelector('#edit');
   edit.textContent=t('Новая заявка','Нова заявка');
   edit.addEventListener('click',e=>{e.stopImmediatePropagation();location.reload()},{capture:true,once:true});
   try{if(values.draft)sessionStorage.removeItem(values.draft)}catch{}
  }
  return true;
 }catch(err){
  status.textContent=err.message;status.style.color='#a42525';status.scrollIntoView({block:'nearest'});return false;
 }finally{locked.forEach(n=>n.inert=false);form.removeAttribute('aria-busy');if(submit)submit.disabled=false}
};
let currentCatalog;
window.evReadCatalog=()=>currentCatalog??=fetch('/api/order-catalog').then(async r=>{
 const data=await r.json(); if(!r.ok||!Array.isArray(data.items))throw Error(); return data;
}).catch(e=>{currentCatalog=null;throw e});
if(document.querySelector('#import')){
 const applyRate=({rate,date})=>{
  const days=[0,1].map(d=>new Date(Date.now()-86400000*d).toLocaleDateString('de-DE',{timeZone:'Europe/Kyiv',year:'numeric',month:'2-digit',day:'2-digit'}));
  if(!days.includes(date)||!(rate>0&&rate<1000))return;
  document.querySelectorAll('#import .offer strong').forEach(el=>{
   const usd=Number(el.textContent.match(/\$(\d+)/)?.[1]);
   if(!usd||el.querySelector('.approx'))return;
   const note=document.createElement('span');note.className='approx';note.title=date+' · 1 USD ≈ '+rate+' ₴';
   note.textContent='≈ '+Math.round(usd*rate).toLocaleString('uk-UA')+' ₴';
   el.append(note);
  });
 };
 const observer=new IntersectionObserver(entries=>{
  if(!entries.some(e=>e.isIntersecting))return;
  observer.disconnect();
  window.evReadCatalog().then(applyRate).catch(()=>{});
 },{rootMargin:'150px'});observer.observe(document.querySelector('#import'));
}
