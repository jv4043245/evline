'use strict';
const el=id=>document.getElementById(id);
const menu=document.querySelector('.hamb');
function expand(value){
 menu.setAttribute('aria-expanded',String(value));
 el('links').classList.toggle('open',value);
}
document.addEventListener('click',event=>expand(menu.contains(event.target)&&menu.getAttribute('aria-expanded')!=='true'));
document.addEventListener('keydown',e=>{if(e.key==='Escape')expand(false)});
const form=el('consult'),ru=document.documentElement.lang==='ru',t=(r,u)=>ru?r:u;
if(form){
const phone=el('phone'),task=el('task'),photo=el('photo'),thumb=el('thumb'),err=el('error'),service=el('service'),result=el('result'),summary=el('summary'),edit=el('edit');
const brand=form.dataset.brand,brandName=form.dataset.brandName||brand;
const car=el('car'),vin=el('byd-vin'),vinWrap=el('vin-fields');
const action=form.querySelector('.primary'),standardAction=t('Оставить заявку','Залишити заявку');
const vinValue=()=>vin?.value.trim().toUpperCase()||'';
const validVin=v=>/^[A-HJ-NPR-Z0-9]{17}$/.test(v);
const picker=el('model-picker'),choices=el('model-choices'),toggle=el('model-toggle');
const cleanModel=value=>value.trim().replace(/^byd(?:[ -]+|$)/i,'').trim();
function showModels(open,query=''){
  if(!choices)return;
  const key=value=>cleanModel(value).toLowerCase().replace(/[ -]/g,'');
  const match=key(query);
  for(const btn of choices.children){
    btn.hidden=!key(btn.textContent).includes(match);
    btn.setAttribute('aria-pressed',String(key(btn.textContent)===key(car.value)));
  }
  choices.hidden=!open||!choices.querySelector('button:not([hidden])');
  toggle.setAttribute('aria-expanded',String(!choices.hidden));
}
if(picker){
  toggle.onclick=()=>showModels(choices.hidden);
  car.addEventListener('input',()=>{clearError();showModels(true,car.value)});
  car.addEventListener('click',()=>showModels(true));
  choices.onclick=e=>{
    const btn=e.target.closest('button');
    if(!btn)return;
    car.value=btn.textContent;
    car.dispatchEvent(new Event('input',{bubbles:true}));
    showModels(false);
    toggle.focus({preventScroll:true});
  };
  picker.onkeydown=e=>{
    if(e.key==='Escape'){showModels(false);if(e.target!==car)toggle.focus()}
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();
      if(choices.hidden)showModels(true);
      const options=[...choices.querySelectorAll('button:not([hidden])')];
      const i=options.indexOf(e.target),step=e.key==='ArrowDown'?1:-1;
      options[i<0?(step>0?0:options.length-1):(i+step+options.length)%options.length].focus();
    }
    if(e.key==='Enter'&&e.target===car){
      e.preventDefault();
      const hits=choices.querySelectorAll('button:not([hidden])');
      if(!choices.hidden&&hits.length===1)hits[0].click();
      phone.focus();
    }
  };
  document.addEventListener('click',e=>{if(!picker.contains(e.target))showModels(false)});
  document.addEventListener('keyup',e=>{if(e.key==='Tab'&&!picker.contains(e.target))showModels(false)});
}
function setVinMode(on){
 if(!vin)return;
 vinWrap.hidden=!on;picker.hidden=on;showModels(false);
 vin.disabled=!on;car.disabled=on;
 action.textContent=on?t('Запросить проверку','Запросити перевірку'):standardAction;
 clearError();
}
const KEY='evline_phone';

let saved;try{saved=sessionStorage.getItem(KEY)}catch{}
if(saved) phone.value=saved;

phone.addEventListener('input',()=>{
  const v=phone.value.trim();
  try{if(v)sessionStorage.setItem(KEY,v);else sessionStorage.removeItem(KEY)}catch{}
});

function validPhone(v){
  v=v.replace(/[\s\-()]/g,'');
  if(/^0\d{9}$/.test(v)) return true;
  if(/^380\d{9}$/.test(v)) return true;
  if(/^\+380\d{9}$/.test(v)) return true;
  if(/^\+(?!380)[1-9]\d{7,14}$/.test(v)) return true;
  return false;
}
function showError(msg,focusEl){
  err.textContent=msg;
  err.hidden=false;
  if(focusEl){ focusEl.focus(); focusEl.scrollIntoView({block:'center',behavior:'smooth'}); }
}
function clearError(){ err.hidden=true; err.textContent=''; }

let currentFile=null;
const hasPhoto=()=>!!(currentFile||photo.files[0]);
function warnOnExit(e){
 if(form.dataset.accepted)return;
 if(hasPhoto()){e.preventDefault();e.returnValue=true}
}
function syncWarning(){
 if(hasPhoto())window.addEventListener('beforeunload',warnOnExit);
 else window.removeEventListener('beforeunload',warnOnExit);
}
window.addEventListener('pageshow',syncWarning);
function clearThumb(){ while(thumb.firstChild) thumb.removeChild(thumb.firstChild); }

photo.addEventListener('change',async()=>{
  const f=photo.files&&photo.files[0];
  if(!f)return;
  if(!f.type.startsWith('image/')||!f.size){photo.value='';return showError(t('Выберите фото','Виберіть фото'),el('attach'))}
  syncWarning();
  const img=document.createElement('img');
  img.alt=f.name;
  const src=URL.createObjectURL(f);
  img.src=src;
  try{await img.decode()}catch{
    if(photo.files[0]===f){photo.value='';syncWarning();showError(t('Не удалось открыть фото. Выберите другое.','Не вдалося відкрити фото. Виберіть інше.'),el('attach'))}
    return;
  }finally{URL.revokeObjectURL(src)}
  if(photo.files[0]!==f)return;
  clearThumb();clearError();currentFile=f;
  const btn=document.createElement('button');
  btn.type='button';
  btn.textContent=t('Убрать','Прибрати');
  btn.addEventListener('click',()=>{
    photo.value='';
    currentFile=null;syncWarning();
    clearThumb();
  });
  const name=document.createElement('small');name.textContent=f.name;
  thumb.append(img,name);
  thumb.appendChild(btn);
});

function getModel(){
  if(brand==='byd') return car?cleanModel(car.value):'';
  if(brand==='zeekr'){
    const c=form.querySelector('input[name="model"]:checked');
    return c?c.value:'';
  }
  return '';
}

form.addEventListener('submit',async e=>{
  e.preventDefault();
  clearError();
  if(photo.files[0]&&photo.files[0]!==currentFile)return showError(t('Фото ещё загружается','Фото ще завантажується'),el('attach'));
  if(vin&&!vin.disabled&&!validVin(vinValue()))return showError(/[^A-HJ-NPR-Z0-9]/.test(vinValue())?t('VIN содержит только цифры и латинские буквы, кроме I, O и Q','VIN містить лише цифри й латинські літери, крім I, O та Q'):t('Проверьте VIN — нужно 17 символов','Перевірте VIN — потрібно 17 символів'),vin);
  if(brand==='byd'){
    if(!car.disabled&&!getModel()){
      showError(t('Укажите модель','Вкажіть модель'),car);
      return;
    }
  } else if(brand==='zeekr'){
    if(!getModel()){
      const first=form.querySelector('input[name="model"]');
      showError(t('Выберите модель','Оберіть модель'),first);
      return;
    }
  }
  if(!validPhone(phone.value)){
    showError(t('Введите корректный номер','Введіть коректний номер'),phone);
    return;
  }
  const lines=[];
  lines.push(brandName);
  if(service&&service.value) lines.push(t('Услуга: ','Послуга: ')+service.value);
  const m=car?.disabled?'':getModel();
  if(vin&&!vin.disabled)lines.push('VIN: '+vinValue());
  else if(m) lines.push(t('Модель: ','Модель: ')+m);
  lines.push(t('Телефон: ','Телефон: ')+phone.value.trim());
  if(task.value.trim()) lines.push(t('Описание: ','Опис: ')+task.value.trim());
  if(currentFile) lines.push(t('Фото: ','Фото: ')+currentFile.name);
  if(!await window.sendRequest(form,{kind:'programming',car:[brandName,m].filter(Boolean).join(' '),vin:vin&&!vin.disabled?vinValue():'',phone:phone.value.trim(),message:lines.filter(l=>!l.includes(phone.value.trim())).join('\n'),files:currentFile?[currentFile]:[],draft:draftKey}))return;
  summary.textContent=lines.join('\n');
  form.hidden=true;
  result.hidden=false;
  result.scrollIntoView({block:'start',behavior:'smooth'});
  if(edit) edit.focus();
});

if(edit) edit.addEventListener('click',()=>{
  result.hidden=true;
  form.hidden=false;
  phone.focus();
  phone.scrollIntoView({block:'center',behavior:'smooth'});
});

el('attach').onclick=()=>photo.click();
const draftKey='evl-form-'+brand;
function currentServiceCode(){
 const b=document.querySelector('[data-pick][aria-pressed="true"]');
 return b?(b.dataset.pick||''):'';
}
function backup(){
 if(form.dataset.accepted)return;
 try{sessionStorage.setItem(draftKey,JSON.stringify({model:getModel(),vin:vinValue(),note:task.value,service:currentServiceCode()}))}catch{}
}
form.addEventListener('input',backup);
{
 const urlService=new URL(location.href).searchParams.get('service');
 let d={};
 try{d=JSON.parse(sessionStorage.getItem(draftKey)||'{}')||{}}catch{}
 if(vin&&d.vin)vin.value=d.vin;
 if(car&&d.model)car.value=d.model;
 if(brand==='zeekr')for(const r of form.querySelectorAll('[name=model]'))r.checked=r.value===d.model;
 if(d.note){task.value=d.note;task.hidden=false;el('comment').setAttribute('aria-expanded','true')}
 if(brand==='byd'){
  const hit=Array.from(document.querySelectorAll('[data-pick]')).find(b=>b.dataset.pick===(urlService??d.service));
  if(hit){
   document.querySelectorAll('[data-pick]').forEach(b=>b.setAttribute('aria-pressed',String(b===hit)));
   service.value=hit.dataset.value;
   setVinMode(hit.dataset.pick==='vin');
   if(hit.dataset.pick){
    const u=new URL(location.href);
    u.searchParams.set('service',hit.dataset.pick);
    history.replaceState(null,'',u);
    document.querySelector('.language').search=u.search;
   }
   backup();
  }
 }
}
document.addEventListener('click',e=>{
 const a=e.target.closest('a[href]');
 if(!a||a.matches('.screen-shot')||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||a.target==='_blank')return;
 const href=a.getAttribute('href')||'';
 if(!href||href.startsWith('#'))return;
 if(a.protocol!=='http:'&&a.protocol!=='https:')return;
 if(!hasPhoto()||e.defaultPrevented||a.hasAttribute('download'))return;
 if(!confirm(t('При переходе фото нужно будет добавить заново. Продолжить?','Після переходу фото потрібно буде додати знову. Продовжити?')))return e.preventDefault();
 window.removeEventListener('beforeunload',warnOnExit);
 setTimeout(syncWarning,1500);
});
el('comment').onclick=()=>{
 task.hidden=!task.hidden;
 el('comment').setAttribute('aria-expanded',String(!task.hidden));
 if(!task.hidden)task.focus();
};
form.addEventListener('input',clearError);
document.querySelectorAll('[data-pick]').forEach(button=>button.onclick=()=>{
 document.querySelectorAll('[data-pick]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
 service.value=button.dataset.value;
 setVinMode(button.dataset.pick==='vin');
 const url=new URL(location.href);
 if(button.dataset.pick)url.searchParams.set('service',button.dataset.pick);
 else url.searchParams.delete('service');
 history.replaceState(null,'',url);
 document.querySelector('.language').search=url.search;
 if(!button.dataset.pick&&task.hidden)el('comment').click();
 if(!result.hidden){form.hidden=false;result.hidden=true}
 if(button.dataset.pick==='vin'){vin.focus();vin.scrollIntoView({block:'center'})}
 backup();
});
}
const viewer=el('screen-view');
if(viewer){
 const full=viewer.querySelector('img');
 document.querySelectorAll('.screen-shot').forEach(link=>link.addEventListener('click',e=>{
  if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  e.preventDefault();
  full.src=link.href;
  full.alt=link.querySelector('img').alt;
  el('screen-title').textContent=full.alt;
  viewer.showModal();
 }));
 viewer.addEventListener('click',e=>{if(e.target===viewer||e.target.closest('.close'))viewer.close()});
}
