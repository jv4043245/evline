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
 const terms=s=>s.toLowerCase().replace(/з[иі]кр/g,'zeekr').replace(/сяом[иі]/g,'xiaomi').replace(/двер[ьиі]/g,'двер');
 const stock=[...document.querySelectorAll('[data-stock]')];
 const heading=document.querySelector('.finder-head h2'),originalHeading=heading.textContent;
 const node=(tag,text,parent,cls='')=>{const e=document.createElement(tag);e.textContent=text;e.className=cls;parent.append(e);return e};
 const labels={body:t('Кузов','Кузов'),glass:t('Стёкла','Скло'),light:t('Оптика','Оптика'),wheel:t('Ходовая и колёса','Ходова й колеса'),electric:t('Электроника','Електроніка'),service:t('Обслуживание','Обслуговування'),other:t('Другие','Інші')};
 const icons={
  body:'M3 16V9l3-1 3-4h7l3 5 2 1v6h-2m-4 0H9m-4 0H3M6 8l13 1M13 4v5M9 16a2 2 0 1 1-4 0 2 2 0 1 1 4 0m10 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  glass:'M2 17 5 6Q12 4 19 6l3 11q-10 3-20 0ZM8 13l4-4m0 5 4-4',
  light:'M13 5c-12 0-12 14 0 14q3-7 0-14ZM18 7l3-1m-3 5h4m-4 4 3 1',
  wheel:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM18 12a6 6 0 1 1-12 0 6 6 0 1 1 12 0ZM12 6v6l5 2m-5-2-4 4',
  electric:'M5 5h14v14H5ZM9 9h6v6H9ZM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
  service:'M21 6l-5 5-3-3 5-5a6 6 0 0 0-8 7l-7 7a3 3 0 0 0 4 4l7-7a6 6 0 0 0 7-8Z',
  other:'M3 7l9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5m-9 5v10'
 };
 function icon(parent,key){
   const box=node('span','',parent,'part-symbol '+key);
   box.innerHTML=`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[key]||icons.other}"/></svg>`;
 }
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
 function render(){
   grid.replaceChildren();
   const query=terms(field.value.trim());
   const words=query.split(/\s+/).map(normalized).filter(Boolean);
   const matches=s=>{
     const raw=terms(s),haystack=normalized(raw);
     return words.every(w=>w.length===1&&/[a-z]/.test(w)
       ?raw.split(/[^a-z0-9]+/).includes(w):haystack.includes(w));
   };
   const filtered=rows.filter(x=>(!brand||brandOf(x)===brand)&&(!category.value||category.value===x.group)&&matches([x.title,x.uk,x.car,x.alias,x.sku,labels[x.group]].join(' ')));
   const stocks=stock.filter(el=>(words.length||brand||category.value)
     &&(!category.value||category.value===el.dataset.group)
     &&(!brand||normalized(el.textContent).includes(normalized(brand)))
     &&matches([el.dataset.stock,el.dataset.terms,el.querySelector('span').textContent,labels[el.dataset.group]].join(' ')));
   heading.textContent=words.length||brand||category.value?t('Результаты поиска','Результати пошуку'):originalHeading;
   for(const el of stocks){
     const a=node('a','',grid,'finder-card stock-result');a.href=el.href;
     a.append(el.querySelector('img').cloneNode());node('b',el.querySelector('b').textContent+' · '+el.querySelector('span').textContent,a);
     node('span',t('В наличии','У наявності')+' · '+el.dataset.stock.toUpperCase()+' →',a);
   }
   for(const x of filtered.slice(0,limit)){
     const a=node('article','',grid,'finder-card');
     const top=node('div','',a,'part-car');if(x.photo){
       const img=node('img','',top);img.alt=title(x);img.width=76;img.height=68;img.loading='lazy';img.style.objectFit='contain';
       img.onerror=()=>{img.remove();icon(top,x.group)};
       img.src='/api/catalog-photo?id='+encodeURIComponent(x.photo);
     }else icon(top,x.group);
     const caption=node('div','',top);node('b',x.car,caption);node('small',labels[x.group],caption);
     node('h3',title(x),a);
     const sku=node('span',x.sku,a,'part-code');if(x.alias)sku.append(' / '+x.alias);
     const foot=node('div','',a,'part-bottom');
     if(x.usd&&x.uah){
       node('strong','$'+x.usd.toLocaleString('uk-UA')+' / '+x.uah.toLocaleString('uk-UA')+' грн',foot);
       node('small','+ доставка',foot);
     }
     const b=node('button',x.usd?t('Проверить по VIN','Перевірити за VIN'):t('Узнать цену и срок','Дізнатись ціну й термін'),foot);
     b.onclick=()=>pick(x);b.setAttribute('aria-label',b.textContent+' · '+title(x)+' '+x.car);
   }
   more.hidden=filtered.length<=limit;
   if(!grid.childElementCount){
     const empty=node('div','',grid,'finder-empty');
     node('b',loading?t('Загружаем детали…','Завантажуємо деталі…'):failed?t('Каталог временно недоступен','Каталог тимчасово недоступний'):t('Не нашли деталь в списке?','Не знайшли деталь у списку?'),empty);
     if(!loading){
       node('button',t('Запросить подбор','Замовити підбір'),empty).onclick=()=>pick();
       if(!failed&&rows.length)node('button',t('Сбросить фильтры','Скинути фільтри'),empty).onclick=()=>{field.value='';category.value='';brand='';refresh()};
     }
   }
   for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.brand===brand));
 }
 function refresh(){limit=9;render()}
 more.onclick=()=>{limit+=9;render()};
 field.oninput=refresh;
 category.onchange=refresh;
 render();
 fetch('/api/order-catalog').then(r=>{if(!r.ok)throw Error();return r.json()}).then(data=>{
   rows=data.items.map(x=>({...x,group:x.group||'other'}));
   for(const value of ['',...new Set([...rows.map(brandOf),...stock.map(el=>el.querySelector('span').textContent.split(' ')[0])])]){
     const b=node('button',value||t('Все марки','Усі марки'),tabs);
     b.dataset.brand=value;b.onclick=()=>{brand=value;refresh()};
   }
   for(const key of Object.keys(labels))if(rows.some(x=>x.group===key))category.add(new Option(labels[key],key));
   if(rows.some(x=>x.usd))$('part-rates').textContent='USD / UAH · '+data.rate+' · '+data.source+' · '+data.date;
 }).catch(()=>{failed=true}).finally(()=>{loading=false;render()});
})();