import {inspect,analyse,vinHint,stock} from './engine.mjs';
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
 ['Артикул под заказ','Номер из заявки без названия','1ED.915.691J','PackageCheck']
];
let media=[],answers=new Map(),lines=[],selected=-1,dirty=false;
function mark(){dirty=true}
need.addEventListener('input',()=>{if(selected>=0&&cases[selected][2]){selected=-1;document.querySelectorAll('#cases button').forEach(b=>b.setAttribute('aria-pressed','false'))}});
function resize(){need.style.height='auto';if(need.value)need.style.height=Math.min(230,need.scrollHeight+2)+'px'}
function reveal(){auto.hidden=false;$('#addcar').hidden=true;model.focus()}
$('#addcar').onclick=reveal;
function focusLine(row){
 if(row.source)row.source.fold.open=true;
 const node=row.source?row.source.field:need;
 if(!node)return;
 node.focus();node.setSelectionRange(row.start,row.start+row.raw.length);
 node.scrollIntoView({block:'center'})
}
function render(){
 resize();
 const sources=[{value:need.value},...media.filter(f=>f.ok).map(f=>({value:f.value,source:f}))];
 const groups=sources.map(s=>({...s,...inspect(s.value)}));
 const cars=new Set(groups.flatMap(g=>g.cars)),custom=model.value.trim();
 if(custom)cars.add(inspect(custom).cars[0]||custom);
 const multi=cars.size>1,common=cars.size===1?[...cars][0]:'';
 lines=[];
 for(const group of groups){
 let index=0;
 for(const {raw,car} of group.lines){
   const start=group.value.indexOf(raw,index);index=start+raw.length;
   const k=JSON.stringify([group.source?.id||0,raw,start,car]);
   const answer=answers.get(k);
   const line=analyse(raw,car||common,multi,answer);
   if(custom&&multi){delete line.price;delete line.item;line.kind='warn';line.label=raw;line.info='В запросе разные авто. Сверьте модель.'}
   lines.push({...line,k,raw,source:group.source,start,answer});
 }
 }
 const fromPhoto=lines.find(x=>x.source?.method==='tag'&&x.item);
 if(fromPhoto){
  const diff=lines.find(x=>!x.source&&/^[0-9a-z.\-]{6,18}$/i.test(x.raw)&&/\d{4}/.test(x.raw)&&x.raw.toUpperCase()!==fromPhoto.item.id);
  if(diff){
    fromPhoto.info='Номер на фото отличается от введённого. Сверьте оба номера.';
    fromPhoto.kind='warn';fromPhoto.label=fromPhoto.raw;delete fromPhoto.price;delete fromPhoto.item;
    diff.info=fromPhoto.info;diff.kind='warn';diff.label=diff.raw;delete diff.ask;delete diff.price;delete diff.item;
  }
 }
 const sug=$('#suggest'),out=$('#results');sug.replaceChildren();out.replaceChildren();
 const question=lines.find(l=>l.ask);
 if(question){
  if(lines.length>1)el('small',sug,question.raw);
  el('strong',sug,question.ask);
  const opts=el('div',sug,'','options');
  question.options.forEach(v=>btn(opts,v,()=>{answers.set(question.k,v);mark();render()}))
 }else if(!vin.value&&!common&&!multi&&auto.hidden&&lines.some(l=>l.vehicle)){
  btn(sug,'Для какого авто? Добавить модель или VIN',reveal)
 }else if(!lines.length&&need.value.trim()&&!media.length)el('strong',sug,'Добавьте название детали или фотографию.');
 if(lines.length>1)el('h3',out,'Детали в заявке · '+lines.length);
 for(const line of lines){
  if(line===question&&lines.length===1)continue;
  const row=el('div',out,'','row '+line.kind);
  if(line.item)thumb(row,line.item.img,line.item.title);
  const body=el('div',row);el('strong',body,line.label);
  el('small',body,line.info);
  if(line.item)el('small',body,'Цена в демокаталоге. Совместимость по VIN.');
  if(line.price)el('b',row,line.price);
  let edit=btn(row,'',()=>{answers.delete(line.k);render();focusLine(line)});
  edit.setAttribute('aria-label','Изменить '+line.label);icon(edit,'edit');
 }
 $('#vstatus').textContent=vinHint(vin.value);$('#vstatus').className=vinHint(vin.value).startsWith('В VIN')||vinHint(vin.value).startsWith('Проверьте')?'bad':'';
 $('#finish').disabled=!(need.value.trim()||media.length||vin.value.trim()||model.value.trim());
}
for(const field of [need,model,vin,tel])field.oninput=()=>{mark();render()};
let generation=0;
function reset(){
 generation++;seq=0;
 media.forEach(f=>{if(f.src.startsWith('blob:'))URL.revokeObjectURL(f.src)});media=[];answers.clear();[need,model,vin,tel].forEach(e=>e.value='');
 auto.hidden=true;$('#addcar').hidden=false;$('#error').textContent='';$('#media').replaceChildren();dirty=false
}
function choose(i){
 reset();selected=i;
 [...$('#cases').children].forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
 $('#expand').setAttribute('aria-expanded','false');
 if(i>=0){
  const [,,text,src,type]=cases[i];need.value=text;
  if(type)add(src,type,type==='tag'?[176/675,324/900,184/675,80/900]:null)
 }
 render();
 if(i<0)need.focus();
 if(innerWidth<=900&&scrollY>170)document.querySelector('.start').scrollIntoView({block:'start'})
}
function change(i){
 if(!dirty)return choose(i);
 $('#question').textContent=i<0?'Очистить форму?':'Открыть другой пример?';
 $('#yes').onclick=()=>{$('#confirm').close();choose(i)};
 $('#confirm').showModal()
}
$('#clear').onclick=()=>change(-1);
$('#expand').onclick=e=>e.currentTarget.setAttribute('aria-expanded',e.currentTarget.getAttribute('aria-expanded')==='false');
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
function paint(f){
 const root=f.node;root.replaceChildren();
 const cap=el('div',root,'','caption'),img=btn(cap,'',()=>view(f));
 thumb(img,f.src,'Увеличить фото и выделить текст');
 const desc=el('div',cap);el('strong',desc,f.type==='list'?'Учебный список СТО':f.type==='tag'?'Бирка Zeekr':'Фото '+f.id);
 if(f.ok)el('small',desc,'Добавлено в заявку');
 if(!f.busy&&!f.ok)btn(desc,'Выделить надпись',()=>view(f));
 const remove=btn(cap,'×',()=>{media=media.filter(x=>x!==f);root.remove();if(f.src.startsWith('blob:'))URL.revokeObjectURL(f.src);mark();render()},'close');
 remove.setAttribute('aria-label','Удалить фото');
 if(f.busy){f.progress=el('small',root,'Подготавливаем распознавание…');return}
 if(f.method){
  if(f.method==='photo')el('small',root,'Похоже на снимок из каталога. Проверьте название.');
  if(f.raw&&f.method==='tag'&&!f.ok){const d=el('details',root);el('summary',d,'Что прочитано на бирке');el('p',d,f.raw)}
  let content=root;
  if(f.ok){content=f.fold=el('details',root);el('summary',content,'Подтверждено · изменить')}
  if(!f.proposal&&!f.ok)el('small',root,'Надпись не разобрать. Выделите её или оставьте фото.');
  const label=el('label',content,f.ok?'Текст в заявке':f.method==='list'?'Проверьте список':f.method==='photo'?'Это ваша деталь?':'Проверьте артикул');
  const field=f.field=el('textarea',label);field.rows=f.method==='list'?Math.min(7,Math.max(3,(f.proposal||'').split('\n').length)):1;
  field.value=f.ok?f.value:f.proposal||'';field.placeholder=f.method==='list'?'Введите список':'Укажите вручную';
  field.oninput=()=>{mark();if(f.ok){f.value=field.value;render()}else{f.proposal=field.value;apply.disabled=!field.value.trim()}};
  const bar=el('div',content,'','actions');
  const apply=btn(bar,f.ok?'Убрать из списка':'Подтвердить',()=>{f.value=field.value;f.proposal=f.value;f.ok=!f.ok;mark();paint(f);render()},f.ok?'':'primary');
  apply.disabled=!f.ok&&!field.value.trim();
  if(!f.ok)btn(bar,'Оставить только фото',()=>{f.method='';f.declined=true;paint(f);mark();render()});
 }else{
  if(f.fail||f.declined)el('small',root,'Фото добавлено. Деталь проверит менеджер.');
  else el('small',root,'Что на снимке? Можно оставить фото без распознавания.');
  const a=el('div',root,'','actions');btn(a,'Прочитать номер',()=>scan(f,false));btn(a,'Список СТО',()=>scan(f,true))
 }
}
async function scan(f,list){
 if(f.busy)return;
 if(f.ok&&!window.confirm('Перечитать это фото и заменить его строки после проверки?'))return;
 f.ok=false;f.busy=true;f.method='';f.fail=false;paint(f);render();
 try{
  const r=await read(f,list,n=>{if(f.present())f.progress.textContent='Читаем текст на устройстве · '+n+'%'});
  if(!f.present()||!r)return;
  f.raw=r.text;f.proposal=r.proposal;f.method=list?'list':'tag';
  if(!r.proposal)f.fail=true;
 }catch(e){f.fail=true}
 finally{f.busy=false;if(f.present()){paint(f);render()}}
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
 if(!dirty&&selected>=0){reset();selected=-1;document.querySelectorAll('#cases button').forEach(b=>b.setAttribute('aria-pressed','false'));render()}
 const before=generation;
 $('#error').textContent='';
 for(const file of files){
 if(media.length>=5){$('#error').textContent='Можно добавить до пяти снимков.';break}
 if(!file.type.startsWith('image/')||file.size>15*1024*1024){$('#error').textContent='Нужно фото до 15 МБ.';continue}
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
 const root=$('#recap');root.replaceChildren();
 const details=[...new Set([model.value,...lines.map(l=>l.car).filter(Boolean),...inspect(need.value).cars])].filter(Boolean).join(', ');
 const contact=[details,vin.value?'VIN '+vin.value:'',tel.value].filter(Boolean).join(' · ');
 el('p',root,'Предпросмотр. Ничего не отправлено.');
 if(contact)el('h3',root,contact);
 const list=el('ol',root),items=[];
 for(const l of lines){
 const text=[l.label,l.price,l.info,l.ask].filter(Boolean).join(' · ');
 items.push(text);el('li',list,text)
 }
 if(media.length){
 el('p',root,'Фото в заявке · '+media.length);
 for(const f of media){thumb(root,f.src,'Фото '+f.id);if(!f.ok)el('small',root,'Фото '+f.id+' · Проверить вручную')}
 }
 const d=el('details',root);el('summary',d,'Что увидит менеджер');
 const src=['Исходный текст',need.value||'Только фото',...media.map(f=>'Фото '+f.id+' · '+(f.ok?'Подтверждено клиентом\n'+f.value:'Без подтверждения'))];
 for(const f of media)if(f.ok&&f.raw&&f.method==='list'&&f.raw!==f.value)src.push('До исправления на фото '+f.id+'\n'+f.raw);
 if(vin.value)src.push(vinHint(vin.value));
 src.push(...lines.map(l=>[l.source?'Фото '+l.source.id:'Ввод',l.raw,l.answer?'Ответ — '+l.answer:'',l.ask?'Уточнить — '+l.ask:'',l.car].filter(Boolean).join(' · ')));
 el('p',d,src.join('\n'));
 $('#copy').onclick=async()=>{try{await navigator.clipboard.writeText([contact,...items,...src].filter(Boolean).join('\n'));$('#copied').textContent='Текст скопирован'}catch{d.open=true;let range=document.createRange();range.selectNodeContents(root);getSelection().removeAllRanges();getSelection().addRange(range);$('#copied').textContent='Выделили текст для копирования'}};
 $('#copied').textContent='';$('#summary').showModal();
};
need.addEventListener('focus',()=>{if(!dirty&&selected>=0&&need.value)need.select()});
const exampleIndex=()=>['bumper','photo','list','sku','trim','part','mix','discs','conflict','block','code'].indexOf(location.hash.slice(1));
window.addEventListener('hashchange',()=>change(Math.max(0,exampleIndex())));
choose(Math.max(exampleIndex(),0));
