// A catalog hit always refers to an existing item. Price examples are read from the page only.
(()=>{
 'use strict';
 const aliases=[
  [/^(бид|бід|бюд|бидд|биуайди|бівайді|байд|бидэ|биді|бідд)$/, 'byd'],
  [/^(з[еиі]+к[еа]?р|зикер|зекр|зикр|зікр|зекер|zikr|zekr|zeeker|zeekr)$/, 'zeekr'],
  [/^(ксиаоми|ксіаомі|сяом[иі]|сяо[мь]и|сяоми|xiaomi)$/, 'xiaomi'],
  [/^(л[иі]сян[г]?|л[иі]с[яиі]ан[г]?|л[иі]ксян|li|liauto|lixiang|л[иі]авто|л[иі])$/, 'liauto'],
  [/^(аватр|аватар|ават[еє]р|avatar)$/, 'avatr'],
  [/^(л[иі]нк|линкко|лінкко|lynkco|lynk)$/, 'lynk'],
  [/^ден[зс]а$/, 'denza'], [/^н[иі]о$/, 'nio'], [/^джил[иі]$/, 'geely'], [/^галакс[иі]$/, 'galaxy'],
  [/^джетур$/, 'jetour'], [/^сон[гґ]$/, 'song'], [/^плюс$/, 'plus'], [/^тан[гґ]$/, 'tang'],
  [/^юань?$/, 'yuan'], [/^с[иі]л[иі]он$/, 'sealion'], [/^с[иі]гал$/, 'seagull'], [/^хан$/, 'han'],
  [/^(лев(ый|ая|ое|ые|ой|ую|ых|ого|ые|а|о|ый)?|лів(ий|а|е|і|у|ої|ого|их)?|left)$/, 'left'],
  [/^(прав(ий|а|е|і|у|ої|ого|их|ый|ая|ое|ые|ой|ую|ых|о)?|right)$/, 'right'],
  [/^(передн|передок|front)/,'front'], [/^(задн|зад$|rear)/,'rear'],
  [/^(фар[аиіуыое]?|headlights?|headlamps?)$/,'headlamp'],
  [/^(бампер|bumper)/,'bumper'], [/^(аморт|амморт|амортиз|shock)/,'shock'],
  [/^(лобов|в[іе]тров|windshield|windscreen)/,'windscreen'],
  [/^(стекл[аоыу]?|скл[аоуі]?|glass)$/,'glass'],
  [/^(фонар|ліхтар|taillight)/,'taillight'], [/^(колодк|колодок|pads$)/,'pads'],
  [/^(тормозн|гальмівн|brake)/,'brake'], [/^(двер|door)/,'door'],
  [/^(рычаг|важ[еі]л|важел)/,'lever'],[/^(зеркал|дзеркал|mirror)/,'mirror'],
  [/^(підвіс|подвес)/,'suspension'], [/^(управл|керуван)/,'control'],
  [/^(решетк|решітк|grille)/,'grille'],[/^(подкрыл|підкрил)/,'liner'],
  [/^(накладк|накладок)/,'trim'],[/^(фильтр|фільтр|filter)/,'filter']
 ];
 const stop=new Set(['для','на','в','у','от','авто','машина','автомобиля','автомобіля','нужен','нужна','нужны','нужно','потрібна','потрібен','нужна','номер','артикул','oem','шт','запчасти','запчастини']);
 const canonical=word=>{
  if(/^(л|эл|ел|ель|эль)\d+$/.test(word))return 'l'+word.match(/\d+/)[0];
  if(/^\d+[хік]$/.test(word)&&word.endsWith('х'))return word.slice(0,-1)+'x';
  if(/^ю\d+$/.test(word))return 'yu'+word.slice(1);
  if(/^су\d+$/.test(word))return 'su'+word.slice(2);
  if(/^л$/.test(word))return 'l';
  return aliases.find(([r])=>r.test(word))?.[1]||word;
 };
 const plain=s=>String(s??'').toLowerCase().normalize('NFKC').replace(/ё/g,'е').replace(/[^а-яіїєґa-z0-9]+/g,' ').trim();
 const flat=s=>plain(s).replaceAll(' ','');
 const tokens=s=>plain(s)
  .replace(/(^| )(л[иі]|li) (авто|auto)(?= |$)/g,'$1liauto')
  .replace(/(^| )(б[иі]) (вай|уай) д[иі](?= |$)/g,'$1byd')
  .replace(/(^| )(lynk|л[иі]нк) (энд |энд |енд |анд |and )?(co|ко)(?= |$)/g,'$1lynk')
  .replace(/(^| )(seal ion|с[иі]л [иі]он)(?= |$)/g,'$1sealion')
  .replace(/(^| )(byd|бид|бід|zeekr|з[еиі]кр|avatr|аватр|xiaomi|сяом[иі]|нио|nio|liauto|лисян|лісян)(?=[а-яіїєa-z0-9])/g,'$1$2 ')
  .replace(/(^| )(song|сонг)(plus|плюс)(?= |$)/g,'$1song plus')
  .replace(/(^| )(л|l|эл|ел|ель|эль|yu|su|ю|су) (\d+)(?= |$)/g,'$1$2$3')
  .replace(/(^| )(\d) ([xх])(?= |$)/g,'$1$2x')
  .split(/ +/).filter(w=>w&&!stop.has(w)).map(canonical);
 const cache=new WeakMap();
 function index(x){
  if(cache.has(x))return cache.get(x);
  const words=tokens([x.car,x.title,x.uk,x.versions].filter(Boolean).join(' '));
  const ids=[x.sku,x.alias,x.oe,x.cross].filter(Boolean).map(flat);
  const row={words,ids,model:tokens(x.car).join('')};
  cache.set(x,row);return row;
 }
 let last,query;
 window.evMatch=(x,q)=>{
  if(!q.trim())return true;
  if(last!==q){last=q;query={id:flat(q),words:tokens(q)}}
  const {id,words}=query, row=index(x);
  if(id.length>=3&&row.ids.some(s=>s.includes(id)))return true;
  if(!words.length)return false;
  return words.every(w=>row.words.some(t=>t===w||(!/\d/.test(w)&&w.length>=3&&t.startsWith(w)))||
    (w.length>=4&&/\d/.test(w)&&(row.model.includes(w)||row.ids.some(s=>s.includes(w)))));
 };
 const rules=[
  [['001','headlamp'],['zeekr','front']],
  [['song','plus','bumper'],['byd','front']],
  [['l7','windscreen'],['liauto','glass']],
  [['tang','shock'],['byd']]
 ];
 window.evFallback=(matches,q)=>{
  const ru=document.documentElement.lang==='ru',t=(r,u)=>ru?r:u;
  const words=tokens(q),node=document.createElement('p');
  node.setAttribute('role','status');node.style.cssText='margin:12px 0;font-size:14px;line-height:1.5;overflow-wrap:anywhere';
  const i=rules.findIndex(([need,optional])=>need.every(w=>words.includes(w))&&words.every(w=>need.includes(w)||optional.includes(w)));
  const example=i<0?null:document.querySelectorAll('#import [data-example]')[i];
  const line=example&&[...example.querySelectorAll('small,b,strong')].map(n=>n.textContent.trim().replace('≈',' ≈')).join(' · ');
  if(line){
   const label=document.createElement('strong');
   label.textContent=line;
   node.append(label,document.createElement('br'),t('Ориентир с главной. Уточним цену для вашего авто.','Орієнтир із головної. Уточнимо ціну для вашого авто.'));
  }else{
   node.textContent=q.trim()?t('Подберём по вашему запросу. Текст перенесём в заявку.','Підберемо за вашим запитом. Текст перенесемо в заявку.'):t('Опишите, какую деталь вы ищете.','Опишіть, яку деталь шукаєте.');
  }
  matches.replaceChildren(node);
 };
})();

(()=>{
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
if($('.tester')){
 const f=$('iframe');
 all('nav button').forEach(b=>b.onclick=()=>{
  all('nav button').forEach(o=>o.setAttribute('aria-pressed',String(o===b)));
  f.style.width=b.textContent+'px';
 });return;
}
const sto=document.body.dataset.page==='sto';
const ru=document.documentElement.lang==='ru',t=(r,u)=>ru?r:u;
const area=$('#part'),vin=$('#vin'),phone=$('#phone'),form=$('#request'),error=$('#error'),result=$('#result');
const files=new Map(),toggle=$('#inspection'),reject=$('#rejected');
let automatic=false;
let mode=0,help=false,brand='',declined=false;
const selected=new Map();
const count=()=>[...selected.values()].reduce((n,x)=>n+x.qty,0);
const modes=t([
 ['Что нужно и для какого авто?','Фото или файл','Узнать цену и срок'],
 ['Список деталей или файл','Добавить файл','Рассчитать список'],
 ['Что повреждено?','Смета или фото','Получить расчёт']
],[
 ['Що потрібно й для якого авто?','Фото або файл','Дізнатися ціну й термін'],
 ['Список деталей або файл','Додати файл','Розрахувати список'],
 ['Що пошкоджено?','Кошторис або фото','Отримати розрахунок']
]);
if(sto)modes[2]=t(['Или напишите, что нужно','Прикрепить смету или фото','Получить оптовые цены'],['Або напишіть, що потрібно','Додати кошторис або фото','Отримати гуртові ціни']);
function suggest(){
 if(sto)$('#attach span').textContent=files.size?t('Добавить ещё','Додати ще'):modes[2][1];
 $('#clarify').hidden=!(files.size && !selected.size && !area.value.trim());
 const lines=area.value.split(/\r?\n/).filter(x=>x.trim());
 const parts=/фар[ауиы]?|бампер|капот|фонарь|ліхтар|двер[иіь]|стекло|скло|крыло|крило|зеркало|дзеркало|радиатор|радіатор|реш[её]тк|решітк|креплен|кріплен|амортизатор|рычаг|важіль|датчик|подвеск|підвіск/i;
 const list=selected.size>1||lines.length>2||lines.filter(x=>parts.test(x)).length>1||lines.filter(x=>/^\s*(?:[-•]|\d+[.)])\s*/.test(x)).length>1||
  area.value.split(/[,;+\t]|\s+(?:и|і|й|та)\s+/i).filter(x=>parts.test(x)).length>1||/\t/.test(area.value)||[...files.values()].some(f=>/\.(xlsx?|ods|csv|pdf|docx?)$/i.test(f.name));
 if(!list)declined=false;
 $('#suggest').hidden=true;
 if(!sto && mode===0 && list && (!declined||selected.size>1)){
  automatic=true;return choose(1);
 }
 if(!sto && mode===1 && automatic && !list){
  automatic=false;return choose(0);
 }
 hours();
 $('#prompt').textContent=[...selected.keys()].some(k=>k.startsWith('photo:'))?t('Для какого авто нужна деталь?','Для якого авто потрібна деталь?'):sto&&files.size?t('Комментарий, если нужен','Коментар за бажанням'):selected.size?t('Что ещё уточнить?','Що ще уточнити?'):modes[mode][0];
}
$('#keep').onclick=()=>{declined=true;error.textContent='';suggest()};
function refresh(){
 area.style.height='auto';
 area.style.height=Math.min(192,Math.max(mode===1?55:sto?28:40,area.scrollHeight+1))+'px';
}

function choose(i){
 mode=i;
 if(!sto)$('.request-hint').hidden=i!==2;
 all('.modes button').forEach((b,k)=>b.setAttribute('aria-pressed',String(k===i)));
 const [,attach,action]=modes[i];
 $('#attach span').textContent=attach;
 $('.contact .primary span').textContent=action;$('#help').hidden=i!==2;
 error.textContent='';refresh();hours();suggest();
}
// A quote takes 30 minutes of working time. Keep one clear deadline at closing time.
const kyiv=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Kyiv',weekday:'short',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function estimate(list=mode||selected.size>1||!$('#suggest').hidden){
 const parts=Object.fromEntries(kyiv.formatToParts(new Date()).map(x=>[x.type,x.value]));
 const m=+parts.hour*60+(+parts.minute),d=parts.weekday;
 const holiday=(parts.month==='01'&&parts.day==='01')||(window.evClosedDays||[]).includes([parts.year,parts.month,parts.day].join('-'));
 const weekend=holiday||d==='Sat'||d==='Sun',before=m<600;
 const tomorrow=weekend||m>=1080||!list&&m>1050;
 let day=t('сегодня','сьогодні');
 if(tomorrow){
  const next=new Date(Date.UTC(+parts.year,+parts.month-1,+parts.day));
  do{next.setUTCDate(next.getUTCDate()+1)}while([0,6].includes(next.getUTCDay())||(window.evClosedDays||[]).includes(next.toISOString().slice(0,10)));
  day=t(['','в понедельник','во вторник','в среду','в четверг','в пятницу'],['','у понеділок','у вівторок','у середу','у четвер','у п’ятницю'])[next.getUTCDay()];
  if(next.getUTCMonth()===0&&next.getUTCDate()===1)day=t('в ближайший рабочий день','у найближчий робочий день');
 }
 let text;
 if(list){
  const when=weekend||m>=1080?day+t(' до 18:00',' до 18:00'):t('за рабочий день','за робочий день');
  text=(mode!==2?t('Цены и итог ','Ціни й сума '):t('Расчёт ','Розрахунок '))+when;
 }else if(tomorrow||before){
  const minutes=!weekend&&m>1050&&m<1080?m-1050:30;
  text=t('Цена ','Ціна ')+day+' до 10:'+String(minutes).padStart(2,'0');
 }else text=t('Цена за 30 минут','Ціна за 30 хвилин');
 return text;
}
function hours(){
 const text=estimate();
 if(catalog.open)catalogActions();
 if($('#estimate').textContent!==text)$('#estimate').textContent=text;
}
document.addEventListener('visibilitychange',hours);
function edit(){
 result.hidden=true;
 if(sto){$('[data-sto-tab="quote"]').click();return}
 form.hidden=false;refresh();
}
function focusField(field){
 field.focus({preventScroll:true});
 const height=window.visualViewport?.height||innerHeight;
 const active=field.form||form;
 const target=active.offsetHeight+24>height?field:active;
 target.scrollIntoView({block:'center',behavior:'instant'});
}
function focusForm(){
 edit();focusField(area);
}
all('[data-mode]').forEach(b=>b.onclick=()=>{
 const wanted=+b.dataset.mode;
 automatic=false;
 if(!wanted&&mode!==0)declined=true;
 edit();choose(wanted);
 if(!form.contains(b))focusForm();
 else if(b.closest("#suggest"))$(".modes [aria-pressed=true]").focus();
});
area.oninput=()=>{suggest();refresh()};
$('#add-vin').onclick=e=>{
 vin.hidden=!vin.hidden;e.currentTarget.setAttribute('aria-expanded',String(!vin.hidden));if(!vin.hidden)vin.focus();
 e.currentTarget.lastChild.textContent=vin.hidden&&vin.value.trim()?' VIN …'+vin.value.trim().slice(-4):vin.hidden?t(' VIN, если есть',' VIN, якщо є'):' VIN';
};
toggle.onclick=()=>{error.textContent='';help=!help;toggle.setAttribute('aria-pressed',String(help));$('#inspection-note').hidden=!help};
const supported=/\.(png|jpe?g|gif|webp|avif|heic|heif|bmp|tiff?|pdf|docx?|xlsx?|csv|txt|ods|rtf)$/i;
const picker=$('#files');
let replacing=null;
const button=(text,action,label)=>{
 const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=action;
 if(label)b.setAttribute('aria-label',label);
 return b;
};
function rejected(name,why){
 const row=document.createElement('div'),note=document.createElement('strong');
 note.textContent=name+' — '+why;
 const replace=button(t('Заменить','Замінити'),()=>{replacing=row;picker.multiple=false;picker.click()});
 const skip=button(t('Без этого файла','Без цього файлу'),()=>{row.remove();error.textContent='';$('#attach').focus()});
 row.append(note,replace,skip);reject.append(row);
}
function resetPicker(){replacing=null;picker.multiple=true;picker.value=''}
picker.oncancel=resetPicker;
$('#attach').onclick=()=>{resetPicker();picker.click()};
let checking=false;
picker.onchange=async e=>{
 if(checking)return;
 checking=true;syncFiles();
 const controls=[$('#attach'),...reject.querySelectorAll('button')];
 controls.forEach(b=>b.disabled=true);
 try{
 for(const file of Array.from(e.target.files)){
  const key=[file.name,file.size,file.lastModified].join('|');
  let why=!file.size?t('файл пуст','файл порожній'):!supported.test(file.name)?t('добавьте фото, PDF, Excel, Word или текст','додайте фото, PDF, Excel, Word або текст'):file.size>20*1024*1024?t('больше 20 МБ','понад 20 МБ'):files.has(key)?t('уже добавлен','уже додано'):files.size>=12?t('уже есть 12 файлов','уже є 12 файлів'):'';
  if(!why&&!(await readableImage(file)))why=t('не удалось открыть фото. Попробуйте JPG или PNG','не вдалося відкрити фото. Спробуйте JPG або PNG');
  if(why){
   if(replacing)replacing.querySelector('strong').textContent=file.name+' — '+why;
   else rejected(file.name,why);
   continue;
  }
  replacing?.remove();
  files.set(key,file);missingFiles.delete(file.name);remind();
  const row=document.createElement('div'),name=document.createElement('span'),remove=document.createElement('button');
  name.textContent=file.name;remove.type='button';remove.textContent='×';remove.setAttribute('aria-label',t('Убрать ','Прибрати ')+file.name);
  const preview=/\.(png|jpe?g|gif|webp|avif)$/i.test(file.name)?URL.createObjectURL(file):'';
  if(preview){const img=new Image();img.src=preview;img.alt='';img.onerror=()=>img.remove();row.append(img)}
  row.append(name,remove);$('#list').append(row);
  remove.onclick=()=>{if(preview)URL.revokeObjectURL(preview);files.delete(key);syncFiles();row.remove();area.oninput();$('#attach').focus()};
 }
 }finally{
  controls.forEach(b=>b.disabled=false);
  checking=false;syncFiles();saveDraft();resetPicker();error.textContent='';area.oninput();
 }
};
const invalid=(msg,input)=>{error.textContent=msg;input.focus();input.scrollIntoView({block:'nearest'})};
form.addEventListener('input',()=>error.textContent='');
function validPhone(){
 const digits=phone.value.trim().replace(/[\s()\-]/g,'');
 return /^\+?380/.test(digits)?/^\+?380[1-9]\d{8}$/.test(digits):/^(0[1-9]\d{8}|\+[1-9]\d{8,14})$/.test(digits);
}
function markPhone(bad){
 phone.setAttribute('aria-invalid',String(bad));
 $('#phoneError').textContent=bad?t('Проверьте номер телефона.','Перевірте номер телефону.'):'';
}
phone.oninput=()=>markPhone(false);
form.onsubmit=async e=>{
 e.preventDefault();
 if(checking)return invalid(t('Проверяем фото…','Перевіряємо фото…'),picker.parentElement);
 if(missingFiles.size)return invalid(t('Прикрепите файлы или выберите «Без этих файлов».','Прикріпіть файли або виберіть «Без цих файлів».'),$('#missing-files button'));
 if(reject.childElementCount)return invalid(t('Замените файл или выберите «Без этого файла».','Замініть файл або виберіть «Без цього файлу».'),reject.querySelector('button'));
 if(mode===0&&selected.size>1)choose(1);
 if(mode===2&&help&&![...files.values()].some(f=>/\.(png|jpe?g|gif|webp|avif|heic|heif|bmp|tiff?|pdf)$/i.test(f.name)))return invalid(t('Добавьте фото повреждений или снимите отметку «Составьте список по фото».','Додайте фото пошкоджень або зніміть позначку «Складіть список за фото».'),$('#attach'));
 if(!area.value.trim()&&!files.size&&!selected.size)return invalid(t('Опишите запрос или добавьте файл.','Опишіть запит або додайте файл.'),area);
 if(!validPhone()){markPhone(true);phone.focus();phone.scrollIntoView({block:'center'});return}
 if(vin.value.trim()&&!/^[A-HJ-NPR-Z0-9]{17}$/i.test(vin.value.trim())){
 vin.hidden=false;$('#add-vin').setAttribute('aria-expanded','true');return invalid(t('Проверьте VIN или оставьте поле пустым.','Перевірте VIN або залиште поле порожнім.'),vin);
 }
 hours();
 $('#result h2').textContent=sto?t('Заявка для СТО','Заявка для СТО'):$('.modes [aria-pressed=true]').textContent;
 $('#result p').textContent=$('#estimate').textContent+($('#clarify').hidden?'':'. '+$('#clarify').textContent);
 $('#summary').textContent=[brand,area.value,...Array.from(selected.values(),x=>x.name+" × "+x.qty),...Array.from(files.values(),x=>x.name),mode===2&&help?toggle.lastChild.textContent:'',vin.value.trim()?'VIN …'+vin.value.trim().slice(-4):'',phone.value].filter(Boolean).join('\n');
 if(!await window.sendRequest(form,{kind:sto?'sto':'parts',phone:phone.value.trim(),car:brand,vin:vin.value.trim(),draft:DRAFT,files:[...files.values()],message:[$('#result h2').textContent,area.value.trim(),...Array.from(selected.values(),x=>x.name+' × '+x.qty+(/^photo:\d+$/.test(x.key)?' · /assets/gallery-'+x.key.slice(6)+'.jpg':'')),mode===2&&help?toggle.lastChild.textContent:''].filter(Boolean).join('\n')}))return;
 form.hidden=true;result.hidden=false;result.focus({preventScroll:true});result.scrollIntoView({block:'center'});
};
$('#edit').onclick=focusForm;
const facts=all('.explain');
function toggleFact(active){
 for(const trigger of facts){
  const open=trigger===active;
  trigger.setAttribute('aria-expanded',String(open));
  document.getElementById(trigger.getAttribute('aria-controls')).hidden=!open;
 }
 if(active){
  const panel=document.getElementById(active.getAttribute('aria-controls'));
  const top=active.getBoundingClientRect().top;
  const bottom=panel.getBoundingClientRect().bottom;
  const delta=top<0?top-12:Math.min(top-12,Math.max(0,bottom-innerHeight+12));
  if(delta)window.scrollBy({top:delta,behavior:'instant'});
 }
}
facts.forEach(trigger=>{
 trigger.onclick=()=>toggleFact(trigger.getAttribute('aria-expanded')==='true'?null:trigger);
 trigger.addEventListener('keydown',e=>{if(e.key==='Escape')toggleFact(null)});
});
const menu=$('.hamb');
function menuOpen(value){$('#links').classList.toggle('open',value);menu.setAttribute('aria-expanded',String(value))}
menu.onclick=()=>menuOpen(!$('#links').classList.contains('open'));
document.addEventListener('click',e=>{if(!menu.contains(e.target))menuOpen(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape')menuOpen(false)});
all('a[href="#quote"]').forEach(a=>a.onclick=()=>{if(result.hidden)focusForm()});
if(['localhost','127.0.0.1','[::1]'].includes(location.hostname))all('a[href^="tel:"]').forEach(a=>a.onclick=e=>{e.preventDefault();alert(t('Тестовый режим. Звонок отключён.','Тестовий режим. Дзвінок вимкнено.'))});
all('dialog').forEach(d=>{d.querySelector('.close').onclick=()=>d.close();d.onclick=e=>{if(e.target===d)d.close()}});
const gallery=$('#gallery');let position,swipeStart,orders=false;
function show(i){
 const action=$('#orderPhoto');
 action.hidden=false;
 action.textContent=t('Подобрать такое стекло','Підібрати таке скло');
 if(orders){
 const thumbs=all('[data-order] img'),n=thumbs.length;position=(i+n)%n;
 action.hidden=!thumbs[position].closest('article').querySelector('[data-like]');
 action.textContent=t('Узнать цену','Дізнатися ціну');
 $('#headline').textContent=t('Фото заказов','Фото замовлень');
 const img=$('#gallery img');img.alt=thumbs[position].alt;img.src='/assets/gallery-'+thumbs[position].parentElement.dataset.image+'.jpg';
 $('#gallery span').textContent=(position+1)+' / '+n+' · '+img.alt+'. '+thumbs[position].parentElement.querySelector('span').textContent;
 return;
}
$('#headline').textContent='Lynk & Co 09';
position=(i+4)%4;
 const thumb=$('.photos [data-photo="'+position+'"] img');
 const img=$('#gallery img');img.src=thumb.src.replace('/thumbs','');img.alt=thumb.alt;
 $('#gallery span').textContent=(position+1)+' / 4 · '+img.alt;
}
all('[data-photo]').forEach(b=>b.onclick=()=>{orders=false;show(+b.dataset.photo);gallery.showModal()});
if(gallery){
$('#next').onclick=()=>show(position+1);$('#prev').onclick=()=>show(position-1);
gallery.onkeydown=e=>{if(e.key==='ArrowRight')show(position+1);if(e.key==='ArrowLeft')show(position-1)};
gallery.ontouchstart=e=>{swipeStart=e.touches.length===1?e.touches[0]:null};
gallery.ontouchend=e=>{if(!swipeStart||window.visualViewport?.scale>1)return;const p=e.changedTouches[0],dx=p.clientX-swipeStart.clientX;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(p.clientY-swipeStart.clientY))show(position+(dx<0?1:-1));swipeStart=null};
}
const catalog=$('#catalog'),matches=$('#matches'),q=$('#query');
let items,limit=9;
function setBrand(value){
 brand=value;const tag=$('#brandTag');tag.hidden=!value;tag.textContent=value+'  ×';
 tag.setAttribute('aria-label',t('Убрать марку ','Прибрати марку ')+value);
 all('[data-brand]').forEach(b=>b.setAttribute('aria-pressed',String(!!value&&b.dataset.brand===value)));
}
function compatible(){
 if(vin.value.trim()&&!confirm(t('Этот выбор относится к указанному VIN? Отмена сохранит текущий запрос.','Цей вибір стосується вказаного VIN? Скасування збереже поточний запит.')))return false;
 return true;
}
$('#brandTag').onclick=()=>setBrand('');
all('[data-brand]').forEach(b=>b.onclick=()=>{
 const next=b.dataset.brand===brand?'':b.dataset.brand;
 if(next&&!compatible())return;
 if(next&&[...selected.values()].some(x=>x.car&&!norm(x.car).startsWith(norm(next)))&&!confirm(t('В заявке есть детали другой марки. Оставить их и добавить эту марку?','У запиті є деталі іншої марки. Залишити їх і додати цю марку?')))return;
 setBrand(next);focusForm();
});
function allowModel(model){
 if(!compatible())return false;
 if(brand&&model&&!norm(model).startsWith(norm(brand))){
  if(!confirm(t('В заявке другая марка. Сохранить обе марки?','У запиті інша марка. Зберегти обидві марки?')))return false;
  area.value=(brand+' '+area.value).trim();setBrand('');
 }
 return true;
}
function toForm(){
 if(catalog.open)catalog.close();
 edit();refresh();suggest();
 focusField(area.value.trim()||selected.size?phone:area);
}
function addExample(car,title,index){
 const key='example:'+car+':'+index;
 const item=selected.get(key)||{key,index,name:car+' · '+title,car,qty:0};
 if(!item.qty&&!allowModel(car))return;
 item.qty++;
 selected.set(key,item);
 picked();
 returnSelection();
}
function syncCatalogMode(){
 if(selected.size>1&&mode===0)choose(1);
}
catalog.addEventListener('close',syncCatalogMode);
function returnSelection(){
 syncCatalogMode();
 toForm();
}
function addDescription(){
 if(sto&&!q.value.trim()&&!selected.size){catalog.close();return}
 const text=q.value.trim();
 if(text&&!allowModel(''))return;
 if(text&&!area.value.split('\n').includes(text)){
  area.value=[area.value,text].filter(Boolean).join('\n');
  if(selected.size&&mode===0)choose(1);
 }
 returnSelection();
}
function stepper(x,after){
 const group=document.createElement('div');group.className='stepper';
 const value=document.createElement('b');
 const down=button('−',()=>change(-1),t('Убавить ','Зменшити ')+x.name);
 const up=button('+',()=>change(1),t('Добавить ','Додати ')+x.name);
 function change(delta){
  if(delta>0&&!selected.has(x.key)&&!allowModel(x.car))return;
  x.qty+=delta;
  if(x.qty)selected.set(x.key,x);else selected.delete(x.key);
  update();after();
 }
 function update(){
  value.textContent=x.qty;down.hidden=value.hidden=!x.qty;
  group.classList.toggle('active',x.qty>0);
 }
 group.append(down,value,up);update();return group;
}
function picked(){
 const box=$('#chosen');box.replaceChildren();box.hidden=!selected.size;
 for(const x of selected.values()){
  const row=document.createElement('div'),label=document.createElement('span');
  label.textContent=x.name;
  row.append(label,stepper(x,()=>{if(!x.qty){row.remove();box.hidden=!selected.size;error.textContent=''}suggest();hours()}));box.append(row);
 }
 if(selected.size)box.append(button(t('Добавить ещё из каталога','Додати ще з каталогу'),openCatalog));
 suggest();hours();
}
function catalogActions(){
 const n=count(),query=q.value.trim();
 const primary=$('#transfer'),secondary=$('#describe');
 const forms=t(['деталь','детали','деталей'],['деталь','деталі','деталей']);
 const noun=forms[n%100>=11&&n%100<=14?2:n%10===1?0:n%10>=2&&n%10<=4?1:2];
 const back=t('К заявке · ','До заявки · ')+n+' '+noun;
 const missing=n&&query&&!matches.querySelector('.match');
 const timing=$('#catalog-time');
 timing.hidden=!(n&&(mode||selected.size>1||missing));
 timing.textContent=timing.hidden?'':estimate(true).replace(t('Цены и итог','Ціни й сума'),t('Расчёт','Розрахунок'));
 const add=mode===2?t('Добавить к заявке','Додати до заявки'):t('Добавить в список','Додати до списку');
 primary.textContent=!n?(query?t('Запросить по описанию','Запитати за описом'):t('Вернуться к заявке','Повернутися до заявки')):missing?add:back;
 primary.onclick=!n||missing?addDescription:returnSelection;
 secondary.hidden=!n||!query;
 secondary.textContent=missing?t('Только выбранные · ','Лише вибрані · ')+n+' шт.':t('Добавить по описанию','Додати за описом');
 secondary.onclick=missing?returnSelection:addDescription;
}
const norm=s=>s.toLowerCase().replace(/з[иі]кр/g,'zeekr').replace(/л[иі]сян/g,'liauto').replace(/ё/g,'е').replace(/[\s&./-]/g,'');
const prod=window.evProducts;
let photoMode=false;
const togglePhotos=button(t('С фото','З фото'),()=>{photoMode=!photoMode;limit=9;render();$('#results').scrollTop=0});
togglePhotos.className='ev-filter';togglePhotos.hidden=true;
catalog.querySelector('.close').before(togglePhotos);
window.addEventListener('ev32album',()=>{if(items)render()});
function render(){
 togglePhotos.hidden=!(items||[]).some(x=>prod?.hasPhoto(x));
 togglePhotos.setAttribute('aria-pressed',String(photoMode));
 matches.replaceChildren();const found=(items||[]).filter(x=>(!photoMode||prod?.hasPhoto(x))&&window.evMatch(x,q.value));
 if(prod){
  found.sort((a,b)=>Number(prod.hasPhoto(b))-Number(prod.hasPhoto(a)));
  limit=Math.max(limit,found.filter(prod.hasPhoto).length);
 }
 for(const x of found.slice(0,limit)){
  const row=document.createElement('div'),name=document.createElement('b'),sku=document.createElement('span');
  row.className='match';
  name.textContent=t(x.title,x.uk||x.title);sku.textContent=x.car+' · '+x.sku;
  if(x.usd>0&&x.uah>0)sku.textContent+=' · $'+x.usd+' / '+Number(x.uah).toLocaleString('uk-UA')+' ₴ '+t('+ доставка','+ доставка');
  const info=button('',()=>{
   const add=()=>{const before=choice.qty;step.lastElementChild.click();if(choice.qty>before)returnSelection()};
   if(prod)prod.open(x,add,t('Добавить к заявке','Додати до запиту'));else step.lastElementChild.click();
  });
  info.append(name,sku);if(prod)prod.thumb(info,x);else window.evlinePartSketch?.(info,x);
  const choice=selected.get(x.sku)||{key:x.sku,titles:[x.title,x.uk||x.title],name:[x.car,name.textContent,x.sku].join(' · '),car:x.car,qty:0};
  const step=stepper(choice,()=>{if(sto)edit();picked();catalogActions()});
  row.append(info,step);matches.append(row);
 }
 if(!found.length)window.evFallback(matches,q.value);
 $('#more').hidden=found.length<=limit;
 catalogActions();
}
$('#more').onclick=()=>{limit+=9;render()};
q.oninput=()=>{limit=9;render();$('#results').scrollTop=0};
async function openCatalog(){
 q.value='';photoMode=false;limit=9;if(!sto)edit();catalog.showModal();$('#results').scrollTop=0;
 if(matchMedia('(min-width:760px)').matches)q.focus();
 render();
 if(!items){
  matches.textContent=t('Загружаем…','Завантажуємо…');
  try{const data=await window.evReadCatalog();items=prod?await prod.enrich(data.items):data.items;render()}
  catch{matches.textContent=t('Каталог недоступен. Оставьте запрос.','Каталог недоступний. Залиште запит.')}
 }
}
all('[data-catalog]').forEach(b=>b.onclick=openCatalog);
all('[data-order]').forEach(b=>b.onclick=()=>{orders=true;show(+b.dataset.order-1);gallery.showModal()});
all('[data-dir]').forEach(b=>b.onclick=()=>$('.film').scrollBy({left:+b.dataset.dir*($('.film').clientWidth+parseFloat(getComputedStyle($('.film')).columnGap)),behavior:'smooth'}));
let refreshBack=()=>{};
all('.switch button').forEach((b,i)=>b.onclick=()=>{
 all('.switch button').forEach(o=>o.setAttribute('aria-pressed',String(b===o)));
 $('#stock').hidden=!i;$('#import').hidden=!!i;refreshBack();
});
all('[data-example]').forEach((b,index)=>{

 b.onclick=()=>addExample(b.querySelector('small').textContent,b.querySelector('b').textContent,index);
});
if(!sto){
 $('#open-stock').onclick=()=>all('.switch button')[1].click();
 if(location.hash==='#stock'){all('.switch button')[1].click();$('#prices').scrollIntoView()}
}
if(!sto){
 const more=$('#otherMakes'),extra=$('#extraMakes');
 more.onclick=()=>{
   extra.hidden=!extra.hidden;
   more.setAttribute('aria-expanded',String(!extra.hidden));
 };
 $('#customMake').onclick=()=>{
   if(brand&&area.value.trim()&&!norm(area.value).startsWith(norm(brand)))area.value=brand+' '+area.value;
   setBrand('');focusForm();
   if(!area.value.trim())$('#prompt').textContent=t('Укажите марку, модель и деталь','Вкажіть марку, модель і деталь');
 };
 function requestItem(key,car,label,dialog){
   const old=selected.get(key);
   if(!old&&!allowModel(car))return;
   if(dialog)dialog.close();
   if(!old)selected.set(key,{key,car,name:label,qty:1});
   picked();syncCatalogMode();edit();refresh();suggest();
   focusField(car?phone:area);
 }
 function like(img,dialog){
   const id=img.dataset.image;
   const name=img.querySelector('img').alt;
   requestItem('photo:'+id,'',name+t(' · по фото',' · за фото'),dialog);
 }
 all('[data-like]').forEach(b=>b.onclick=()=>like(b.closest('article').querySelector('[data-order]')));
 $('#orderPhoto').onclick=()=>orders?like(all('[data-order]')[position],gallery):
   requestItem('glass:lynk09','Lynk & Co 09',t('Лобовое стекло','Лобове скло')+' · Lynk & Co 09',gallery);
 const stockView=$('#stockView');
 all('[data-stock]').forEach(b=>b.onclick=()=>{
   const sku=b.dataset.stock,car=b.querySelector('small').textContent,name=b.querySelector('b').textContent;
   const photo=stockView.querySelector('img');
   photo.src=b.querySelector('img').src.replace(/-thumb\.\w+$/,'-1080.webp');photo.alt=name;
   stockView.querySelector('h2').textContent=name;
   const details={
     'UFEC-2905100':t('Газомасляный амортизатор · передняя ось','Газомасляний амортизатор · передня вісь')+' · 15064089-00',
     'TA70-2904200BF':t('Передняя подвеска · правая сторона','Передня підвіска · правий бік')+' · 15503812-00',
     '6608238787':t('Центральный фонарь крышки багажника','Центральний ліхтар кришки багажника')+' · 6608447650 / 6608447651'
   };
   stockView.querySelector('p').textContent=car+' · '+sku;
   stockView.querySelector('small').textContent=details[sku]||'';
   stockView.querySelector('strong').textContent=b.querySelector('strong').textContent;
   $('#chooseStock').onclick=()=>requestItem('stock:'+sku,car,[car,name,sku,t('в наличии','у наявності')].join(' · '),stockView);
   stockView.showModal();
 });
}
$('#again').onclick=focusForm;
if(!sto){
$('.review-price').onclick=focusForm;
const railReviews=$('.reviews');
function reviewLimits(){
 const limit=railReviews.scrollWidth-railReviews.clientWidth;
 const frame=railReviews.getBoundingClientRect();
 $('.review-note').hidden=![...railReviews.children].slice(1).some(item=>item.getBoundingClientRect().left < frame.right-16);
 $('#reviews .pair').hidden=limit<2;
 all('[data-review]').forEach(btn=>btn.disabled=+btn.dataset.review<0?railReviews.scrollLeft<2:railReviews.scrollLeft>=limit-2);
}
all('[data-review]').forEach(btn=>btn.onclick=()=>railReviews.scrollBy({left:+btn.dataset.review*(railReviews.firstElementChild.getBoundingClientRect().width+parseFloat(getComputedStyle(railReviews).columnGap)),behavior:'smooth'}));
railReviews.addEventListener('scroll',reviewLimits,{passive:true});
window.addEventListener('resize',reviewLimits);
reviewLimits();
const back=document.createElement('button');back.id='returnQuote';back.textContent=t('К заявке ↑','До заявки ↑');back.hidden=true;back.onclick=focusForm;
document.body.append(back);
const panel=$('.panel'),again=$('#again'),services=$('#program'),faq=$('.faq'),offers=all('.shelf .offer,.proof .photos button');
const noCover=all('.work .rail,.film,.reviews,.shelf .switch,.shelf .rail,.proof-links,.check-photo,#reviews,.review-price,.review-note');
function updateBack(){
 const blocksText=noCover.some(el=>{
  const r=el.getBoundingClientRect();
  return r.right>innerWidth-150&&r.top<innerHeight-5&&r.bottom>innerHeight-82;
 });
 const obstructsPrice=offers.some(el=>{
  const rect=el.getBoundingClientRect();
  return rect.right>innerWidth-140&&rect.bottom>innerHeight-76&&rect.bottom<innerHeight+(el.hasAttribute("data-photo")?75:48);
 });
 const coversServicesOrFAQ=services.getBoundingClientRect().top<innerHeight-12&&faq.getBoundingClientRect().bottom>innerHeight-76;
 back.hidden=blocksText||coversServicesOrFAQ||panel.getBoundingClientRect().bottom>0||again.getBoundingClientRect().bottom<innerHeight||obstructsPrice;
}
refreshBack=updateBack;
new IntersectionObserver(updateBack).observe($('.panel'));
new IntersectionObserver(updateBack).observe($('.closing'));
window.addEventListener('resize',updateBack);
faq.addEventListener('toggle',updateBack,true);
window.addEventListener('scroll',updateBack,{passive:true});
}
choose(sto?2:0);setInterval(hours,60000);
const missingFiles=new Set();
function remind(){
 const box=$('#missing-files');
 box.hidden=!missingFiles.size;
 box.replaceChildren();
 if(box.hidden)return;
 const text=document.createElement('span');
 text.textContent=t('Прикрепите заново: ','Прикріпіть знову: ')+[...missingFiles].join(', ');
 box.append(text,button(t('Без этих файлов','Без цих файлів'),()=>{missingFiles.clear();remind();error.textContent=''}));
}
const DRAFT=sto?'evline_sto_draft':'evline_draft',PHONE_KEY='evline_phone';
function saveDraft(){
 if(form.dataset.accepted)return;
 try{
  sessionStorage.setItem(DRAFT,JSON.stringify({
   attachments:[...missingFiles,...Array.from(files.values(),file=>file.name)],
   area:area.value,vin:vin.value,vinOpen:!vin.hidden,
   brand,mode,help,declined,automatic,
   selected:[...selected.entries()].map(([k,v])=>[k,{key:v.key,index:v.index,titles:v.titles,name:v.name,car:v.car,qty:v.qty}])
  }));
 }catch{}
 try{sessionStorage.setItem(PHONE_KEY,phone.value)}catch{}
}
function restoreDraft(){
 try{
  const p=sessionStorage.getItem(PHONE_KEY);if(p&&!phone.value)phone.value=p;
  const raw=sessionStorage.getItem(DRAFT);if(!raw)return;
  const d=JSON.parse(raw);
  for(const name of d.attachments||[])missingFiles.add(name);
  remind();
  if(d.area)area.value=d.area;
  if(d.vin){
   vin.value=d.vin;
   {
    vin.hidden=!d.vinOpen;
    const btn=$('#add-vin');
    btn.setAttribute('aria-expanded',String(!vin.hidden));
    btn.lastChild.textContent=d.vinOpen?' VIN':' VIN …'+d.vin.trim().slice(-4);
   }
  }
  if(d.brand)setBrand(d.brand);
  if(d.help){help=true;toggle.setAttribute('aria-pressed','true');$('#inspection-note').hidden=false}
  declined=!!d.declined;automatic=!!d.automatic;
  if(Array.isArray(d.selected)){
   for(const [k,v] of d.selected){
    if(!sto&&k.startsWith('photo:')){
     const photo=all('[data-order]').find(b=>b.dataset.image===k.slice(6));
     if(photo)v.name=photo.querySelector('img').alt+t(' · по фото',' · за фото');
    }
    if(!sto&&k.startsWith('stock:')){
     const card=all('[data-stock]').find(b=>b.dataset.stock===k.slice(6));
     if(card)v.name=[v.car,card.querySelector('b').textContent,card.dataset.stock,t('в наличии','у наявності')].join(' · ');
    }
    if(k==='glass:lynk09')v.name=t('Лобовое стекло','Лобове скло')+' · Lynk & Co 09';
    if(v.titles)v.name=[v.car,v.titles[ru?0:1],v.key].join(' · ');
    const example=all('[data-example]')[v.index];
    if(example)v.name=v.car+' · '+example.querySelector('b').textContent;
    selected.set(k,v);
   }
   if(selected.size)picked();
  }
  if(!sto&&typeof d.mode==='number'&&d.mode!==mode)choose(d.mode);
  refresh();suggest();hours();
 }catch{}
}

restoreDraft();
form.addEventListener('input',saveDraft);
document.addEventListener('click',saveDraft);
catalog.addEventListener('close',saveDraft);
addEventListener('pagehide',saveDraft);
addEventListener('pageshow',e=>{
 if(e.persisted)try{phone.value=sessionStorage.getItem(PHONE_KEY)||''}catch{}
});
function warnFiles(e){
 if(form.dataset.accepted)return;
 if(files.size||checking){e.preventDefault();e.returnValue=true}
}
function syncFiles(){
 if(files.size||checking)window.addEventListener('beforeunload',warnFiles);
 else window.removeEventListener('beforeunload',warnFiles);
}
window.addEventListener('pageshow',syncFiles);
document.addEventListener('click',e=>{
 const a=e.target.closest('a[href]');
 if(form.dataset.accepted||!(files.size||checking)||!a||e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||a.target==='_blank'||!/^https?:$/.test(a.protocol)||a.getAttribute('href').startsWith('#'))return;
 if(!confirm(t('После перехода файлы нужно будет добавить заново. Продолжить?','Після переходу файли потрібно буде додати знову. Продовжити?')))return e.preventDefault();
 window.removeEventListener('beforeunload',warnFiles);
 setTimeout(syncFiles,1500);
});
async function readableImage(file){
 const isImage=/^image\//.test(file.type)||/\.(png|jpe?g|gif|webp|avif|heic|heif|bmp|tiff?)$/i.test(file.name);
 if(!isImage)return true;
 const url=URL.createObjectURL(file);
 const img=new Image();
 img.decoding='async';
 img.src=url;
 try{
  await img.decode();
  return img.naturalWidth>0&&img.naturalHeight>0;
 }catch{
  return false;
 }finally{
  URL.revokeObjectURL(url);
  img.src='';
 }
}
if(sto){
const tabs=all('[data-sto-tab]'),partner=$('#partner'),garage=$('#garage'),pphone=$('#partner-phone');
const STO_TAB='evline_sto_tab',PARTNER_DRAFT='evline_sto_partner';
let tab='quote';
function showTab(name){
 tab=name;
 if(name==='partner')pphone.value=phone.value;
 tabs.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.stoTab===name)));
 form.hidden=name!=='quote'||!result.hidden;
 partner.hidden=name!=='partner'||!result.hidden;
 try{sessionStorage.setItem(STO_TAB,name)}catch{}
 error.textContent='';
 if(name==='quote')refresh();
}
tabs.forEach(b=>b.onclick=()=>{result.hidden=true;showTab(b.dataset.stoTab)});
function syncPhone(from,to){to.value=from.value;markPhone(false);try{sessionStorage.setItem(PHONE_KEY,from.value)}catch{}}
phone.addEventListener('input',()=>syncPhone(phone,pphone));
pphone.addEventListener('input',()=>syncPhone(pphone,phone));
function savePartner(){
 try{sessionStorage.setItem(PARTNER_DRAFT,JSON.stringify({garage:garage.value}))}catch{}
}
garage.addEventListener('input',savePartner);
function restorePartner(){
 try{
  const raw=sessionStorage.getItem(PARTNER_DRAFT);
  if(raw){const d=JSON.parse(raw);if(d.garage)garage.value=d.garage}
  const p=sessionStorage.getItem(PHONE_KEY);if(p){phone.value=p;pphone.value=p}
  const saved=sessionStorage.getItem(STO_TAB);if(saved==='partner')tab='partner';
 }catch{}
}

const partnerError=$('#partner-error');
function flag(field,msg){
 partnerError.textContent=msg;
 field.setAttribute('aria-invalid','true');
 field.focus();
}
partner.oninput=()=>{partnerError.textContent='';garage.removeAttribute('aria-invalid');pphone.removeAttribute('aria-invalid')};
partner.onsubmit=async e=>{
 e.preventDefault();
 if(!garage.value.trim())return flag(garage,t('Укажите название СТО','Вкажіть назву СТО'));
 syncPhone(pphone,phone);
 if(!validPhone())return flag(pphone,t('Проверьте номер телефона','Перевірте номер телефону'));
 savePartner();
 $('#result h2').textContent=t('Заявка на партнёрство','Заявка на партнерство');
 $('#result p').textContent=t('Обсудим оптовые цены и условия поставок.','Обговоримо гуртові ціни й умови постачання.');
 $('#summary').textContent=[garage.value.trim(),pphone.value.trim()].join('\n');
 if(!await window.sendRequest(partner,{kind:'sto',phone:pphone.value.trim(),draft:PARTNER_DRAFT,message:$('#result h2').textContent+' — '+garage.value.trim()}))return;
 partner.hidden=true;result.hidden=false;result.focus({preventScroll:true});result.scrollIntoView({block:'center'});
};
$('#edit').onclick=()=>{
 result.hidden=true;showTab(tab);
 focusField(tab==='partner'?garage:area);
};
$('#join').onclick=()=>{result.hidden=true;showTab('partner');focusField(garage)};
window.addEventListener('pageshow',()=>{pphone.value=phone.value});
restorePartner();showTab(tab);
$('footer a[href="#quote"]').onclick=e=>{
 e.preventDefault();result.hidden=true;showTab(tab);
 focusField(tab==='partner'?garage:area);
};
}
if(!sto){
 const incoming=new URLSearchParams(location.search).get('make');
 if(['BYD','ZEEKR'].includes(incoming)&&brand!==incoming){
  const draft=area.value.trim()||vin.value.trim()||selected.size||files.size||missingFiles.size;
  if(!draft||confirm(t('Сохранить заполненную заявку и сменить марку на ','Зберегти заповнений запит і змінити марку на ')+incoming+'?'))setBrand(incoming);
  const url=new URL(location.href);url.searchParams.delete('make');history.replaceState(null,'',url);
 }
}
})();
