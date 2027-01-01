(()=>{
'use strict';
const $=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s));
const ru=document.documentElement.lang==='ru',t=(a,b,c)=>ru?a:document.documentElement.lang==='en'?c:b;
const {pilot,car:base}=document.body.dataset,tech=pilot==='charge',song=pilot==='song';
const form=$('#request'),area=$('#part'),model=$('#car'),phone=$('#phone'),vin=$('#vin'),files=$('#files'),error=$('#error'),result=$('#result');
const missing=new Set(),selected=new Map(),key='seo32-'+location.pathname;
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
function sync(){
 if(!modelButtons.length)return;
 const value=normal(model.value);
 const active=modelButtons.find(b=>normal(b.dataset.model)===value);
 for(const b of modelButtons)b.setAttribute('aria-pressed',String(active===b));
 if(!cover)return;
 const pic=(value?active:modelButtons[0])?.querySelector('img');
 cover.hidden=!pic;fallback.hidden=!!pic;
 if(pic&&cover.src!==pic.src){
  cover.src=pic.src;
  cover.alt=pic.alt;
 }
}
for(const b of modelButtons)b.onclick=()=>{
 const active=b.getAttribute('aria-pressed')==='true';
 if(active){area.focus();return}
 if(model.value.trim()&&(area.value.trim()||vin.value||selected.size||missing.size)){
  if(!confirm(t('Сменить модель и очистить описание, VIN и файлы?','Змінити модель й очистити опис, VIN і файли?','Switch models and clear description, VIN and files?')))return;
  vin.value=area.value='';showVIN(false);selected.clear();missing.clear();list();reminder();size();
 }
 model.value=b.dataset.model;
 sync();save();error.textContent='';
};
model?.addEventListener('input',sync);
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
 el.hidden=!missing.size;el.replaceChildren();
 if(!missing.size)return;
 el.append(t('Прикрепите заново: ','Прикріпіть знову: ','Reattach: ')+[...missing].join(', '),document.createElement('br'));
 const omit=document.createElement('button');omit.type='button';
 omit.textContent=t('Продолжить без этих файлов','Продовжити без цих файлів','Continue without these files');
 omit.onclick=()=>{missing.clear();reminder();error.textContent='';save()};el.append(omit);
}
function list(){
 const ul=$('#uploads');ul.replaceChildren();ul.hidden=!selected.size;
 selected.forEach((f,k)=>{
  const b=document.createElement('button');b.type='button';b.textContent=f.name;
  b.setAttribute('aria-label',t('Удалить ','Видалити ','Remove ')+f.name);
  b.onclick=()=>{selected.delete(k);list();save();error.textContent=''};ul.append(b);
 });
}
files.onchange=()=>{
 error.textContent='';
 for(const f of files.files){
  if(!f.size||f.size>10*1024*1024||!/[.](jpe?g|heic|heif|avif|webp|png|gif|pdf|xlsx?|docx?|csv|txt|rtf|ods)$/i.test(f.name)){
   error.textContent=t('Проверьте формат и размер файла (до 10 МБ).','Перевірте формат і розмір файлу (до 10 МБ).','Check file type and size (up to 10 MB).');continue;
  }
  const id=[f.name,f.size,f.lastModified].join(':');
  if(!selected.has(id)&&selected.size>=5){error.textContent=t('Можно добавить до 5 файлов.','Можна додати до 5 файлів.','Add up to 5 files.');break}
  selected.set(id,f);missing.delete(f.name);
 }
 files.value='';list();reminder();save();
};
function edit(){form.hidden=false;result.hidden=true;size()}
$('#edit').onclick=()=>{edit();area.focus()};
$('.closing a').onclick=()=>{edit();form.querySelector('input:not([hidden]):not([type=file]),textarea').focus({preventScroll:true})};
for(const b of all('[data-item]'))b.onclick=()=>{
 const car=trimBrand(b.dataset.car);
 const line=[b.dataset.car,b.dataset.item,b.dataset.sku].filter(Boolean).join(' · ');
 const old=trimBrand(model?.value.trim()||'')||'';
 const mismatch=model&&((old&&old.toLowerCase()!==car.toLowerCase())||(!old&&vin.value.trim()));
 const option=current('data-choice');
 if(mismatch){
  if(!confirm(t('Перейти к ','Перейти до ','Switch to ')+b.dataset.car+t('? Модель, VIN, описание и вложения будут заменены.','? Модель, VIN, опис і вкладення буде замінено.','? Model, VIN, description and files will be replaced.')))return;
  vin.value=area.value=model.value='';showVIN(false);selected.clear();missing.clear();list();reminder();
 }else if(option&&!confirm(t('Заменить быстрый выбор на «','Замінити швидкий вибір на «','Replace quick selection with «')+b.dataset.item+'»?'))return;
 if(option)choose(option,'data-choice');
 if(!area.value.includes(line)){
  if(area.value.length+line.length+1>area.maxLength){error.textContent=t('Список слишком длинный. Прикрепите файл.','Список задовгий. Додайте файл.','List too long. Attach a file.');$('#ask').scrollIntoView();return}
  area.value=[area.value.trim(),line].filter(Boolean).join('\n');
 }
 if(model&&!model.value.trim())model.value=modelButtons.length?b.dataset.car:car;sync();
 edit();$('#ask').scrollIntoView({block:'center'});phone.focus({preventScroll:true});save();
};
function save(){
 try{sessionStorage.setItem(key,JSON.stringify({attachments:[...missing,...Array.from(selected.values(),f=>f.name)],model:model?.value,area:area.value,phone:phone.value,vin:vin.value,
  main:all('[data-choice]').indexOf(current('data-choice')),side:all('[data-side]').indexOf(current('data-side'))}))}catch{}
}
try{
 const d=JSON.parse(sessionStorage.getItem(key)||'{}');
 for(const file of d.attachments||[])missing.add(file);reminder();
 if(model)model.value=d.model||'';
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
 const choice=current('data-choice')?.textContent,side=current('data-side')?.textContent;
 const info=area.value.trim();
 if(missing.size)return warn(t('Добавьте файлы или продолжите без них.','Додайте файли або продовжте без них.','Reattach files or continue without them.'),$('#fileBtn'));
 if(!tech&&!choice&&!info&&!selected.size)return warn(t('Выберите деталь, напишите название или добавьте фото.','Виберіть деталь, вкажіть назву або додайте фото.','Choose a part, enter a name or add a photo.'),area);
 if(tech&&!choice&&!info&&!selected.size&&!model.value.trim())return warn(t('Выберите симптом или укажите модель BYD.','Виберіть симптом або вкажіть модель BYD.','Choose an option or enter your BYD model.'),$('[data-choice]'));
 const num=phone.value.replace(/[\s()\-]/g,'');
 if(!/^(?:\+?380\d{9}|0\d{9}|\+(?!380)[1-9]\d{8,14})$/.test(num))return warn(t('Проверьте номер телефона.','Перевірте номер телефону.','Check your phone number.'),phone);
 const id=vin.value.trim().toUpperCase();
 if(id&&!/^[A-HJ-NPR-Z0-9]{17}$/.test(id)){showVIN(true);return warn(t('Проверьте VIN или оставьте поле пустым.','Перевірте VIN або залиште поле порожнім.','Check the VIN or leave it blank.'),vin)}
 const entered=model?.value.trim()||'';
 const make=base.split(' ')[0];
 const car=modelButtons.length&&entered
   ? (base.includes(',')||entered.toLowerCase().startsWith(make.toLowerCase())||modelButtons.some(x=>x.dataset.model===entered)?entered:[['Audi','Volkswagen','Volvo'].includes(make)?make:base,entered].join(' '))
   : [base,trimBrand(entered)].filter(Boolean).join(' ');
 const message=[document.querySelector('h1').textContent,car,[choice,side].filter(Boolean).join(' · '),info].filter(Boolean).join('\n');
 if(!await window.sendRequest(form,{kind:tech?'programming':'parts',car,vin:id,phone:num,files:[...selected.values()],message,draft:key}))return;
 result.querySelector('p').textContent=[message,...[...selected.values()].map(f=>f.name),id?'VIN …'+id.slice(-4):'',num].filter(Boolean).join('\n');
 form.hidden=true;result.hidden=false;result.focus();
};
})();
