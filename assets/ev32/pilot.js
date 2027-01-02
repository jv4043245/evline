(()=>{
'use strict';
const $=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s));
const ru=document.documentElement.lang==='ru',t=(a,b,c)=>ru?a:document.documentElement.lang==='en'?c:b;
const {pilot,car:base}=document.body.dataset,tech=pilot==='charge',song=pilot==='song';
const form=$('#request'),area=$('#part'),model=$('#car'),phone=$('#phone'),vin=$('#vin'),files=$('#files'),error=$('#error'),result=$('#result');
const missing=[],selected=new Map(),key='seo32v2-'+new URL($('link[hreflang^=ru]')?.href||location.href).pathname;
// Mirror app.js estimate(false) including the last half hour before closing.
const quoteTime=$('[data-quote-time]');
if(quoteTime){
 const kyiv=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Kyiv',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 function quoteDeadline(now){
  const p=Object.fromEntries(kyiv.formatToParts(now).map(x=>[x.type,x.value]));
  const minutes=Number(p.hour)*60+Number(p.minute);
  const date=new Date(Date.UTC(+p.year,+p.month-1,+p.day));
  const closed=()=>[0,6].includes(date.getUTCDay())||(window.evClosedDays||[]).includes(date.toISOString().slice(0,10));
  const dayOff=closed()||(p.month==='01'&&p.day==='01');
  if(!dayOff&&minutes>=600&&minutes<=1050)
   return t('Рассчитаем цену одной детали за 30 минут.','Розрахуємо ціну однієї деталі за 30 хвилин.','Get a quote for one part in 30 minutes.');
  let day=t('сегодня','сьогодні','today');
  if(dayOff||minutes>1050){
   do{date.setUTCDate(date.getUTCDate()+1)}while(closed());
   day=date.getUTCMonth()===0&&date.getUTCDate()===1
    ? t('в ближайший рабочий день','у найближчий робочий день','on the next working day')
    : t(['','в понедельник','во вторник','в среду','в четверг','в пятницу'],['','у понеділок','у вівторок','у середу','у четвер','у п’ятницю'],['','on Monday','on Tuesday','on Wednesday','on Thursday','on Friday'])[date.getUTCDay()];
  }
  const time='10:'+String(!dayOff&&minutes>1050&&minutes<1080?minutes-1050:30).padStart(2,'0');
  return t('Цена одной детали '+day+' до '+time+'.','Ціна однієї деталі '+day+' до '+time+'.','Quote for one part by '+time+' '+day+' (Kyiv time).');
 }
 function refreshDeadline(){
  const text=quoteDeadline(new Date());
  if(quoteTime.textContent!==text)quoteTime.textContent=text;
 }
 refreshDeadline();
 setInterval(refreshDeadline,60000);
 document.addEventListener('visibilitychange',refreshDeadline);
}
const menu=$('.hamb');
function toggleMenu(open){$('#links').classList.toggle('open',open);menu.setAttribute('aria-expanded',String(open))}
menu.onclick=()=>toggleMenu(menu.getAttribute('aria-expanded')!=='true');
document.addEventListener('click',e=>{if(!menu.contains(e.target))toggleMenu(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape')toggleMenu(false)});
function size(){
 area.style.height='auto';
 area.style.height=Math.max(38,area.scrollHeight)+'px';
 area.style.overflowY=area.scrollHeight>181?'auto':'hidden';
}
area.oninput=size;
function trimBrand(x){return x.toLowerCase().startsWith(base.toLowerCase()+' ')?x.slice(base.length+1):x}
const modelButtons=all('[data-model]');
const cover=$('.cover img.vehicle');
const fallback=document.createElement('div');fallback.className='optic';fallback.hidden=true;cover?.after(fallback);
const normal=x=>trimBrand(x.trim()).toLowerCase().replace(/[, ]+((19|20)\d{2})$/,'');
const year=$('#year'),expand=$('#expandModels'),picker=expand?.parentElement;
let opened=false,committed='';
function renderModels(){
 if(!expand)return;
 const active=modelButtons.find(b=>b.getAttribute('aria-pressed')==='true');
 const small=matchMedia('(max-width:899px)').matches;
 const longest=Math.max(...modelButtons.map(b=>b.textContent.trim().length));
 const limit=picker.clientWidth<280||longest>11?2:3;
 const compact=small&&(modelButtons.length>4||longest>9||picker.clientWidth<288&&modelButtons.length>3);
 const visible=modelButtons.slice(0,compact?limit:modelButtons.length);
 if(active&&!visible.includes(active))visible[visible.length-1]=active;
 picker.classList.toggle('expandable',compact);
 picker.classList.toggle('expanded',compact&&opened);
 picker.classList.toggle('collapsed',small&&(!compact||!opened));
 expand.textContent=opened?t('Свернуть','Згорнути','Collapse')+' ▴':t('Все ','Усі ','All ')+modelButtons.length+' ▾';
 expand.setAttribute('aria-expanded',String(opened));
 for(const b of modelButtons)b.hidden=compact&&!opened&&!visible.includes(b);
}
if(expand){
 expand.onclick=()=>{opened=!opened;renderModels()};
 window.addEventListener('resize',renderModels);
}
const modelKey=x=>{
 const v=normal(x);
 const found=modelButtons.find(b=>normal(b.dataset.model)===v||normal(b.textContent)===v);
 return found?found.dataset.model.toLowerCase():v;
};
function sync(){
 if(!modelButtons.length)return;
 const value=modelKey(model.value);
 const active=modelButtons.find(b=>b.dataset.model.toLowerCase()===value);
 for(const b of modelButtons)b.setAttribute('aria-pressed',String(active===b));
 renderModels();
 if(!cover)return;
 const pic=(value?active:modelButtons[0])?.querySelector('img');
 cover.hidden=!pic;fallback.hidden=!!pic;
 if(pic){if(cover.src!==pic.src)cover.src=pic.src;cover.alt=pic.alt}
}
function updateModel(next){
 const match=next.trim().match(/^(.+?)[, ]+((?:19|20)\d{2})$/);
 if(match&&year)next=match[1];
 const changed=committed.trim()&&modelKey(committed)!==modelKey(next);
 if(changed&&(area.value.trim()||vin.value||selected.size||missing.length||rejected.size)){
  if(!confirm(t('Сменить автомобиль и очистить описание, VIN и файлы?','Змінити автомобіль і очистити опис, VIN та файли?','Change vehicle and clear the description, VIN and files?'))){
   model.value=committed;sync();save();return false;
  }
  vin.value=area.value='';showVIN(false);selected.clear();missing.length=0;rejected.clear();renderRejected();list();reminder();size();
 }
 if(changed&&year)year.value='';
 if(year&&match)year.value=match[2];
 $('#fitChoice')?.remove();committed=model.value=next.trim();
 sync();save();error.textContent='';return true;
}
for(const b of modelButtons)b.onclick=()=>{
 opened=false;updateModel(b.dataset.model);
};
model?.addEventListener('change',()=>updateModel(model.value));
const current=attr=>$('['+attr+'][aria-pressed=true]');
function choose(b,attr,force=false){
 const active=force||b.getAttribute('aria-pressed')!=='true';
 for(const item of all('['+attr+']'))item.setAttribute('aria-pressed',String(active&&item===b));
 if(attr==='data-choice'){
  $('#sides').hidden=!active||b.dataset.sideable!=='1';
  for(const el of all('[data-side]'))el.setAttribute('aria-pressed','false');
 }
 error.textContent='';
}
for(const attr of ['data-choice','data-side'])for(const b of all('['+attr+']'))b.onclick=()=>choose(b,attr);
function showVIN(open){
 vin.hidden=!open;
 $('#vinBtn').setAttribute('aria-expanded',String(open));
 $('#vinBtn').textContent=open?'− VIN':vin.value?'VIN ••••'+vin.value.slice(-4):'+ VIN';
}
$('#vinBtn').onclick=()=>{showVIN(vin.hidden);if(!vin.hidden)vin.focus()};
$('#fileBtn').onclick=()=>files.click();
function reminder(){
 const el=$('#remind');
 el.hidden=!missing.length;el.replaceChildren();
 if(!missing.length)return;
 el.append(t('Прикрепите заново: ','Прикріпіть знову: ','Reattach: ')+[...missing].join(', '),document.createElement('br'));
 const omit=document.createElement('button');omit.type='button';
 omit.textContent=t('Продолжить без этих файлов','Продовжити без цих файлів','Continue without these files');
 omit.onclick=()=>{missing.length=0;reminder();error.textContent='';save()};el.append(omit);
}
function list(){
 const ul=$('#uploads');ul.replaceChildren();ul.hidden=!selected.size;
 selected.forEach((f,k)=>{
  const b=document.createElement('button');b.type='button';b.textContent=f.name;
  b.setAttribute('aria-label',t('Удалить ','Видалити ','Remove ')+f.name);
  b.onclick=()=>{selected.delete(k);list();save();error.textContent=''};ul.append(b);
 });
}

const rejected=new Map();
function renderRejected(){
 let el=$('#refused');
 if(!rejected.size){el?.remove();return}
 if(!el){el=document.createElement('div');el.id='refused';el.setAttribute('role','alert');$('#uploads').after(el)}
 el.replaceChildren();
 el.append(t('Не приняты:','Не прийнято:','Not accepted:'));
 const ul=document.createElement('ul');
 rejected.forEach((reason,name)=>{const li=document.createElement('li');li.textContent=name+' — '+reason;ul.append(li)});
 el.append(ul);
 const go=document.createElement('button');go.type='button';
 go.textContent=t('Продолжить без этих файлов','Продовжити без цих файлів','Continue without these files');
 go.onclick=()=>{rejected.clear();renderRejected();error.textContent='';save()};
 el.append(go);
}
files.onchange=()=>{
 error.textContent='';
 let total=0;for(const f of selected.values())total+=f.size;
 for(const f of files.files){
  const ok=/[.](jpe?g|heic|heif|avif|webp|png|gif|pdf|xlsx?|docx?|csv|txt|rtf|ods)$/i.test(f.name);
  const id=[f.name,f.size,f.lastModified].join(':'),dup=selected.has(id);
  let reason='';
  if(!ok)reason=t('формат не поддерживается','формат не підтримується','unsupported format');
  else if(!f.size)reason=t('пустой файл','порожній файл','empty file');
  else if(f.size>10*1024*1024)reason=t('больше 10 МБ','більше 10 МБ','over 10 MB');
  else if(!dup&&selected.size>=5)reason=t('больше 5 файлов','більше 5 файлів','more than 5 files');
  else if(!dup&&total+f.size>20*1024*1024)reason=t('общий размер больше 20 МБ','загальний розмір більше 20 МБ','total over 20 MB');
  if(reason){rejected.set(f.name,reason);continue}
  if(!dup){selected.set(id,f);total+=f.size}
  if(!dup&&missing.includes(f.name))missing.splice(missing.indexOf(f.name),1);rejected.delete(f.name);
 }
 files.value='';list();reminder();renderRejected();save();
};
function edit(){form.hidden=false;result.hidden=true;size()}
$('#edit').onclick=()=>{edit();area.focus()};
$('.closing a').onclick=()=>{edit();form.querySelector('input:not([hidden]):not([type=file]),textarea').focus({preventScroll:true})};
for(const b of all('[data-item]'))b.onclick=()=>{
 if(form.getAttribute('aria-busy')==='true')return;
 $('#fitChoice')?.remove();
 const option=current('data-choice');
 const fits=b.dataset.fits?.split('|');
 const line=[b.dataset.car,b.dataset.item,b.dataset.sku].filter(Boolean).join(' · ');
 if(option&&option.textContent.trim()===b.dataset.item&&!b.dataset.sku){
  edit();$('#ask').scrollIntoView({block:'center'});phone.focus({preventScroll:true});return;
 }
 if(option&&!confirm(t('Заменить быстрый выбор на «','Замінити швидкий вибір на «','Replace quick selection with «')+b.dataset.item+'»?'))return;
 if(model){
  if(fits&&!fits.some(x=>modelKey(x)===modelKey(model.value))){
   const panel=document.createElement('div');panel.className='pick';panel.id='fitChoice';
   $('#fitChoice')?.remove();
   for(const name of fits){
    const btn=document.createElement('button');btn.type='button';btn.textContent=trimBrand(name);
    btn.onclick=()=>{if(updateModel(name)){panel.remove();b.click()}};
    panel.append(btn);
   }
   $('#error').after(panel);
   edit();$('#ask').scrollIntoView({block:'center'});opened=false;renderModels();
   error.textContent=t('Для какой модели добавить деталь?','Для якої моделі додати деталь?','Which model is this part for?');
   return;
  }
  if(!fits&&modelKey(model.value)!==modelKey(b.dataset.car)&&!updateModel(modelButtons.length?b.dataset.car:trimBrand(b.dataset.car)))return;
 }
 if(option)choose(option,'data-choice');
 if(!area.value.includes(line)){
  if(area.value.length+line.length+1>area.maxLength){error.textContent=t('Список слишком длинный. Прикрепите файл.','Список задовгий. Додайте файл.','List too long. Attach a file.');$('#ask').scrollIntoView();return}
  area.value=[area.value.trim(),line].filter(Boolean).join('\n');
 }
 sync();
 edit();$('#ask').scrollIntoView({block:'center'});phone.focus({preventScroll:true});save();
};
function save(){
 try{sessionStorage.setItem(key,JSON.stringify({year:year?.value,attachments:[...missing,...rejected.keys(),...Array.from(selected.values(),f=>f.name)],model:committed,area:area.value,phone:phone.value,vin:vin.value,
  main:all('[data-choice]').indexOf(current('data-choice')),side:all('[data-side]').indexOf(current('data-side'))}))}catch{}
}
try{
 const d=JSON.parse(sessionStorage.getItem(key)||'{}');
 for(const file of d.attachments||[])missing.push(file);reminder();
 if(model)committed=model.value=d.model||'';if(year)year.value=d.year||'';
 area.value=d.area||'';phone.value=d.phone||'';vin.value=d.vin||'';
 if(vin.value)showVIN(true);
 if(d.main>=0)choose(all('[data-choice]')[d.main],'data-choice',true);
 if(d.side>=0)choose(all('[data-side]')[d.side],'data-side',true);
 if(area.value)size();
}catch{}
sync();form.addEventListener('input',save);form.addEventListener('click',save);
$('.language').addEventListener('click',e=>{if(selected.size&&!confirm(t('После смены языка файлы нужно будет прикрепить снова. Продолжить?','Після зміни мови файли доведеться прикріпити знову. Продовжити?','After switching languages you will need to attach files again. Continue?')))e.preventDefault()});
function warn(msg,field){error.textContent=msg;field.focus()}
form.onsubmit=async e=>{
 e.preventDefault();error.textContent='';
 if(model&&model.value!==committed&&!updateModel(model.value))return;
 if(year&&year.value&&!/^(19|20)\d{2}$/.test(year.value))return warn(t('Укажите год четырьмя цифрами или оставьте поле пустым.','Вкажіть рік чотирма цифрами або залиште поле порожнім.','Enter four digits or leave the year blank.'),year);
 if(rejected.size)return warn(t('Замените файлы или продолжите без них.','Замініть файли або продовжте без них.','Replace the files or continue without them.'),$('#fileBtn'));
 const choice=current('data-choice')?.textContent,side=current('data-side')?.textContent;
 const info=area.value.trim();
 if(missing.length)return warn(t('Добавьте файлы или продолжите без них.','Додайте файли або продовжте без них.','Reattach files or continue without them.'),$('#fileBtn'));
 if(!tech&&!choice&&!info&&!selected.size)return warn(t('Выберите деталь, напишите название или добавьте фото.','Виберіть деталь, вкажіть назву або додайте фото.','Choose a part, enter a name or add a photo.'),area);
 if(tech&&!choice&&!info&&!selected.size&&!model.value.trim())return warn(t('Выберите симптом или укажите модель BYD.','Виберіть симптом або вкажіть модель BYD.','Choose an option or enter your BYD model.'),$('[data-choice]'));
 const num=phone.value.replace(/[\s()\-]/g,'');
 if(!/^(?:\+?380\d{9}|0\d{9}|\+(?!380)[1-9]\d{8,14})$/.test(num))return warn(t('Проверьте номер телефона.','Перевірте номер телефону.','Check your phone number.'),phone);
 const id=vin.value.trim().toUpperCase();
 if(id&&!/^[A-HJ-NPR-Z0-9]{17}$/.test(id)){showVIN(true);return warn(t('Проверьте VIN или оставьте поле пустым.','Перевірте VIN або залиште поле порожнім.','Check the VIN or leave it blank.'),vin)}
 const entered=current('data-model')?.dataset.model||model?.value.trim()||'';
 const make=base.split(' ')[0];
 const carName=modelButtons.length&&entered
   ? (base.includes(',')||entered.toLowerCase().startsWith(make.toLowerCase())||modelButtons.some(x=>x.dataset.model===entered)?entered:[['Audi','Volkswagen','Volvo'].includes(make)?make:base,entered].join(' '))
   : [base,trimBrand(entered)].filter(Boolean).join(' ');
 const car=[carName,year?.value].filter(Boolean).join(" ");
 const message=[document.querySelector('h1').textContent,car,[choice,side].filter(Boolean).join(' · '),info].filter(Boolean).join('\n');
 if(!await window.sendRequest(form,{kind:tech?'programming':'parts',car,vin:id,phone:num,files:[...selected.values()],message,draft:key}))return;
 result.querySelector('p').textContent=[message,...[...selected.values()].map(f=>f.name),id?'VIN …'+id.slice(-4):'',num].filter(Boolean).join('\n');
 form.hidden=true;result.hidden=false;result.focus();
};
})();
