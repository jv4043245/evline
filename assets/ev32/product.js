(()=>{
'use strict';
const ru=document.documentElement.lang.startsWith('ru'),t=(r,u)=>ru?r:u;
const make=(parent,tag,cls,text)=>{
 const el=document.createElement(tag);el.className=cls;
 if(text)el.textContent=text;
 if(tag==='button')el.type='button';
 parent.append(el);return el;
};
const specs=fetch('/assets/ev32/specs.json').then(r=>r.json()).catch(()=>({}));
let album={photos:{},fits:{}},key;
const gallery=new Map();
function keystore(mode,value){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('ev32-view',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('keys');
  req.onerror=()=>reject(req.error);
  req.onsuccess=()=>{
   const db=req.result,tx=db.transaction('keys',mode),store=tx.objectStore('keys');
   const op=value?store.put(value,'sample'):store.get('sample');
   tx.oncomplete=()=>{db.close();resolve(op.result)};
   tx.onabort=()=>{db.close();reject(tx.error)};
  };
 });
}
async function read(name,k){
 const resp=await fetch('/assets/ev32/showcase/'+name+'.bin');
 if(!resp.ok)throw Error('Preview unavailable');
 const bytes=new Uint8Array(await resp.arrayBuffer());
 return crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12),additionalData:new TextEncoder().encode(name)},k,bytes.slice(12));
}
async function unlock(k){
 if(!k)return;
 const data=JSON.parse(new TextDecoder().decode(await read('album',k)));
 key=k;album=data;
}
const owner=new URLSearchParams(location.search).has('photos')&&window.opener;
const ready=keystore('readonly').then(unlock).catch(()=>{});
if(owner){
 const hello=()=>owner.postMessage('ev32:ready','*');
 const timer=setInterval(hello,700);
 setTimeout(()=>clearInterval(timer),45000);
 addEventListener('message',async e=>{
  if(e.source!==owner||e.origin!=='null'||typeof e.data?.album!=='string'||e.data.album.length!==44)return;
  clearInterval(timer);
  try{
   await ready;
   const k=await crypto.subtle.importKey('raw',Uint8Array.from(atob(e.data.album),c=>c.charCodeAt(0)),'AES-GCM',false,['decrypt']);
   await unlock(k);await keystore('readwrite',k);
   owner.postMessage('ev32:ok','*');
   window.dispatchEvent(new Event('ev32album'));
  }catch{ /* Standard catalog remains available without a private album. */ }
 });
 hello();
}
const paths=x=>album.photos[x.sku]||[];
function photo(id){
 if(!gallery.has(id))gallery.set(id,read(id,key).then(b=>URL.createObjectURL(new Blob([b],{type:'image/webp'}))).catch(err=>{gallery.delete(id);throw err}));
 return gallery.get(id);
}
function thumb(el,x){
 const id=paths(x)[0];
 if(!id){window.evlinePartSketch?.(el,x);return}
 const img=document.createElement('img');img.alt='';img.className='ev-thumb';el.prepend(img);
 photo(id+'s').then(url=>img.src=url).catch(()=>{img.remove();window.evlinePartSketch?.(el,x)});
}
const groups={
 body:t('Кузов','Кузов'),light:t('Оптика','Оптика'),glass:t('Стекло','Скло'),
 wheel:t('Ходовая и колёса','Ходова та колеса'),electric:t('Электроника','Електроніка'),
 service:t('Обслуживание','Обслуговування'),other:t('Запчасти','Запчастини')
};
const hints={
 body:t('Сверим крепления и комплектацию кузова.','Звіримо кріплення та комплектацію кузова.'),
 light:t('Сверим сторону установки, разъём и версию оптики.','Звіримо бік встановлення, роз’єм і версію оптики.'),
 glass:t('Уточним исполнение стекла и расположение креплений.','Уточнимо виконання скла й розташування кріплень.'),
 electric:t('Сверим маркировку, разъёмы и комплектацию автомобиля.','Звіримо маркування, роз’єми й комплектацію автомобіля.'),
 wheel:t('Проверим исполнение и размеры детали.','Перевіримо виконання та розміри деталі.')
};
function open(x,action,actionLabel){
 const title=t(x.title,x.uk||x.title),files=paths(x),d=make(document.body,'dialog','ev-product');
 d.setAttribute('aria-labelledby','ev-part-name');
 const header=make(d,'div','ev-top');
 make(header,'span','',groups[x.group]||groups.other);
 const close=make(header,'button','ev-x','×');close.setAttribute('aria-label',t('Закрыть','Закрити'));
 close.onclick=()=>d.close();d.onclick=e=>{if(e.target===d)d.close()};
 d.addEventListener('close',()=>d.remove(),{once:true});
 const content=make(d,'div','ev-content');
 const media=make(content,'div','ev-media');
 const stage=make(media,'div','ev-stage');
 if(files.length){
  let cursor=0;
  const pic=make(stage,'img','');pic.alt=title;
  const zoom=make(stage,'button','ev-zoom','⤢');zoom.setAttribute('aria-label',t('Увеличить фото','Збільшити фото'));
  zoom.onclick=()=>{const full=make(document.body,'dialog','ev-full');const big=make(full,'img','');big.src=pic.src;big.alt=title;
   const exit=make(full,'button','ev-x','×');exit.setAttribute('aria-label',close.getAttribute('aria-label'));
   full.onclick=()=>full.close();full.onclose=()=>full.remove();full.showModal()};
  const rail=make(media,'div','ev-reel');
  const show=i=>{
   cursor=(i+files.length)%files.length;
   for(const [j,b] of [...rail.children].entries())b.setAttribute('aria-pressed',String(j===cursor));
   const idx=cursor;
   zoom.disabled=true;pic.removeAttribute('src');
   photo(files[idx]).then(url=>{if(cursor===idx){pic.src=url;zoom.disabled=false}}).catch(()=>{if(cursor===idx)pic.alt=t('Фото недоступно','Фото недоступне')});
  };
  files.forEach((file,i)=>{
   const btn=make(rail,'button','');btn.setAttribute('aria-label',t('Фото ','Фото ')+(i+1));
   const small=make(btn,'img','');small.alt='';
   photo(file+'s').then(url=>small.src=url).catch(()=>{});btn.onclick=()=>show(i);
  });
  rail.hidden=files.length<2;show(0);
  let touch;
  stage.ontouchstart=e=>touch=e.touches[0].clientX;
  stage.ontouchend=e=>{const dx=e.changedTouches[0].clientX-touch;if(Math.abs(dx)>45)show(cursor+(dx<0?1:-1))};
  d.onkeydown=e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();show(cursor+(e.key==='ArrowRight'?1:-1))}};
 }else{
  window.evlinePartSketch?.(stage,x);
  make(media,'small','ev-caption',t('Иллюстрация категории','Ілюстрація категорії'));
 }
 const body=make(content,'div','ev-info');
 make(body,'strong','ev-model',x.car);
 make(body,'h2','',title).id='ev-part-name';
 const list=make(body,'dl','');
 function field(label,value){if(value){make(list,'dt','',label);make(list,'dd','',value)}}
 field(t('Артикул','Артикул'),x.sku);
 field('OE',x.oe);
 field(t('Доп. номер','Дод. номер'),[x.alias,x.cross].filter(Boolean).join(' · '));
 field(t('Модификация','Модифікація'),x.versions);
 field(t('Годы в каталоге','Роки в каталозі'),x.years?.join(', '));
 const fits=album.fits[x.sku]||[];
 if(fits.length){
  const details=make(body,'details','');
  make(details,'summary','',t('Версии авто в каталоге','Версії авто в каталозі')+' · '+fits.length);
  const ul=make(details,'ul','');
  for(const v of fits)make(ul,'li','',v);
 }
 make(body,'p','ev-note',x.review?t('Уточним номер и комплектацию по VIN. Если есть фото маркировки, приложите его к заявке.','Уточнимо номер і комплектацію за VIN. Якщо є фото маркування, додайте його до запиту.'):
 (hints[x.group]||'')+t(' Совместимость подтвердим по VIN.',' Сумісність підтвердимо за VIN.'));
 const foot=make(d,'div','ev-bottom');
 make(foot,'span','',t('Под заказ · цена по запросу','Під замовлення · ціна за запитом'));
 const cta=make(foot,'button','ev-cta',actionLabel);
 cta.onclick=()=>{d.close();action()};
 d.showModal();close.focus({preventScroll:true});
}
window.evProducts={async enrich(items){const data=await specs;await ready;return items.map(x=>({...x,...data[x.sku]}))},thumb,open,hasPhoto:x=>!!paths(x).length};
})();
