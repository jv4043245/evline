const $=id=>document.getElementById(id);
const labels={auto:'Автоціна',hold:'Автоціна на паузі',archive:'Ціна в архіві',check:'Звірити нову ціну',all:'Усі',mentioned:'Є в листуванні',listed:'На сайті · з історії',duplicate:'Повтор',review:'Перевірити',visible:'На сайті',waiting:'Очікуємо',draft:'Чернетка',refresh:'Оновити ціну',hidden:'Приховано'};
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
let rows=[],started=false,documents=[];
function matches(x,key){
 if(key==='all'||x.state===key)return true;
 if(key==='mentioned')return x.mentioned;
 if(x.state!=='listed')return false;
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
 $('status').textContent=data.fx?'Продаж USD · '+data.fx.usd+' грн · '+data.fx.date+' · '+data.fx.source:'Курс недоступний. Ціни призупинено.';
 const f=$('filter'),v=f.value;
 f.innerHTML=Object.entries(labels).map(([k,l])=>`<option value="${k}">${l} · ${rows.filter(x=>matches(x,k)).length}</option>`).join('');
 f.value=v||'all';render();
 $('incoming').textContent=data.incoming?.length?'Нові номери з повідомлень для перевірки — '+data.incoming.map(i=>i.sku).join(', '):'';
 if(!started){started=true;readFiles()}
 }catch(e){$('status').textContent=e.message}
}
function render(){
 $('cards').innerHTML=rows.filter(x=>matches(x,$('filter').value)&&[x.car,x.number,x.title,x.sku].join(' ').toLowerCase().includes($('search').value.toLowerCase())).map(x=>`<article>
 ${x.mentioned?'<b>Артикул є у відповіді постачальника</b>':''}
 <small>${esc(x.number)} · ${labels[x.state]} · ${esc(x.quoted.slice(0,10))}</small>
 <b>${esc(x.car)} · ${esc(x.title)}</b>${esc(x.sku||'Без артикула')} ${esc(x.variant)}
 ${facts(x)}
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
async function preview(f,button,box){
 if(box.firstChild){box.replaceChildren();button.textContent='Переглянути';return}
 button.disabled=true;
 let url;
 try{
  const blob=await evidence(null,f.source);
  url=URL.createObjectURL(blob);
  if(blob.type==='application/pdf'){
   const link=document.createElement('a');link.href=url;link.download='invoice.pdf';link.click();
   setTimeout(()=>URL.revokeObjectURL(link.href),30000);url=null;return;
  }
  const img=new Image();img.src=url;await img.decode();box.append(img);button.textContent='Закрити';
  if(f.kind==='invoice')return;
  const choices=rows.filter(r=>r.state==='listed'&&r.reviewed);
  const tools=document.createElement('div');box.append(tools);
  tools.innerHTML=`<select aria-label="Деталь для фото"><option value="">Оберіть деталь</option>
    ${choices.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.sku+' · '+x.car+' · '+x.title)+'</option>').join('')}</select>
    <label><input type="checkbox"> Звірено деталь і право публікації. Без документів, цін, VIN та контактів.</label>
    <button disabled>Опублікувати копію фото</button><output></output>`;
  const pick=tools.querySelector('select'),ok=tools.querySelector('input'),publish=tools.querySelector('button');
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
     await evidence({action:'photo',source:f.source,id:row.id,sku:row.sku,image,approved:ok.checked});
     tools.textContent='Копію опубліковано · '+row.sku;await load();
    }catch(err){tools.querySelector('output').textContent=err.message;publish.disabled=false}
  };
 }catch(err){box.textContent=err.message;button.textContent='Закрити'}
 finally{if(url)URL.revokeObjectURL(url);button.disabled=false}
}
load();
