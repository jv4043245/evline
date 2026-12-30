const $=id=>document.getElementById(id);
const marketLabels={candidates:'Є фото для звірки',attention:'Спірні збіги',noCandidates:'Без фото у довіднику',enriched:'Збагачення',reference:'Ціни магазинів',photoLead:'Джерела фото',unmatched:'Без джерела',resolve:'Звірити',ready:'Наша ціна',livePhoto:'Фото на сайті'};
function linkedFiles(x){
 return documents.filter(f=>f.kind!=='invoice'&&(f.orders&&f.orders===x.number||f.items.some(i=>i.sku===x.sku&&!i.unknown&&!['used','conflict'].includes(i.decision))));
}
function flags(x){
 const m=x.market;
 return {candidates:x.references?.some(r=>r[4]),attention:x.references?.some(r=>['hold','lead','cross'].includes(r[5])),noCandidates:!x.references?.some(r=>r[4]),enriched:true,reference:m?.current,photoLead:m?.photo&&!m.ignored||linkedFiles(x).length>0,
  unmatched:!m?.url||m.ignored,resolve:x.checkPrice||m?.hold||m?.error||(!m?.ignored&&m?.price&&!m.current),
  ready:x.priceChecked&&x.pair,livePhoto:x.edit.photo?.sku===x.sku&&x.edit.photo?.car===x.car};
}
function dashboard(){
 const list=rows.filter(x=>x.state==='listed'&&x.reviewed);
 const counts=Object.keys(marketLabels).map(k=>[k,list.filter(x=>flags(x)[k]).length]);
 $('market-stats').innerHTML=counts.map(([k,n])=>'<button type="button" data-show="'+k+'" aria-pressed="'+($('filter').value===k)+'">'+marketLabels[k]+' <strong>'+n+'</strong></button>').join('');
}
$('market-stats').onclick=e=>{
 const key=e.target.closest('button')?.dataset.show;
 if(!key)return;
 $('search').value='';$('filter').value=key;render();
};
function link(url,label){
 if(!url)return '';
 return '<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">'+esc(label||new URL(url).hostname)+' ↗</a> ';
}
function photoBlock(x){
 if(!x.references?.length)return '';
 const label={index:'Сторінка за номером',cross:'Додатковий номер',exact:'Збіг номера',hold:'Розбіжність',lead:'Перевірити джерело'};
 const draft=x.references.find(r=>r[7])?.[7];
 const warnings=[...new Set(x.references.map(r=>r[6]).filter(Boolean))];
 return '<details class="photo-matches"><summary>Підбір фото · '+x.references.length+(flags(x).attention?' · потрібна звірка':'')+'</summary>'+
 warnings.map(w=>'<p class="warning">'+esc(w)+'</p>').join('')+
 x.references.map(([,sku,model,url,img,kind])=>'<p>'+link(url)+' · '+esc(model)+' · '+esc(sku)+' · '+esc(label[kind])+(img?' '+link(img,'Фото'):'')+'</p>').join('')+
 (draft?'<p><strong>Чернетка опису</strong> · '+esc(draft)+'</p>':'')+
 '<small>Для перевірки моделі, сторони й маркування. Публікація потребує прав на фото.</small></details>';
}
$('photo-import').onchange=async e=>{
 const input=e.target,file=input.files[0],output=$('photo-info');
 if(!file)return;
 input.disabled=true;
 try{
  if(file.size>14000000)throw Error('Завеликий файл');
  const body=await file.text(),data=JSON.parse(body);
  if(!Array.isArray(data.rows)||!data.rows.length)throw Error('Немає записів');
  if(!confirm('Замінити довідник фото? Рядків — '+data.rows.length+' · '+data.date))return;
  output.textContent='Оновлення…';
  const r=await fetch('/api/admin/photo-lookup',{method:'POST',headers:{authorization:'Bearer '+localStorage.getItem('evline_admin_token'),'content-type':'application/json'},body});
  const value=await r.json();
  if(!r.ok)throw Error(value.error||'Помилка імпорту');
  await load();output.textContent='Оновлено · номерів '+value.count+' · '+data.date;
 }catch(err){output.textContent=err.message}
 finally{input.disabled=false;input.value=''}
};
function marketBlock(x){
 const m=x.market;
 const btn=(k,title)=>'<button type="button" data-market="'+k+'" data-ref="'+esc(x.id)+'">'+title+'</button>';
 let html='';
 if(m){
  const state={stock:'у наявності',order:'під замовлення',out:'немає в наявності',unknown:'статус невідомий'}[m.status];
  const signal=m.ignored?'Джерело виключено':m.current?'Орієнтир магазину':m.price?'Архів магазину':'';
  if(m.price)html+='<strong>'+signal+' · '+esc(m.price)+' '+esc(m.currency)+'</strong><small>'+esc(m.at.slice(0,10))+' · '+esc(state)+(m.delivery?' · '+esc(m.delivery)+' дн.':'')+'</small>';
  if(m.delta!=null)html+='<small>Наша ціна відносно магазину '+(m.delta>0?'+':'')+m.delta.toFixed(1)+'%</small>';
  if(m.hold)html+='<b class="warn">Звірити перед автоціною</b>';
  if(m.error)html+='<small class="warn">'+(m.error==='identity'?'Змінився товар або номер':'Не вдалося оновити ціну')+'</small>';
  if(m.url)html+='<div>'+link(m.url)+(m.photo&&!m.ignored?' · фото для звірки':'')+'</div>';
  html+='<small>'+esc(m.note)+'</small>';
  html+='<details><summary>Джерела та перевірка</summary>'+esc(m.vendorTitle||'')+'<div>'+m.links.map(u=>link(u)).join('')+'</div>';
  if(m.automatic&&!m.ignored)html+='<div data-market-controls '+(marketEnabled?'':'hidden')+'><p>Період перевірки · '+(m.weekly?'7':'30')+' днів</p>'+btn('refresh','Оновити ціну магазину')+btn('weekly',m.weekly?'Щомісяця':'Щотижня')+'</div>';
  if(m.url)html+=btn('ignore',m.ignored?'Повернути джерело':'Виключити джерело');
  if(m.conflict&&!m.error)html+=btn('verified','Збіг перевірено');
  if(m.previous)html+='<small>Попередній запис · '+esc(m.previous.changed?.slice(0,10))+' '+esc(m.previous.price||'')+' '+esc(m.previous.currency||'')+'</small>'+btn('rollback','Відновити запис');
  html+='</details>';
 }
 if(!m?.url)html='<small>Немає перевіреного джерела ціни</small>'+html;
 return '<div class="market">'+html+'<div class="related" data-ref="'+esc(x.id)+'"></div><details><summary>Додати своє фото</summary><input aria-label="Власне фото" type="file" accept="image/jpeg,image/png,image/webp" data-own="'+esc(x.id)+'"><div></div></details><output role="status"></output></div>';
}
async function marketApi(body){
 const response=await fetch('/api/admin/catalog-market',{method:'POST',headers:{authorization:'Bearer '+localStorage.getItem('evline_admin_token'),'content-type':'application/json'},body:JSON.stringify(body),cache:'no-store'});
 if(!response.ok)throw Error('Перевірте дані або оновіть сторінку');
 return response.json();
}
let checking=false,marketEnabled=false;
async function syncMarket(retry=false){
 if(checking)return;
 checking=true;
 const status=$('market-state'),button=$('market-check');
 button.disabled=true;
 let count=0,errors=0,done=false;
 try{
  for(let i=0;i<40&&!done;i++){
   status.textContent='Перевіряємо джерела… '+count;
   const result=await marketApi({action:'tick',retry:retry===true&&i===0});
   if(result.paused){
    status.textContent='Автоперевірку MAHINA призупинено до письмового дозволу. Збережені дані доступні.';
    button.hidden=true;
    return;
   }
   if(!marketEnabled){
    marketEnabled=true;
    document.querySelectorAll('[data-market-controls]').forEach(el=>el.hidden=false);
   }
   count+=result.count||0;errors+=Number(!!result.error);done=result.done;
   if(!done)await new Promise(r=>setTimeout(r,1200));
  }
  status.textContent=(done?'Перевірку завершено':'Є ще джерела')+' · оброблено '+count+(errors?' · помилок '+errors:'');
  if(count){
   // Don't silently destroy partially edited forms.
   const refresh=document.createElement('button');
   refresh.textContent='Показати зміни';refresh.onclick=()=>location.reload();
   status.append(' ',refresh);
  }
 }catch(e){status.textContent=e.message}
 finally{checking=false;button.disabled=false}
}
$('market-check').onclick=()=>syncMarket(true);
$('cards').addEventListener('click',async e=>{
 const b=e.target.closest('[data-market]');
 if(!b)return;
 const x=rows.find(r=>r.id===b.dataset.ref),action=b.dataset.market;
 if(action==='verified'&&!confirm('Звірено повний код, марку, модель, призначення, сторону та комплектність? Це зніме обмеження для автоціни.'))return;
 if(action==='rollback'&&!confirm('Повернути попередню версію орієнтира та налаштувань?'))return;
 b.disabled=true;
 try{
  await marketApi({action,sku:x.sku,version:x.market.version,checked:action==='verified'});
  await load();
 }catch(err){b.closest('.market').querySelector('output').textContent=err.message;b.disabled=false}
});
$('cards').addEventListener('change',async e=>{
 const file=e.target.files?.[0],id=e.target.dataset.own;
 if(!id)return;
 const box=e.target.nextElementSibling;box.replaceChildren();
 if(!file)return;
 if(file.size>12582912||!/^image\/(jpeg|png|webp)$/.test(file.type)){box.textContent='Оберіть JPEG, PNG або WebP до 12 МБ';return}
 const open=document.createElement('button');open.hidden=true;box.append(open);
 const view=document.createElement('div');box.append(view);
 await preview({source:'own',kind:'own'},open,view,id,file);
});
function related(){
 dashboard();
 for(const el of document.querySelectorAll('.related')){
  const x=rows.find(r=>r.id===el.dataset.ref);
  el.replaceChildren();
  for(const f of linkedFiles(x)){
   const b=document.createElement('button'),view=document.createElement('div');
   b.textContent='Звірити вкладення · '+f.stamp.slice(0,10);
   b.onclick=()=>preview(f,b,view,x.id);el.append(b,view);
  }
 }
}

const labels={...marketLabels,auto:'Автоціна',hold:'Автоціна на паузі',archive:'Ціна в архіві',check:'Звірити нову ціну',all:'Усі',mentioned:'Є в листуванні',listed:'На сайті · з історії',duplicate:'Повтор',review:'Перевірити',visible:'На сайті',waiting:'Очікуємо',draft:'Чернетка',refresh:'Оновити ціну',hidden:'Приховано'};
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
let rows=[],started=false,documents=[];
function matches(x,key){
 if(key==='all'||x.state===key)return true;
 if(key==='mentioned')return x.mentioned;
 if(x.state!=='listed')return false;
 if(key in marketLabels)return x.reviewed&&flags(x)[key];
 return {auto:x.audit?.auto,hold:!x.audit?.auto,archive:x.audit?.unit>0,check:x.checkPrice}[key];
}
async function api(body){
 const res=await fetch('/api/admin/order-catalog',{method:body?'POST':'GET',headers:{authorization:'Bearer '+localStorage.getItem('evline_admin_token'),'content-type':'application/json'},body:body?JSON.stringify(body):undefined});
 if(!res.ok)throw Error(res.status===401?'Увійдіть в адмінку':(await res.json()).error||'Спробуйте ще раз');
 return res.json();
}
async function load(){
 try{
 const data=await api();rows=data.rows;
 $('photo-info').textContent=data.photoUnavailable?'Довідник фото недоступний':data.photoDate?'Довідник фото · '+data.photoDate:'Збігів у довіднику немає';
 $('status').textContent=data.fx?'Продаж USD · '+data.fx.usd+' грн · '+data.fx.date+' · '+data.fx.source:'Курс недоступний. Ціни призупинено.';
 const f=$('filter'),v=f.value;
 f.innerHTML=Object.entries(labels).map(([k,l])=>`<option value="${k}">${l} · ${rows.filter(x=>matches(x,k)).length}</option>`).join('');
 f.value=v||'all';render();
 $('incoming').textContent=data.incoming?.length?'Нові номери з повідомлень для перевірки — '+data.incoming.map(i=>i.sku).join(', '):'';
 if(!started){started=true;readFiles();syncMarket()}
 }catch(e){$('status').textContent=e.message}
}
function render(){
 $('cards').innerHTML=rows.filter(x=>matches(x,$('filter').value)&&[x.car,x.number,x.title,x.sku,x.reviewed?.alias].join(' ').toLowerCase().includes($('search').value.toLowerCase())).map(x=>`<article>
 ${x.mentioned?'<b>Артикул є у відповіді постачальника</b>':''}
 <small>${esc(x.number)} · ${labels[x.state]} · ${esc(x.quoted.slice(0,10))}</small>
 <b>${esc(x.car)} · ${esc(x.title)}</b>${esc(x.sku||'Без артикула')} ${esc(x.variant)}
 ${facts(x)}
 ${photoBlock(x)}
 <p>${x.origin?esc(x.asOf.slice(0,10))+(x.origin==="manager"?" · Ціна менеджера":" · Ціна постачальника ×2"):x.reviewed?'Звірено за артикулом · ':''}${x.origin?'':x.cost?esc(x.qty)+' × '+esc(x.cost)+' '+esc(x.currency):'Потрібна ціна за одиницю'} ${x.origin?'':'· '+(x.source==='double'?'×2':x.source==='order'?'Ціна замовлення':'Ціна менеджера')}</p>
 ${x.state==='listed'&&!x.priceChecked?'<b>На сайті · ціна за запитом</b>':''}
 <strong>${x.pair&&(x.state!=='listed'||x.priceChecked)?'$'+x.pair.usd+' / '+x.pair.uah+' грн + доставка':'Ціну уточнити'}</strong>
 <details><summary>Ціна та показ на сайті</summary>
 <form data-id="${esc(x.id)}">${['car','title','sku'].map((k,i)=>`<label>${['Авто','Назва для сайту','Артикул'][i]}<input name="${k}" maxlength="100" value="${esc(x.edit[k]||'')}" placeholder="${esc(x[k])}"></label>`).join('')}
 <label>Ціна клієнту за одиницю без доставки<input type="number" placeholder="Авто" name="price" value="${x.edit.price||''}" step=".01" min="0"></label>
 <select name="cc" aria-label="Валюта"><option>USD</option><option ${x.edit.cc==='UAH'?'selected':''}>UAH</option></select>
 <label><input type="checkbox" name="checked" ${x.edit.checked?'checked':''}> Перевірив назву, стан, ціну постачальника та відсутність контактів</label>
 <label><input type="checkbox" name="hide" ${x.edit.hide?'checked':''}> Приховати з сайту</label>
 <label><input type="checkbox" name="confirmed"> Ціну перевірено сьогодні</label><label><input type="checkbox" name="contact"> Клієнт на зв’язку</label>
 <button>Зберегти</button><output></output></form></details></article>`).join('')||'Немає позицій';
 attachFacts();
}
$('search').oninput=render;$('filter').onchange=render;
$('cards').onsubmit=async e=>{
 e.preventDefault();const f=e.target,p=Object.fromEntries(new FormData(f));
 try{await api({...p,id:f.dataset.id,price:Number(p.price)});await load()}catch(err){f.querySelector('output').textContent=err.message}
};

const upload=$('vocabulary');
upload.onchange=async()=>{
 const file=upload.files[0],apply=$('apply-products');
 apply.disabled=true;
 if(!file)return;
 if(file.size>60000){$('checks').textContent='Файл завеликий';return}
 try{
  const text=await file.text();
  const preview=await api({checkParts:text});
  if(upload.files[0]!==file)return;
  $('checks').textContent='Рядків у файлі — '+preview.count+'. Знайдено у замовленнях — '+preview.matched+'.';
  apply.disabled=!preview.matched;
  apply.onclick=async()=>{
    apply.disabled=true;
    try{
      const result=await api({addParts:text});
      $('checks').textContent='Збережено артикулів — '+result.count;
      await load();
    }catch(err){$('checks').textContent=err.message}
  };
 }catch(err){$('checks').textContent=err.message}
};

const kinds={invoice:'Рахунок',image:'Фото до запиту',room:'Чат',tg:'Telegram',part:'Відповідь',quote:'Пропозиція'};
function facts(x){
 if(x.state!=='listed')return '';
 const a=x.audit;
 return `<div class="facts">
 ${marketBlock(x)}
 ${a?.unit?'Архів · '+esc(a.unit)+' '+esc(a.cc)+' / шт.':''}
 ${x.checkPrice?'<b class="warn">Ціни відрізняються. Перевірте вручну.</b>':''}
 ${[...x.offers||[],...x.hints||[]].map(h=>'<small>'+kinds[h.kind]+' · '+esc(h.date?.slice(0,10))+(h.unit?' · '+esc(h.unit)+' ¥ / шт.':'')+(h.strict?'':' · звірити')+'</small>').join('')}
 <div class="evidence" data-sku="${esc(x.sku)}"></div>
 <div><button data-ref="${esc(x.id)}" data-action="allow">${a?.auto?'Призупинити автоціну':'Увімкнути автоціну'}</button>
 ${x.edit.photo?'<button data-ref="'+esc(x.id)+'" data-action="remove">Зняти фото</button>':''}</div><output></output></div>`;
}
async function evidence(body,source){
 const resp=await fetch('/api/admin/catalog-evidence'+(source?'?source='+encodeURIComponent(source):''),{
  method:body?'POST':'GET',headers:{authorization:'Bearer '+localStorage.getItem('evline_admin_token'),'content-type':'application/json'},
  body:body?JSON.stringify(body):undefined,cache:'no-store'});
 if(!resp.ok)throw Error(resp.status===422?'Перевірте збіги та оновіть сторінку':'Не вдалося обробити. Спробуйте ще раз.');
 return source?resp.blob():resp.json();
}
$('cards').onclick=async e=>{
 const b=e.target.closest('[data-action]');
 if(!b)return;
 const row=rows.find(r=>r.id===b.dataset.ref);
 b.disabled=true;
 try{await evidence({action:b.dataset.action,id:row.id,sku:row.sku,auto:!row.audit?.auto});await load()}
 catch(err){b.disabled=false;b.closest('.facts').querySelector('output').textContent=err.message}
};
const historyFile=$('history'),apply=$('apply-audit'),result=$('audit-result');
historyFile.onchange=async()=>{
 const f=historyFile.files[0];
 apply.disabled=true;result.textContent='';
 if(!f)return;
 try{
  if(f.size>60000)throw Error('Файл завеликий');
  const raw=JSON.parse(await f.text()),data={action:'audit',items:Array.isArray(raw)?raw:raw.items,reviews:raw.reviews};
  const preview=await evidence(data);
  if(f!==historyFile.files[0])return;
  result.textContent='Збігів — '+preview.count+'. Автоціна — '+preview.allowed+'. На паузі — '+(preview.count-preview.allowed)+'. Звірені рядки рахунків — '+preview.reviewed+'. Архівні ціни залишаться в адмінці.';
  apply.disabled=false;
  apply.onclick=async()=>{
   apply.disabled=true;
   try{
    const saved=await evidence({...data,apply:true});
    result.textContent='Звірено — '+saved.count;await load();
   }catch(err){result.textContent=err.message}
  };
 }catch(err){result.textContent=err.message}
};
function attachFacts(){
 related();
 for(const el of document.querySelectorAll('.evidence')){
  const lines=[];
  for(const f of documents)for(const i of f.items)if(i.sku===el.dataset.sku){
   lines.push('<small>'+kinds[f.kind]+' · '+(f.orders?esc(f.orders)+' · ':'')+esc(i.date||'без дати')+(i.balanced?' · '+i.qty+' × '+i.unit+(i.unverified?' (валюта не підтверджена)':' ¥'):'')+' · звірити</small>');
  }
  el.innerHTML=lines.join('');
 }
}
async function readFiles(){
 const status=$('scan-status');
 try{
  const {files}=await evidence();
  const enabled=!!window.WebAssembly&&!!window.createImageBitmap;
  const local=await import('./local-reader.js?v=2');
  documents=files;
  function counts(){
   attachFacts();
   const done=files.filter(f=>f.stage==='done').length;
   const errors=files.filter(f=>f.stage==='error').length;
   const suggestions=new Set(files.flatMap(f=>f.items.filter(i=>i.unknown).map(i=>i.sku)));
   const held=files.flatMap(f=>f.items.filter(i=>['used','conflict'].includes(i.decision))).length;
   status.textContent='оброблено '+done+' із '+files.length+' · збігів '+(files.flatMap(f=>f.items.filter(i=>!i.unknown)).length-held)+' · відкладено '+held+' · нових номерів '+suggestions.size+
    (errors?' · вручну '+errors:'')+(enabled?'':' · розпізнавання недоступне');
  }
  counts();
  const work=[];
  let jobs=Promise.resolve();
  const enqueue=job=>jobs=jobs.then(job,job);
  for(const f of files){
   const box=document.createElement('div');box.className='file';$('files').append(box);
   function draw(){
    box.innerHTML=`<small>${kinds[f.kind]} · ${f.orders?esc(f.orders)+' · ':''}${esc(f.stamp.slice(0,10))} · ${({busy:'обробка',done:f.items.length?'до перевірки':'без збігів',error:'перегляньте вручну'})[f.stage]||'у черзі'}</small>
    ${f.items.map(i=>'<b>'+({listed:'Звірено · ',used:'Відкладено · б/в · ',conflict:'Відкладено · уточнити назву · '}[i.decision]||(i.unknown?'Новий · ':''))+esc(i.sku)+(i.original&&i.original!==i.sku?' <small>(OCR '+esc(i.original)+')</small>':'')+(i.balanced?' · '+esc(i.qty)+' × '+esc(i.unit)+(i.unverified?' (валюта не підтверджена)':' ¥'):'')+' · '+esc(i.date||'без дати')+'</b>').join('')}
    <div><button>Переглянути</button>${enabled&&(f.stage==='error'||f.stage==='done'&&!f.items.length)?'<button>Повторити</button>':''}</div><div></div>`;
    const [open,retry]=box.querySelectorAll('button');
    open.onclick=()=>preview(f,open,box.lastElementChild);
    if(retry)retry.onclick=()=>{
     retry.disabled=true;
     enqueue(async()=>{await run(true);await local.release()});
    };
   }
   async function run(retry=false){
    f.stage='busy';draw();
    try{
     let data=null;
     try{data=await local.analyze(await evidence(null,f.source),rows)}catch{}
     const next=await evidence({action:'scan',source:f.source,retry,data});
     if(next.stage!=='skip')Object.assign(f,next);
    }catch{f.stage='error'}
    draw();counts();
   }
   draw();
   if(enabled&&(!f.stage||f.stage==='busy'&&Date.parse(f.checked_at)<Date.now()-180000))work.push(run);
  }
  for(const run of work){
   if(document.hidden&&navigator.userAgent.includes('Mobile'))await new Promise(resolve=>document.addEventListener('visibilitychange',resolve,{once:true}));
   await enqueue(run);
  }
  await enqueue(local.release);
 }catch(err){status.textContent=err.message}
}
async function preview(f,button,box,id,file){
 if(box.firstChild){box.replaceChildren();button.textContent='Переглянути';return}
 button.disabled=true;
 let url;
 try{
  const blob=file||await evidence(null,f.source);
  url=URL.createObjectURL(blob);
  if(blob.type==='application/pdf'){
   const link=document.createElement('a');link.href=url;link.download='invoice.pdf';link.click();
   setTimeout(()=>URL.revokeObjectURL(link.href),30000);url=null;return;
  }
  const img=new Image();img.src=url;await img.decode();box.append(img);button.textContent='Закрити';
  if(f.kind==='invoice')return;
  const choices=rows.filter(r=>r.state==='listed'&&r.reviewed&&!r.market?.conflict&&(!id||id===r.id));
  if(!choices.length){tools.textContent='Спочатку звірте відповідність деталі.';return}
  const tools=document.createElement('div');box.append(tools);
  tools.innerHTML=`<select aria-label="Деталь для фото"><option value="">Оберіть деталь</option>
    ${choices.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.sku+' · '+x.car+' · '+x.title)+'</option>').join('')}</select>
    <label><input type="checkbox"> Звірено деталь і право публікації. Без документів, цін, VIN та контактів.</label>
    <button disabled>Опублікувати копію фото</button><output></output>`;
  const pick=tools.querySelector('select'),ok=tools.querySelector('input'),publish=tools.querySelector('button');
  if(id){pick.value=id;pick.disabled=true}
  pick.onchange=()=>{ok.checked=false;publish.disabled=true};
  ok.onchange=()=>{publish.disabled=!pick.value||!ok.checked};
  publish.onclick=async()=>{
    publish.disabled=true;
    try{
     const row=choices.find(x=>x.id===pick.value);
     const canvas=document.createElement('canvas'),k=Math.min(850/Math.max(img.naturalWidth,img.naturalHeight),1);
     canvas.width=Math.round(img.naturalWidth*k);canvas.height=Math.round(img.naturalHeight*k);
     const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
     let image=canvas.toDataURL('image/jpeg',.78);
     if(image.length>500000)image=canvas.toDataURL('image/jpeg',.58);
     await evidence({action:'photo',source:f.source,id:row.id,sku:row.sku,car:row.car,own:!!file,image,approved:ok.checked});
     tools.textContent='Копію опубліковано · '+row.sku;await load();
    }catch(err){tools.querySelector('output').textContent=err.message;publish.disabled=false}
  };
 }catch(err){box.textContent=err.message;button.textContent='Закрити'}
 finally{if(url)URL.revokeObjectURL(url);button.disabled=false}
}
load();
