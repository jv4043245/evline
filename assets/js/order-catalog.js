(async()=>{
 const root=document.getElementById('order-catalog');
 const ru=document.documentElement.lang.startsWith('ru'),t=(a,b)=>ru?b:a;
 const type={original:t('Оригінал','Оригинал'),used:'Б/у',aftermarket:'Аналог',oem:'OEM'};
 const norm=s=>s.toLowerCase().replace(/[\s-]/g,'');
 const node=(tag,text,parent)=>{const el=document.createElement(tag);el.textContent=text;parent.append(el);return el};
 function select(x){
   const need=[x.car,x.title,x.sku].join(' · ');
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
 if(!items?.length)return;
 const style=document.createElement('link');style.rel='stylesheet';style.href='/assets/order-catalog.css';document.head.append(style);
 root.hidden=false;
 node('h2',t('Запчастини під замовлення','Запчасти под заказ'),root);
 const input=node('input','',root);input.type='search';input.placeholder=t('Модель, назва або артикул','Модель, название или артикул');
 const grid=node('div','',root),more=node('button',t('Показати ще','Показать ещё'),root);
 node('small',t('Орієнтовні ціни. Сумісність і вартість перевіримо за VIN.','Ориентировочные цены. Совместимость и стоимость проверим по VIN.')+' USD / UAH · '+rate+' · '+date+' · '+source,root);
 let limit=6;
 function render(){
  grid.replaceChildren();
  const filtered=items.filter(x=>norm(x.car+x.sku+x.title).includes(norm(input.value)));
  for(const x of filtered.slice(0,limit)){
   const card=node('article','',grid);
   node('small',x.car+' · '+(type[x.variant]||''),card);
   node('h3',x.title,card);node('span',x.sku,card);
   node('strong','$'+x.usd.toLocaleString('uk-UA')+' / '+x.uah.toLocaleString('uk-UA')+' грн',card);
   node('small','+ доставка',card);
   node('button',t('Уточнити за VIN','Уточнить по VIN'),card).onclick=()=>select(x);
  }
  more.hidden=filtered.length<=limit;
  if(!filtered.length)node('p',t('Залиште запит на підбір у формі.','Оставьте запрос на подбор в форме.'),grid);
 }
 input.oninput=()=>{limit=6;render()};more.onclick=()=>{limit+=6;render()};render();
 const chosen=items.find(x=>[x.car,x.title,x.sku].join(' · ')===requested);
 if(chosen&&document.querySelector('#hero-form'))select(chosen);
})().catch(()=>{});
