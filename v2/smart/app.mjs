import {build} from './order.mjs';
import {inspect,vinHint,stock} from './engine.mjs';
import {sheet,read,load,similar} from './reader.mjs';
const $=s=>document.querySelector(s),need=$('#need'),vin=$('#vin'),model=$('#model'),tel=$('#tel'),auto=$('#auto');
const el=(tag,parent,text='',cls='')=>{const x=document.createElement(tag);x.textContent=text;if(cls)x.className=cls;parent.append(x);return x};
const btn=(p,t,fn,c='')=>{const x=el('button',p,t,c);x.onclick=fn;return x};
const icon=(p,n)=>{const ns='http://www.w3.org/2000/svg',s=document.createElementNS(ns,'svg');s.setAttribute('aria-hidden','true');p.append(s);if(n==='edit'){let path=document.createElementNS(ns,'path');path.setAttribute('d','M14 5l5 5m-16 11 5-1L21 7a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0L4 16Z');s.setAttribute('viewBox','0 0 24 24');s.append(path)}else{const u=document.createElementNS(ns,'use');u.setAttribute('href','/v2/icons.svg#'+n);s.append(u)}};
function thumb(p,src,alt=''){let img=el('img',p);img.src=src;img.alt=alt;return img}
const labelSrc='/assets/images/stock/zeekr-6608238787-marking.jpg';
const cases=[
 ['Бампер для BYD','Уточнить передний или задний','BYD Song Plus, бампер','PackageCheck'],
 ['Фото маркировки','Считать номер с бирки','',labelSrc,'tag'],
 ['Список от СТО','Распознать четыре позиции','',sheet(),'list'],
 ['Запрос по артикулу','Найти товар из каталога','6608238787',stock[0].img],
 ['Накладка бампера','Отдельный элемент на украинском','Нижня накладка заднього бампера','ScanLine'],
 ['Фото без номера','Сравнить с фото из каталога','',stock[2].img,'part'],
 ['Несколько деталей','Кузов и подвеска','Бампер передний, рычаг передний левый, накладка арки, фара передняя левая','Contract'],
 ['Диски','Уточнить тип детали','Диски','Plus'],
 ['Проверка стороны','Описание расходится с номером','Denza N7 левый рычаг TA70-2904200BF',stock[1].img],
 ['Блок управления','Запчасть внутри автомобиля','Блок управления пневмоподвеской','ScanLine'],
 ['Артикул под заказ','Номер из заявки без названия','1ED.915.691J','PackageCheck'],
 ['Проверка модели','Сверить N9 и N7','Denza N9, TA70-2904200BF',stock[1].img],
 ['Список без запятых','Разобрать четыре детали','Капот бампер крыло фара','Contract']
];
let media=[],answers=new Map(),lines=[],selected=-1,dirty=false,order,openAll=false;
const generic='Цену и совместимость уточнит менеджер';
const draftKey='smart:request:2';
function mark(){dirty=true;$('#issue').textContent=''}
function save(){
 try{
  if(!dirty){sessionStorage.removeItem(draftKey);return}
  sessionStorage.setItem(draftKey,JSON.stringify({text:need.value,model:model.value,tel:tel.value,vin:vin.value,auto:!auto.hidden,
   answers:[...answers].filter(([key])=>key.startsWith('[0,')),attachments:media.length+Number(!!$('#media .restored')),files:[$('#media .restored p')?.textContent,...media.map(f=>f.ok?f.value:f.proposal||'')].filter(Boolean)}));
 }catch{}
}
function resize(){
 need.style.height='auto';need.style.overflowY='hidden';
 need.style.height=Math.min(215,need.scrollHeight+2)+'px';
 if(need.scrollHeight>need.clientHeight+1)need.style.overflowY='auto';
}
function reveal(){
 auto.hidden=!auto.hidden;
 $('#addcar').setAttribute('aria-expanded',!auto.hidden);
 if(!auto.hidden)model.focus();
 render()
}
$('#addcar').onclick=reveal;
function focusLine(row){
 const node=row.source?row.source.field:need;
 if(row.source?.fold)row.source.fold.open=true;
 if(!node)return;
 node.focus();node.setSelectionRange(row.start,row.start+row.raw.length);
 node.scrollIntoView({block:'center'})
}
const hasDetail=()=>media.length||lines.some(l=>l.answer!=='Телефон'&&!/^(?:\+?380\d{9}|0\d{9}|[A-HJ-NPR-Z0-9]{17})$/i.test(l.raw.replace(/[\s()-]/g,''))&&/[\p{L}\d]/u.test(l.raw)&&!/^Похоже на телефон/.test(l.info));
function render(){
 resize();save();
 for(const file of media)delete file.choiceKey;
 order=build(need.value,model.value,media,answers);lines=order.lines;
 document.body.classList.toggle('compact',!!(media.length||lines.length>1||!auto.hidden));
 $('#addcar').classList.toggle('active',!auto.hidden);
 $('#addcar').lastChild.textContent=!auto.hidden?'Скрыть авто':model.value||vin.value?'Изменить авто':'Авто или VIN';
 const {cars,link}=order;
 const sug=$('#suggest'),out=$('#results');sug.replaceChildren();out.replaceChildren();
 $('#clear').hidden=!(dirty||need.value||media.length||model.value||tel.value||vin.value);
 const question=link||(!lines.some(l=>l.answer)&&lines.find(l=>l.ask));
 if(question){
  if((link||lines.length>1)&&question.raw)el('small',sug,question.raw);
  el('strong',sug,question.ask);
  const opts=el('div',sug,'','options');
  question.options.forEach((v,i)=>btn(opts,question.labels?.[i]||v,()=>{
   if(v==='Телефон'&&!tel.value)tel.value=question.raw;
   answers.set(question.k,v);mark();render()
  }))
 }
 const priced=lines.filter(l=>l.price);
 if((auto.hidden||!model.value)&&cars.length===1&&!need.value.toLowerCase().includes(cars[0].toLowerCase())&&!lines.some(l=>l.item))el('small',out,cars[0],'note');
 if(!link?.diff&&lines.length>1)el('h3',out,'Детали в заявке · '+lines.length);
 const show=link?.diff?[]:lines.length>5&&!openAll?lines.slice(0,4):lines;
 for(const line of show){
  if(lines.length===1&&!line.answer&&!line.price&&!line.link&&(line.info===generic||line===question)&&!line.source)continue;
  const row=el('div',out,'','row '+line.kind);
  if(line.item)thumb(row,line.item.img,line.item.title);
  const body=el('div',row);
  el('strong',body,[cars.length>1?line.car:'',line.label].filter(Boolean).join(' · '));
  if(line.info!==generic&&line.kind!=='estimate'&&!(link&&line.info==='Проверим связь с биркой.'))el('small',body,line.info);
  if(line.link)el('small',body,line.link);
  if(line.price)el('b',row,line.price);
  if(line.answer)btn(body,'Изменить ответ',()=>{answers.delete(line.k);mark();render();sug.querySelector('button')?.focus()},'revise');
  const edit=btn(row,'',()=>focusLine(line));edit.setAttribute('aria-label','Изменить '+line.label);icon(edit,'edit')
 }
 for(const file of media)if(file.choiceKey){
    const key=file.choiceKey;
    btn(out,'Изменить выбор по фото '+file.id,()=>{answers.delete(key);mark();render();sug.querySelector('button')?.focus()});
  }
 if(lines.length>5)btn(out,openAll?'Свернуть список':'Все позиции ('+lines.length+')',()=>{openAll=!openAll;render()});
 if(priced.length){
  el('small',out,'Цена за штуку. Совместимость проверим по VIN.'+(priced.length<lines.length?' Остальное уточним.':''),'note');
 }else if(lines.length>1&&!link)el('small',out,generic+'.','note');
 $('#vstatus').textContent=vinHint(vin.value);$('#vstatus').className=/^(В VIN|Проверьте)/.test(vinHint(vin.value))?'bad':'';
 $('#finish').disabled=!(need.value.trim()||media.length||vin.value.trim()||model.value.trim());
}
for(const field of [need,model,vin,tel])field.oninput=()=>{mark();render()};
window.addEventListener('resize',resize);
function keyboard(){
 const editing=document.activeElement?.matches('input,textarea');
 document.body.classList.toggle('typing',!!editing&&window.visualViewport?.height<innerHeight*.82);
}
window.visualViewport?.addEventListener('resize',keyboard);
document.addEventListener('focusin',keyboard);
document.addEventListener('focusout',keyboard);

let generation=0;
function reset(){
 generation++;seq=0;
 media.forEach(f=>{if(f.src.startsWith('blob:'))URL.revokeObjectURL(f.src)});media=[];answers.clear();[need,model,vin,tel].forEach(e=>e.value='');
 openAll=false;auto.hidden=true;$('#addcar').setAttribute('aria-expanded','false');$('#issue').textContent='';$('#error').textContent='';$('#media').replaceChildren();dirty=false
}
function choose(i){
 reset();selected=i;
 [...$('#cases').children].forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
 $('#examples').close();
 if(i>=0){
  const [,,text,src,type]=cases[i];need.value=text;
  if(type)add(src,type,type==='tag'?[176/675,324/900,184/675,80/900]:null)
 }
 render();
 if(i<0&&document.activeElement?.id==='yes')need.focus();
 if(innerWidth<=900&&scrollY>170)document.querySelector('.start').scrollIntoView({block:'start'})
}
function change(i){
 $('#examples').close();
 if(!dirty)return choose(i);
 $('#question').textContent=i<0?'Очистить форму?':'Открыть другой пример?';
 $('#yes').onclick=()=>{$('#confirm').close();choose(i)};
 $('#confirm').showModal()
}
$('#clear').onclick=()=>change(-1);
$('#expand').onclick=()=>{$('#examples').showModal();$('#examples').scrollTop=0};
cases.forEach(([name,note,,url],i)=>{
 const b=btn($('#cases'),'',()=>change(i)),tile=el('i',b);
 if(url.startsWith('/')||url.startsWith('data:'))thumb(tile,url);else icon(tile,url);
 const label=el('span',b,name);el('small',label,note);icon(b,'ChevronRight')
});
let seq=0;
function add(src,type='',rect=null){
 const file={src,id:++seq,rect,type,ok:false,value:'',node:el('div',$('#media'),'','file'),present:()=>media.includes(file)};
 media.push(file);paint(file);render();
 if(type==='list'||type==='tag')scan(file,type==='list');
 else similar(src).then(name=>{if(name&&file.present()&&!file.busy&&!file.method){file.method='photo';file.proposal=name;paint(file)}}).catch(()=>{});
}
function preview(root,f){
 const pic=btn(root,'',()=>view(f),'crop');pic.setAttribute('aria-label','Увеличить бирку');
 const canvas=el('canvas',pic);
 const [x,y,w,h]=f.rect||[0,0,1,1];
 load(f.src).then(im=>{
  const iw=im.naturalWidth,ih=im.naturalHeight,ratio=Math.min(900/(iw*w),430/(ih*h));
  canvas.width=Math.max(1,iw*w*ratio);canvas.height=Math.max(1,ih*h*ratio);
  canvas.getContext('2d').drawImage(im,x*iw,y*ih,w*iw,h*ih,0,0,canvas.width,canvas.height)
 }).catch(()=>pic.remove())
}
function paint(f){
 const root=f.node;root.replaceChildren();f.fold=null;f.field=null;
 const cap=el('div',root,'','caption');
 if(f.pdf)icon(cap,'Paperclip');else thumb(btn(cap,'',()=>view(f)),f.src,'Увеличить фото и выделить текст');
 const desc=el('div',cap);el('strong',desc,f.pdf?f.pdf:f.type==='list'?'Учебный список СТО':f.type==='tag'?'Бирка Zeekr':'Фото '+f.id);
 if(f.ok)el('small',desc,'Добавлено в заявку');
 if(!f.busy&&!f.pdf&&!f.ok)btn(desc,'Выделить надпись',()=>view(f));
 const remove=btn(cap,'×',()=>{media=media.filter(x=>x!==f);root.remove();if(f.src.startsWith('blob:'))URL.revokeObjectURL(f.src);mark();render()},'close');
 remove.setAttribute('aria-label',f.pdf?'Удалить PDF':'Удалить фото');
 if(f.pdf){el('small',root,'PDF приложен для ручной проверки.');return}
 if(f.busy){f.progress=el('small',root,'Читаем на устройстве…');if(!f.method)return}
 if(f.notice)el('small',root,f.notice);
 if(f.next){
  el('small',root,'Прочитали иначе. Заменить текст?\n'+f.next.proposal);
  const choices=el('div',root,'','actions');
  btn(choices,'Заменить',()=>{Object.assign(f,f.next,{ok:false,next:null});mark();paint(f);render()},'accept');
  btn(choices,'Оставить прежний',()=>{f.next=null;paint(f);render()});
 }
 if(f.method){
  if(f.method==='photo'&&!f.ok)el('small',root,'Похоже на снимок из каталога. Проверьте название.');
  let content=root;
  if(f.ok){content=f.fold=el('details',root);el('summary',content,'Проверено · изменить');if(f.busy)content.open=true}
  if(f.method==='tag')preview(content,f);
  if(!f.proposal&&!f.ok)el('small',root,'Надпись не разобрать. Можно ввести вручную.');
  const label=el('label',content),title=el('span',label,f.ok?'Текст в заявке':f.method==='list'?'Проверьте список':f.method==='photo'?'Это ваша деталь?':'Проверьте артикул');
  const field=f.field=el('textarea',label);field.rows=f.method==='list'?Math.min(7,Math.max(3,(f.proposal||'').split('\n').length)):1;
  field.value=f.ok?f.value:f.proposal||'';field.placeholder=f.method==='list'?'Введите список':'Введите номер или название';
  const bar=el('div',content,'','actions');
  const apply=btn(bar,'',()=>{
   if(!field.value.trim())return;
   f.rev=(f.rev||0)+1;f.value=field.value;f.proposal=f.value;f.ok=true;f.next=null;f.notice='';mark();paint(f);render()
  },'accept');
  function sync(){
    apply.hidden=f.ok;apply.disabled=!field.value.trim();
    const n=inspect(field.value).lines.length;
    apply.textContent=f.method==='list'?'Добавить в заявку'+(n?' · '+n:''):f.method==='tag'?'Номер верный':'Добавить деталь';
  }
  field.oninput=()=>{
   f.rev=(f.rev||0)+1;f.ok=false;f.next=null;f.proposal=field.value;
   if(f.fold)f.fold.querySelector('summary').textContent='Есть изменения';
   desc.querySelector('small')?.remove();title.textContent=f.method==='tag'?'Проверьте исправленный номер':'Проверьте изменения';
   if(choicesNode){choicesNode.previousElementSibling?.remove();choicesNode.remove()}
   mark();sync();render()
  };
  const choicesNode=f.next?root.querySelector('.actions'):null;
  sync();
  btn(bar,'Только фото',()=>{f.ok=false;f.method='';f.declined=true;f.proposal='';f.next=null;f.rev=(f.rev||0)+1;paint(f);mark();render()});
  if(f.method!=='photo')btn(bar,'Перечитать',()=>scan(f,f.method==='list'),'repeat').disabled=!!f.busy;
 }else{
  el('small',root,'Фото приложено. Деталь проверит менеджер.');
  const actions=el('div',root,'','actions');btn(actions,'Прочитать номер',()=>scan(f,false));btn(actions,'Список СТО',()=>scan(f,true))
 }
}
async function scan(f,list){
 if(f.busy)return;
 const revision=f.rev||0;
 f.busy=true;f.notice='';f.next=null;paint(f);render();
 try{
  const r=await read(f,list,n=>{if(f.present())f.progress.textContent='Читаем на устройстве · '+n+'%'});
  if(!f.present()||!r||(f.rev||0)!==revision)return;
  const next={raw:r.text,proposal:r.proposal,method:list?'list':'tag',declined:false};
  if(!r.proposal&&f.proposal)f.notice='Не прочитали. Прежний текст сохранён.';
  else if(f.proposal&&r.proposal!==f.proposal)f.next=next;
  else if(!f.proposal)Object.assign(f,next);
  else f.notice='Текст совпал.';
 }catch{f.notice=f.proposal?'Не прочитали. Прежний текст сохранён.':'Не удалось прочитать. Фото осталось в заявке.'}
 finally{f.busy=false;if(f.present()){
  if((f.rev||0)===revision){paint(f);render()}
  else{
   f.progress?.remove();
   const repeat=f.node.querySelector('.repeat');if(repeat)repeat.disabled=false;
  }
 }}
}

const viewer=$('#viewer'),pic=$('#pic'),box=$('#pic i');
let current,drag;
function markBox(r){
 box.hidden=!r;
 if(r)[box.style.left,box.style.top,box.style.width,box.style.height]=r.map(n=>n*100+'%')
}
function view(f){current=f;$('#pic img').src=f.src;markBox(f.rect);viewer.showModal()}
function point(e){let b=pic.getBoundingClientRect();return [(e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height].map(v=>Math.min(1,Math.max(0,v)))}
pic.onpointerdown=e=>{pic.setPointerCapture(e.pointerId);drag=point(e)};
pic.onpointermove=e=>{if(!drag)return;let [x,y]=point(e),[a,b]=drag;let r=[Math.min(x,a),Math.min(y,b),Math.abs(x-a),Math.abs(y-b)];if(r[2]>.03&&r[3]>.012){current.rect=r;markBox(r)}};
pic.onpointerup=pic.onpointercancel=()=>drag=null;
$('#whole').onclick=()=>{current.rect=null;markBox(null)};
$('#scan').onclick=()=>{viewer.close();scan(current,current.method==='list'||current.type==='list')};
async function receive(files){

 const before=generation;
 $('#error').textContent='';
 for(const file of files){
 if(media.length>=5){$('#error').textContent='Можно добавить до пяти файлов.';break}
 if(file.type==='application/pdf'&&file.size<=15*1024*1024){
   const f={id:++seq,src:URL.createObjectURL(file),pdf:file.name,node:el('div',$('#media'),'','file')};media.push(f);mark();paint(f);render();continue
 }
 if(!file.type.startsWith('image/')||file.size>15*1024*1024){$('#error').textContent='Выберите фото или PDF до 15 МБ.';continue}
 const src=URL.createObjectURL(file);
 try{const dim=await load(src);if(before!==generation){URL.revokeObjectURL(src);return}
   mark();add(src);
   if(dim.width===675&&dim.height===900){
    const f=media.at(-1),ref=await fetch(labelSrc).then(r=>r.blob());
    if(f.present()&&file.size===ref.size&&await file.slice(0,512).text()===await ref.slice(0,512).text()&&!f.rect)f.rect=[176/675,324/900,184/675,80/900];
   }
  }catch{URL.revokeObjectURL(src);$('#error').textContent='Не удалось открыть снимок. Попробуйте JPEG или PNG.'}
 }
}
$('#photo').onclick=()=>$('#upload').click();
$('#upload').onchange=e=>{receive([...e.target.files]);e.target.value=''};
document.addEventListener('paste',e=>{if(e.clipboardData.files.length){e.preventDefault();receive([...e.clipboardData.files])}});
document.ondragover=e=>{e.preventDefault();$('#entry').classList.add('over')};
document.ondragleave=()=>$('#entry').classList.remove('over');
document.ondrop=e=>{e.preventDefault();document.ondragleave();receive([...e.dataTransfer.files])};
for(const d of document.querySelectorAll('dialog'))d.querySelector('.close').onclick=()=>d.close();
$('#back').onclick=()=>$('#summary').close();
$('#finish').onclick=()=>{
 const issue=$('#issue');
 const alert=(message,target)=>{target.focus();issue.textContent=message;issue.scrollIntoView({block:'nearest'})};
 if($('#media .restored')){
  $('#media .restored').open=true;
  return alert('Добавьте сохранённый текст или уберите его из черновика.',$('#media .restored button'))
 }
 if(!hasDetail())return alert('Добавьте название детали, артикул или фото.',need);
 if(!tel.value.trim()){
  alert('Укажите телефон, чтобы мы ответили.',tel);
  btn(issue,'Подставить пример',()=>{tel.value='+380 00 000 00 00';mark();render();$('#finish').focus()});
  return;
 }
 if(!/^\+?[()\s\d-]+$/.test(tel.value.trim())||!/^\d{9,15}$/.test(tel.value.replace(/\D/g,'')))return alert('Проверьте номер телефона.',tel);
 const root=$('#recap');root.replaceChildren();
 const contact=[order.cars.length===1?order.cars[0]:'',vin.value?'VIN '+vin.value:'',tel.value].filter(Boolean).join(' · ');
 el('p',root,'Демоверсия. Ничего не отправлено.');
 if(contact)el('h3',root,contact);
 const list=el('ol',root),items=[];
 for(const l of lines){
  const text=[order.cars.length>1?l.car:'',l.label,l.price,l.info===generic||l.kind==='estimate'?'':l.info,l.link].filter(Boolean).join(' · ');
  items.push(text);el('li',list,text)
 }
 if(lines.some(l=>l.price))el('small',root,'Цены за штуку из демокаталога. Совместимость требует проверки.');
 if(lines.some(l=>!l.price))el('small',root,'Остальные условия уточнит менеджер.');
 const src=['Исходный запрос',need.value||'Только вложения'];
 if(model.value)src.push('Авто · '+model.value);
 if(media.length)el('h3',root,'Вложения · '+media.length);
 for(const f of media){
  const name=f.pdf||'Фото '+f.id;
  if(f.pdf){el('small',root,name+' · PDF');src.push('PDF · '+name);continue}
  thumb(root,f.src,name);
  const status=f.ok?'Подтверждено':f.proposal&&!f.declined?'Без подтверждения · проверить вручную':'Только фото';
  if(!f.ok)el('small',root,status+(f.proposal&&!f.declined?' · '+f.proposal:''));
  src.push(name+' · '+status);
  if(f.raw&&!f.declined)src.push('Прочитано на фото · '+f.raw);
  if(f.proposal&&!f.declined)src.push((f.ok?'Подтверждено · ':'Не проверено · ')+f.proposal);
 }
 if(vin.value)src.push(vinHint(vin.value));
 if(order.link)src.push('Расхождение · '+(order.link.diff?order.link.labels.join(' / '):order.link.raw));
 for(const l of lines)if(l.answer||l.ask||l.link)src.push([l.raw,l.answer?'Ответ — '+l.answer:'',l.ask?'Уточнить — '+l.ask:'',l.link].filter(Boolean).join(' · '));
 const d=el('details',root);el('summary',d,'Что увидит менеджер');
 el('p',d,src.join('\n'));
 $('#copy').onclick=async()=>{try{await navigator.clipboard.writeText([contact,...items,...src].filter(Boolean).join('\n'));$('#copied').textContent=media.length?'Скопирован только текст, без вложений.':'Текст скопирован'}catch{d.open=true;let range=document.createRange();range.selectNodeContents(root);getSelection().removeAllRanges();getSelection().addRange(range);$('#copied').textContent='Выделили текст для копирования'}};
 $('#copied').textContent='';$('#summary').showModal();$('#summary').scrollTop=0;
};
need.addEventListener('focus',()=>{if(!dirty&&selected>=0&&need.value)need.select()});
const exampleIndex=()=>['bumper','photo','list','sku','trim','part','mix','discs','conflict','block','code','denza','spaces'].indexOf(location.hash.slice(1));
window.addEventListener('hashchange',()=>change(exampleIndex()));
let prior;
try{prior=JSON.parse(sessionStorage.getItem(draftKey))}catch{}
if(prior&&performance.getEntriesByType('navigation')[0]?.type==='reload'){
 need.value=prior.text;model.value=prior.model;tel.value=prior.tel||'';vin.value=prior.vin||'';auto.hidden=!prior.auto;answers=new Map(prior.answers);
 $('#addcar').setAttribute('aria-expanded',prior.auto);mark();
 if(prior.attachments){
  $('#error').textContent='Прикрепите файлы заново.';
  if(prior.files.length){
   const d=el('details',$('#media'),'','restored');el('summary',d,'Сохранённый текст с фото');
   const draft=el('p',d,prior.files.join('\n'));
   draft.style.whiteSpace='pre-wrap';draft.style.overflowWrap='anywhere';
   btn(d,'Добавить в запрос',()=>{need.value=[need.value,draft.textContent].filter(Boolean).join('\n');d.remove();mark();render()});
   btn(d,'Убрать из черновика',()=>{d.remove();mark();render()});
  }
 }
 render();
}else choose(exampleIndex());
