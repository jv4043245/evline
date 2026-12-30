(async()=>{
 const root=document.getElementById('order-catalog');
 const ru=document.documentElement.lang.startsWith('ru'),t=(a,b)=>ru?b:a;
 const type={original:t('Оригінал','Оригинал'),used:'Б/у',aftermarket:'Аналог',oem:'OEM'};
 const norm=s=>s.toLowerCase().replace(/[\s-]/g,'');
 const node=(tag,text,parent)=>{const el=document.createElement(tag);el.textContent=text;parent.append(el);return el};
 function select(x){
   const need=[x.car,x.title,x.sku].join(' · ');
   const local=document.querySelector('#parts-request form[data-telegram-parts-form]');
   if(local){
     if(local.elements.vin.value&&local.elements.car.value!==x.car){
       if(!confirm(t('Змінити авто й очистити VIN?','Сменить автомобиль и очистить VIN?')))return;
       local.elements.vin.value='';
     }
     local.elements.car.value=x.car;
     local.elements.part.value=x.title+' · '+x.sku;
     local.elements.phone.focus({preventScroll:true});
     local.closest('section').scrollIntoView({block:'center'});return;
   }
   const form=[...document.querySelectorAll('#hero-form,#hero-mobile-form')].find(f=>f.getClientRects().length);
   if(!form){location.href=(ru?'/ru/':'/')+'?part='+encodeURIComponent(need)+'#order-catalog';return}
   const field=form.elements.need,brand=form.elements.brand;
   if(!field.value||field.value===need)field.value=need;
   else if(!field.value.includes(need))field.value+=', '+need;
   const opt=[...brand.options].find(o=>o.value&&x.car.toLowerCase().startsWith(o.text.toLowerCase()+' '));
   if(opt&&!brand.value)brand.value=opt.value;
   field.dispatchEvent(new Event('input',{bubbles:true}));
   form.scrollIntoView({block:'center'});field.focus({preventScroll:true});
 }
 const requested=new URLSearchParams(location.search).get('part');
 const res=await fetch('/api/order-catalog');
 if(!res.ok)return;
 const {items,date,rate,source}=await res.json();
 if(items&&!ru)for(const x of items)if(x.uk)x.title=x.uk;
 if(!items?.length)return;
 node('h2',t('Запчастини під замовлення','Запчасти под заказ'),root);
 const input=node('input','',root);input.type='search';input.placeholder=t('Модель, назва або артикул','Модель, название или артикул');
 const grid=node('div','',root);
 if(items.some(item=>item.usd))node('small',t('Орієнтовні ціни. Сумісність і вартість перевіримо за VIN.','Ориентировочные цены. Совместимость и стоимость проверим по VIN.')+' USD / UAH · '+rate+' · '+date+' · '+source,root);
 const actions=node('div','',root);
 actions.className='catalog-actions';
 const more=node('button',t('Показати ще','Показать ещё'),actions);
 const full=node('a',t('Весь каталог →','Весь каталог →'),actions);
 full.hidden=!!document.querySelector('#parts-request form');
 full.href=ru?'/ru/zapchasti-kitajskih-avto/':'/zapchastyny-kytajskyh-avto/';
 let limit=full.hidden?9:3;
 function render(){
  const next=document.createDocumentFragment();
  const filtered=items.filter(x=>norm(x.car+x.sku+x.title+(x.uk||'')+(x.alias||'')).includes(norm(input.value)));
  for(const x of filtered.slice(0,limit)){
   const card=node('article','',next);
   node('small',x.car+' · '+(type[x.variant]||t('Під замовлення','Под заказ')),card);
   if(x.photo){
     const pic=node('img','',card);pic.width=90;pic.height=74;pic.style.objectFit='contain';pic.alt=x.title;pic.loading='lazy';
     pic.onerror=()=>{pic.remove();window.evlinePartSketch?.(card,x)};
     pic.src='/api/catalog-photo?id='+encodeURIComponent(x.photo);
   }else window.evlinePartSketch?.(card,x);
   node('h3',x.title,card);node('span',x.sku,card);
   if(x.usd&&x.uah)node('strong','$'+x.usd.toLocaleString('uk-UA')+' / '+x.uah.toLocaleString('uk-UA')+' грн',card);
   if(x.usd)node('small','+ доставка',card);
   node('button',x.usd?t('Уточнити за VIN','Уточнить по VIN'):t('Дізнатися ціну й термін','Узнать цену и срок'),card).onclick=()=>select(x);
  }
  if(!filtered.length)node('p',t('Залиште запит на підбір у формі.','Оставьте запрос на подбор в форме.'),next);
  grid.replaceChildren(next);
  more.hidden=filtered.length<=limit;
 }
 input.oninput=()=>{limit=full.hidden?9:3;render()};more.onclick=()=>{limit+=6;render()};render();
 root.hidden=false;
 const chosen=items.find(x=>[x.car,x.title,x.sku].join(' · ')===requested);
 if(chosen&&document.querySelector('#hero-form'))select(chosen);
})().catch(()=>{});
