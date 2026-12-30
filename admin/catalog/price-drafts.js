import {doubled,fresh} from './price-math.js';
const $=key=>document.getElementById('pr-'+key);
const info=text=>{$('result').textContent=text};
const norm=key=>String(key||'').toUpperCase().replace(/[-\s]/g,'');
const api='/api/admin/price-drafts';
let rows=[],remote=false,busy=false,more=false,visible=16,filtered=[],dirty=false,query='';
const fields={sku:35,brand:45,model:90,name:165,uk:165,cn:200,alt:75,price:650,quality:100,source:95,warning:240,size:130,group:18,decision:15,cc:8,date:10};
function clean(raw){
 const x={};
 for(const [key,len] of Object.entries(fields)){
  const val=String(raw[key]??'').replace(/\s+/g,' ').trim();
  if(val.length>len||/[<>@]|\b[A-HJ-NPR-Z0-9]{17}\b|https?:\/\/|\+\s?\d{9,}/i.test(val))throw Error('Перевірте поле '+key+' • рядок '+String(raw.source||'').slice(-12));
  x[key]=val;
 }
 x.sku=x.sku.toUpperCase();
 if(!/^[A-Z0-9][A-Z0-9.\/-]{4,34}$/.test(x.sku)||(!/\d/.test(x.sku)&&!(x.brand==='Li Auto'&&/^[A-Z]{3}-[A-Z]{3,6}$/.test(x.sku)))||/^(?:[A-Z0-9]{17}|380\d{9}|0\d{9})$/.test(x.sku)||!x.name&&!x.cn)throw Error('Немає коду або назви');
 x.thumb=raw.thumb||'';
 if(typeof x.thumb!=='string'||x.thumb.length>60000||x.thumb&&!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(x.thumb))throw Error('Невідоме зображення');
 return x;
}
async function preview(blob){
 if(!blob||!(blob instanceof Blob)||blob.size>10000000)return '';
 const img=await createImageBitmap(blob,{resizeWidth:360,resizeQuality:'high'});
 try{
  const canvas=document.createElement('canvas');
  const factor=Math.min(1,360/img.height);
  canvas.width=Math.max(1,Math.round(img.width*factor));canvas.height=Math.max(1,Math.round(img.height*factor));
  const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(img,0,0,canvas.width,canvas.height);
  for(const q of [.8,.6,.4]){
   const data=canvas.toDataURL('image/jpeg',q);
   if(data.length<60000)return data;
  }
  return '';
 }finally{img.close()}
}
async function call(data,params=''){
 const token=localStorage.getItem('evline_admin_token');
 if(!token)throw Error('Спочатку увійдіть до адмінки');
 const r=await fetch(api+params,{method:data?'POST':'GET',headers:{authorization:'Bearer '+token,'content-type':'application/json'},cache:'no-store',body:data?JSON.stringify(data):undefined});
 const result=await r.json().catch(()=>({}));
 if(!r.ok||!('rows' in result||Number.isInteger(result.saved)))throw Error(r.status===422||r.status===409?result.error:r.status===401?'Увійдіть до адмінки':'CRM тимчасово недоступна');
 return result;
}
async function task(fn){
 if(busy)return;
 busy=true;document.getElementById('prices').inert=true;
 try{await fn()}catch(err){info(err.message||'Не вдалося обробити прайс')}
 finally{busy=false;document.getElementById('prices').inert=false}
}
const leave=()=>!dirty||confirm('Замінити незбережений перегляд? Спочатку можна завантажити пакет.');
const packageData=()=>rows.map(r=>({...r,cc:$('cc').value||r.cc,date:$('date').value||r.date}));
$('file').onchange=()=>task(async()=>{
 const file=$('file').files[0];$('file').value='';
 if(!file||!leave())return;
 rows=[];remote=false;dirty=false;more=false;display();
 if(file.size>90*1024*1024)throw Error('Максимум 90 МБ');
 info('Читаємо файл на пристрої…');
 let input;
 if(/\.json$/i.test(file.name)){
  const parsed=JSON.parse(await file.text());
  if(parsed.format!=='evline-offers-v1')throw Error('Виберіть пакет EVLine');
  input=parsed.rows;
 }else{
  const {readPriceFile}=await import('./price-reader.js?v=3012');
  input=await readPriceFile(file);
 }
 if(!Array.isArray(input)||!input.length||input.length>5000)throw Error('Немає придатних рядків або понад 5000. Перевірте шаблон. Пакувальні листи не є прайсами.');
 const batch=[],counts=new Map(),invalid=[];
 for(const [i,raw] of input.entries()){
  if(i%30===0)info('Готуємо чернетки · '+i+' / '+input.length);
  let row;
  try{row=clean(raw)}catch(e){invalid.push((i+1)+' • '+e.message);continue}
  if(raw.photo){
   try{row.thumb=await preview(raw.photo)}catch{}
   if(!row.thumb)row.warning=(row.warning+' • Фото не прочитано').slice(0,240);
  }
  const key=norm(row.sku);counts.set(key,(counts.get(key)||0)+1);batch.push(row);
 }
 if(!batch.length)throw Error('Жодної чернетки. '+invalid[0]);
 const shared=new Map();
 for(const r of batch)if(r.thumb){
  const keys=shared.get(r.thumb)||new Set();
  keys.add(norm(r.sku));shared.set(r.thumb,keys);
 }
 for(const r of batch){
  if(counts.get(norm(r.sku))>1&&!r.warning.includes('Повтор коду'))r.warning=('Повтор коду • '+r.warning).slice(0,240);
  if(shared.get(r.thumb)?.size>1&&!r.warning.includes('Спільне зображення'))r.warning=('Спільне зображення різних кодів • '+r.warning).slice(0,240);
 }
 rows=batch;remote=false;dirty=true;more=false;$('cc').value=$('date').value=$('filter').value=$('search').value='';
 display();
 info('Перегляд • кодів: '+counts.size+', пропозицій: '+batch.length+', із фото: '+batch.filter(r=>r.thumb).length+'. Пропущено: '+invalid.length+(invalid.length?' ('+invalid.slice(0,3).join(', ')+')':'')+'. Ще не збережено.');
});
$('download').onclick=()=>{
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([JSON.stringify({format:'evline-offers-v1',rows:packageData()})],{type:'application/json'}));
 a.download='EVLine-drafts.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
};
$('save').onclick=()=>task(async()=>{
 if(remote||!rows.length||!confirm('Зберегти всі '+rows.length+' пропозицій у закритих чернетках CRM? Повтори однакових записів буде пропущено.'))return;
 let saved=0,done=0;
 const batch=packageData();
 try{
  while(done<batch.length){
   info('Збереження · '+done+' / '+batch.length);
   const slice=batch.slice(done,done+20);
   const result=await call({rows:slice});
   saved+=result.saved;done+=slice.length;
  }
 }catch(e){throw Error(e.message+'. Оброблено '+done+' з '+batch.length+'. Можна повторити або завантажити пакет.')}
 dirty=false;
 info('Нових чернеток: '+saved+'. Повторів: '+(done-saved)+'. На сайті нічого не змінилося.');
});
async function load(append=false){
 if(!leave())return;
 const q=append?query:$('search').value;
 const result=await call(null,'?q='+encodeURIComponent(q)+(append?'&before='+rows.at(-1).seq:''));
 query=q;remote=true;dirty=false;more=result.more;rows=append?rows.concat(result.rows):result.rows;
 $('filter').value='';display(rows.length);info('У CRM завантажено '+rows.length+(more?' • є ще':''));
}
$('list').onclick=()=>task(()=>load());
$('go').onclick=()=>remote?task(()=>load()):display();
$('search').oninput=()=>{if(!remote)display()};
$('search').onkeydown=e=>{if(e.key==='Enter')$('go').click()};
$('filter').onchange=()=>display();
$('more').onclick=()=>remote?task(()=>load(true)):display(visible+32);
function node(tag,box,text=''){const el=document.createElement(tag);el.textContent=text;box.append(el);return el}
function display(count=16){
 visible=count;
 $('save').disabled=$('download').disabled=remote||!rows.length;
 $('cc').disabled=$('date').disabled=remote;
 $('filter').hidden=remote;
 const search=norm($('search').value);
 filtered=remote?rows:rows.filter(r=>norm([r.sku,r.alt,r.brand,r.model,r.name,r.uk].join(' ')).includes(search)&&({candidate:r.decision==='text',hold:r.decision==='hold',warn:r.warning,photo:r.thumb,text:r.uk&&r.name,'':true})[$('filter').value]);
 $('more').hidden=remote?!more:visible>=filtered.length;
 const box=$('rows');box.replaceChildren();
 if(!filtered.length)node('p',box,'Немає збігів');
 for(const row of filtered.slice(0,visible)){
  const card=node('article',box);
  if(row.thumb){const img=node('img',card);img.alt=row.name;img.src=row.thumb}
  node('b',card,row.sku+' · '+[row.brand,row.model].filter(Boolean).join(' '));
  node('strong',card,row.uk||row.name||row.cn);
  if(row.decision)node('p',card,row.decision==='text'?'Кандидат під замовлення • без фото й ціни':'Звірити перед показом');
  node('p',card,[row.price||'Сума не вказана',row.cc||'Валюта не підтверджена',row.date,row.quality].filter(Boolean).join(' · '));
  const cc=remote?row.cc:($('cc').value||row.cc);
  const variants=doubled(row.price);
  for(const option of variants)node('b',card,option.label+' • '+option.cost+' × 2 = '+option.retail+' '+(cc||'')+' + доставка');
  if(!variants.length&&row.price)node('small',card,'Уточніть ціну за одиницю');
  if(remote){
   if(row.listed){
    node('b',card,'Схвалено для каталогу');
    const hide=node('button',card,'Зняти з публікації');
    hide.onclick=()=>task(async()=>{
     if(!confirm('Прибрати цю пропозицію з каталогу?'))return;
     await call({action:'withdraw',seq:row.seq,revision:row.revision});
     row.listed=false;display(visible);info('Знято. Кеш вітрини оновиться пізніше.');
    });
   }else if(row.decision!=='hold'&&row.brand&&row.model&&row.name&&row.uk){
    const review=node('details',card);node('summary',review,'Публікація під замовлення');
    node('p',review,'На сайт підуть лише назви, авто, артикул та обрана роздрібна ціна за актуальним курсом. Фото й закупівля залишаться в CRM. Наявні картки мають пріоритет.');
    const pick=node('select',review);pick.setAttribute('aria-label','Варіант ціни');
    pick.add(new Option('Без ціни','text'));
    if(row.cc&&fresh(row.date))variants.forEach((o,i)=>pick.add(new Option(o.label+' • '+o.retail+' '+row.cc,i)));
    const yes=node('input',node('label',review,'Звірено код, модель і умови '));yes.type='checkbox';
    const approve=node('button',review,'Схвалити для сайту');approve.disabled=true;
    yes.onchange=()=>{approve.disabled=!yes.checked};
    pick.onchange=()=>{yes.checked=false;approve.disabled=true};
    approve.onclick=()=>task(async()=>{
     if(!yes.checked||!confirm('Схвалити '+row.sku+' для сайту? '+pick.selectedOptions[0].text))return;
     await call({action:'list',seq:row.seq,revision:row.revision,choice:pick.value==='text'?'text':Number(pick.value)});
     row.listed=true;display(visible);info('Схвалено. Кеш вітрини оновиться пізніше.');
    });
   }
  }
  if(row.warning)node('p',card,row.warning).className='pr-warning';
  node('small',card,[row.alt,row.cn,row.size,row.source].filter(Boolean).join(' · '));
  if(row.listed)continue;
  const details=node('details',card);node('summary',details,'Редагувати чернетку');
  const inputs={};
  for(const [key,label] of Object.entries({brand:'Марка',model:'Модель',uk:'Назва UA',name:'Назва RU',cc:'Валюта (CNY, USD, UAH)',date:'Дата пропозиції',warning:'Зауваження'})){
   const input=node('input',node('label',details,label));if(key==='date')input.type='date';input.maxLength=fields[key];input.value=row[key];inputs[key]=input;
  }
  const apply=node('button',details,remote?'Зберегти зміни':'Застосувати до перегляду');
  apply.onclick=()=>task(async()=>{
   const updated=clean({...row,...Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value]))});
   if(remote){await call({edit:{seq:row.seq,revision:row.revision},rows:[updated]});row.revision++}
   else dirty=true;
   Object.assign(row,updated);display(visible);info(remote?'Зміни збережено':'Зміни у перегляді. Збережіть чернетки у CRM.');
  });
 }
}
$('cc').onchange=()=>{dirty=true;display(visible)};
$('date').onchange=()=>{dirty=true};
if(location.hash==='#prices')document.getElementById('prices').open=true;
