(()=>{
 const $=id=>document.getElementById(id);
 const ru=document.documentElement.lang.startsWith('ru'), t=(r,u)=>ru?r:u;
 const field=$('parts-query'),grid=$('part-results'),tabs=$('part-brands'),more=$('part-more'),category=$('part-category');
 const form=document.querySelector('#parts-request form');
 const list=form.elements.part;
 function resizeList(){
   list.style.height='auto';
   list.style.height=(list.scrollHeight+2)+'px';
 }
 list.addEventListener('input',resizeList);
 window.addEventListener('resize',resizeList);
 window.addEventListener('pageshow',resizeList);
 form.addEventListener('reset',()=>requestAnimationFrame(resizeList));
 const normalized=s=>s.toLowerCase().normalize('NFKC').replace(/ё/g,'е').replace(/[\s&./-]+/g,'');
 const terms=s=>s.toLowerCase().replace(/з[иі]кр/g,'zeekr').replace(/сяом[иі]/g,'xiaomi').replace(/л[иі]\s*авто|л[иі]сян[г]?|li\s*xiang/g,'liauto').replace(/двер[ьиі]/g,'двер');
 const stock=[...document.querySelectorAll('[data-stock]')];
 const heading=document.querySelector('.finder-head h2'),originalHeading=heading.textContent;
 const node=(tag,text,parent,cls='')=>{const e=document.createElement(tag);e.textContent=text;e.className=cls;parent.append(e);return e};
 const labels={body:t('Кузов','Кузов'),glass:t('Стёкла','Скло'),light:t('Оптика','Оптика'),wheel:t('Ходовая и колёса','Ходова й колеса'),electric:t('Электроника','Електроніка'),service:t('Обслуживание','Обслуговування'),other:t('Другие','Інші')};
 const brandOf=x=>x.car.startsWith('Lynk')?'Lynk & Co':x.car.startsWith('Li Auto')?'Li Auto':x.car.split(' ')[0];
 let rows=[],brand='',limit=9,loading=true,failed=false;
 const title=x=>ru?x.title:x.uk||x.title;
 function pick(x){
   const {car,vin,part:details}=form.elements;
   const old=car.value.trim();
   let model=x?.car||brand;
   const part=x?title(x)+' · '+x.sku:field.value.trim();
   const sameBrand=!x&&brand&&normalized(old).startsWith(normalized(brand));
   if(sameBrand)model=old;
   if(!x&&old&&part&&!model){
     if(confirm(t('Добавить к заявке на ','Додати до запиту на ')+old+'?'))model=old;
     else {
       if(!confirm(t('Начать новую заявку и очистить авто, VIN и список деталей?','Почати новий запит і очистити авто, VIN та список деталей?')))return;
       car.value=vin.value=details.value='';
     }
   }
   if(model&&normalized(model)!==normalized(old)){
     const extendingBrand=old&&normalized(old)===normalized(brandOf({car:model}));
     if((old&&!extendingBrand||vin.value)&&!confirm(t('Сменить авто на ','Змінити авто на ')+model+t(' и очистить VIN и список деталей?',' й очистити VIN та список деталей?')))return;
     if(old&&!extendingBrand||vin.value)vin.value=details.value='';
     car.value=model;
   }
   if(part&&!(x?details.value.includes(' · '+x.sku):details.value.split('\n').includes(part))){
     details.value=[details.value.trim(),part].filter(Boolean).join('\n');
   }
   for(const el of [form.elements.car,form.elements.part])el.dispatchEvent(new Event('input',{bubbles:true}));
   const focus=!form.elements.car.value?form.elements.car:!form.elements.part.value?form.elements.part:form.elements.phone;
   focus.focus({preventScroll:true});form.closest('section').scrollIntoView({block:'center'});
 }
 document.querySelector('[data-pick]').onclick=e=>{e.preventDefault();pick()};
 const prod=window.evProducts;
 let photoMode=false;
 let photoEntry=new URLSearchParams(location.search).get('photos')==='1';
 const hasPhoto=x=>!!(x.photo||prod?.hasPhoto(x));
 const notice=node('p',t('Фото закрыты. Откройте EVLine-32.html и нажмите «Посмотреть карточки с фото» в этом браузере.','Фото закриті. Відкрийте EVLine-32.html і натисніть «Посмотреть карточки с фото» у цьому браузері.'),heading.parentElement);
 notice.hidden=true;
 const togglePhotos=node('button',t('С фото','З фото'),heading.parentElement,'ev-filter');
 togglePhotos.type='button';togglePhotos.hidden=true;
 togglePhotos.onclick=()=>{photoMode=!photoMode;refresh()};
 window.addEventListener('ev32album',()=>{if(!loading)refresh()});
 function render(){
   const count=rows.filter(hasPhoto).length;
   notice.hidden=loading||!photoEntry||count>0;
   if(photoEntry&&count){
     photoEntry=false;
     photoMode=true;
     requestAnimationFrame(()=>heading.parentElement.scrollIntoView({block:'center'}));
   }
   togglePhotos.textContent=photoMode?t('Все товары','Усі товари'):t('С фото','З фото')+' · '+count;
   togglePhotos.hidden=!count;
   togglePhotos.setAttribute('aria-pressed',String(photoMode));
   grid.replaceChildren();
   const query=terms(field.value.trim());
   const words=query.split(/\s+/).map(normalized).filter(Boolean);
   const matches=s=>{
     const raw=terms(s),haystack=normalized(raw);
     return words.every(w=>w.length===1&&/[a-z]/.test(w)
       ?raw.split(/[^a-z0-9]+/).includes(w):haystack.includes(w));
   };
   const filtered=rows.filter(x=>(!photoMode||hasPhoto(x))&&(!brand||brandOf(x)===brand)&&(!category.value||category.value===x.group)&&matches([x.title,x.uk,x.car,x.alias,x.sku,x.oe,x.cross,x.versions,labels[x.group]].join(' ')));
   filtered.sort((a,b)=>Number(hasPhoto(b))-Number(hasPhoto(a)));
   const visible=Math.max(limit,filtered.filter(hasPhoto).length);
   const stocks=stock.filter(el=>(words.length||brand||category.value)
     &&(!category.value||category.value===el.dataset.group)
     &&(!brand||normalized(el.textContent).includes(normalized(brand)))
     &&matches([el.dataset.stock,el.dataset.terms,el.querySelector('span').textContent,labels[el.dataset.group]].join(' ')));
   heading.textContent=photoMode?t("Товары с фото","Товари з фото"):words.length||brand||category.value?t('Результаты поиска','Результати пошуку'):originalHeading;
   const total=stocks.length+filtered.length;
   if(!loading&&!failed&&total)heading.textContent+=' · '+total;
   for(const el of stocks){
     const a=node('a','',grid,'finder-card stock-result');a.href=el.href;
     a.append(el.querySelector('img').cloneNode());node('b',el.querySelector('b').textContent+' · '+el.querySelector('span').textContent,a);
     node('span',t('В наличии','У наявності')+' · '+el.dataset.stock.toUpperCase()+' →',a);
   }
   for(const x of filtered.slice(0,visible)){
     const a=node('article','',grid,'finder-card');
     const top=node('div','',a,'part-car');if(x.photo){
       const img=node('img','',top);img.alt=title(x);img.width=76;img.height=68;img.loading='lazy';img.style.objectFit='contain';
       img.onerror=()=>{img.remove();window.evlinePartSketch?.(top,x)};
       img.src='/api/catalog-photo?id='+encodeURIComponent(x.photo);
     }else if(prod)prod.thumb(top,x);else window.evlinePartSketch?.(top,x);
     const caption=node('div','',top);node('b',x.car,caption);node('small',labels[x.group],caption);
     node('h3',title(x),a);
     const sku=node('span',x.sku,a,'part-code');if(x.alias)sku.append(' / '+x.alias);
     if(prod){
       const open=node('button',t('Подробнее','Докладніше')+' →',a,'ev-open');
       open.type='button';open.setAttribute('aria-label',open.textContent+' '+title(x));
       const view=()=>prod.open(x,()=>pick(x),t('Добавить к заявке','Додати до запиту'));
       open.onclick=view;
       a.onclick=e=>{if(!e.target.closest('button,a')&&!window.getSelection()?.toString())view()};
     }
     const foot=node('div','',a,'part-bottom');
     if(x.usd&&x.uah){
       node('strong','$'+x.usd.toLocaleString('uk-UA')+' / '+x.uah.toLocaleString('uk-UA')+' грн',foot);
       node('small','+ доставка',foot);
     }
     const b=node('button',x.usd?t('Проверить по VIN','Перевірити за VIN'):t('Узнать цену и срок','Дізнатись ціну й термін'),foot);
     b.onclick=()=>pick(x);b.setAttribute('aria-label',b.textContent+' · '+title(x)+' '+x.car);
   }
   limit=visible;more.hidden=filtered.length<=limit;
   if(!more.hidden)more.textContent=t('Показать ещё','Показати ще')+' · '+Math.min(9,filtered.length-limit);
   if(!grid.childElementCount){
     const empty=node('div','',grid,'finder-empty');
     node('b',loading?t('Загружаем детали…','Завантажуємо деталі…'):failed?t('Каталог временно недоступен','Каталог тимчасово недоступний'):t('Не нашли деталь в списке?','Не знайшли деталь у списку?'),empty);
     if(!loading){
       node('button',t('Запросить подбор','Замовити підбір'),empty).onclick=()=>pick();
       if(!failed&&rows.length)node('button',t('Сбросить фильтры','Скинути фільтри'),empty).onclick=()=>{field.value='';category.value='';brand='';photoMode=false;refresh()};
     }
   }
   for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.brand===brand));
 }
 function refresh(){limit=9;render()}
 more.onclick=()=>{limit+=9;render()};
 field.oninput=refresh;
 category.onchange=refresh;
 render();
 fetch('/api/order-catalog').then(r=>{if(!r.ok)throw Error();return r.json()}).then(async data=>{
   rows=(prod?await prod.enrich(data.items):data.items).map(x=>({...x,group:x.group||'other'}));
   for(const value of ['',...new Set([...rows.map(brandOf),...stock.map(el=>el.querySelector('span').textContent.split(' ')[0])])]){
     const b=node('button',value||t('Все марки','Усі марки'),tabs);
     b.dataset.brand=value;b.onclick=()=>{brand=value;refresh()};
   }
   for(const key of Object.keys(labels))if(rows.some(x=>x.group===key))category.add(new Option(labels[key],key));
   if(rows.some(x=>x.usd))$('part-rates').textContent='USD / UAH · '+data.rate+' · '+data.source+' · '+data.date;
 }).catch(()=>{failed=true}).finally(()=>{
   loading=false;render();
   const id=new URLSearchParams(location.search).get('part');
   const x=rows.find(x=>x.sku===id);
   if(x&&prod)prod.open(x,()=>pick(x),t('Добавить к заявке','Додати до запиту'));
 });
})();