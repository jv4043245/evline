function start(DB,SCHEMES,TH,originals,stock,archive,cc,ev,qx,offers,refs){
function positionKey(v){return String(v??'').trim().replace(/^0+(?=\d+$)/,'')}
function matchesAt(key,pos){
 const entry=SCHEMES.data[key]
 return entry&&Object.hasOwn(entry[4],positionKey(pos))?entry[4][positionKey(pos)]:[]
}
function markPoints(holder,key,pos,context){
 const data=SCHEMES.data[key],coords=matchesAt(key,pos)
 if(!coords.length)return
 const [, ,w,h]=data
 const layer=document.createElement('div')
 layer.className='callouts';layer.setAttribute('aria-hidden','true')
 const badges=[]
 for(const [x,y] of coords){
  let point=document.createElement('span')
  point.className='spot'
  point.style.left=x/w*100+'%';point.style.top=y/h*100+'%'
  layer.append(point)
  if(!badges.length||context==='zoom'){
   const label=document.createElement('b')
   label.className='marker '+(x>w/2?'to-left':'to-right')
   label.textContent=pos;point.append(label);badges.push(label)
  }
 }
 holder.append(layer)
}
let resizeStage
function markStage(stage,key,pos){
 const data=SCHEMES.data[key]
 if(!data)return
 const [, ,w,h]=data
 const canvas=document.createElement('div')
 canvas.className='stampArea';stage.append(canvas)
 markPoints(canvas,key,pos,'card')
 const fit=()=>{
  const scale=Math.min((stage.clientWidth-30)/w,(stage.clientHeight-30)/h)
  if(scale<=0)return
  canvas.style.width=w*scale+'px';canvas.style.height=h*scale+'px'
  for(const img of stage.querySelectorAll('img')){
   img.style.width=canvas.style.width;img.style.height=canvas.style.height
  }
 }
 resizeStage=new ResizeObserver(fit);resizeStage.observe(stage);fit()
 const imgs=[...stage.querySelectorAll('img')]
 for(let img of imgs)img.style.visibility='hidden'
 canvas.hidden=true
 Promise.all(imgs.map(i=>i.decode())).then(()=>{
  for(const img of imgs)img.style.visibility='visible'
  canvas.hidden=false
 }).catch(()=>{
  if(stage.isConnected)stage.textContent=tr('Схема недоступна','Схема недоступна','Diagram unavailable')
 })
}

let mode='auto', demo=true
const symbols={
 mount:'M13 20A19 9 0 1 0 51 20A19 9 0 1 0 13 20ZM24 20A8 4 0 1 0 40 20A8 4 0 1 0 24 20ZM13 20V29C13 41 51 41 51 29V20M18 36V45C18 55 46 55 46 45V36M24 39V49M32 40V51M40 39V49',
 bolt:'M19 7H45L50 13V20H14V13ZM24 20V52L28 57H36L40 52V20M24 29L40 25M24 36L40 32M24 43L40 39M24 50L40 46',
 rivet:'M30 5H34V24H30ZM13 29Q14 24 21 24H43Q50 24 51 29V31H13ZM24 31V52Q32 60 40 52V31M30 32V48M34 32V48',
 screw:'M12 12H52L39 24H25ZM26 24V45L32 57L38 45V24M22 30L42 25M22 37L42 32M22 44L42 39M27 49L37 46M28 12L29 17H35L36 12',
 nut:'M9 32L20 12H44L55 32L44 52H20ZM21 32A11 11 0 1 0 43 32A11 11 0 1 0 21 32Z',
 washer:'M9 32A23 23 0 1 0 55 32A23 23 0 1 0 9 32ZM21 32A11 11 0 1 0 43 32A11 11 0 1 0 21 32Z',
 ring:'M11 32A21 21 0 1 0 53 32A21 21 0 1 0 11 32ZM16 32A16 16 0 1 0 48 32A16 16 0 1 0 16 32Z',
 clip:'M22 10H42V16H22ZM29 16V22M35 16V22M11 22H53V28H11ZM23 28L19 43L26 40L28 54H36L38 40L45 43L41 28M32 28V48'
}
function controls(){
 $('intro').textContent=tr('Сравните обложки одних и тех же деталей','Порівняйте обкладинки тих самих деталей','Compare covers for the same parts')
 $('modes').innerHTML=['auto','all','icon'].map((k,i)=>'<button data-mode="'+k+'" aria-pressed="'+(mode===k)+'">'+[tr('По типу детали','За типом деталі','By part type'),tr('Все схемы','Усі схеми','All diagrams'),tr('Символы','Символи','Icons')][i]+'</button>').join('')
 $('scope').textContent=demo?tr('Весь каталог →','Увесь каталог →','Full catalogue →'):tr('← Примеры','← Приклади','← Examples')
 $('title').textContent=demo?tr('Что показать на плитке','Що показати на плитці','Tile preview'):tr('Каталог запчастей','Каталог запчастин','Parts catalogue')
 document.body.classList.toggle('examples',demo)
}
function demoRows(){return EXAMPLES.map(k=>ids.get(k))}
function paint(el,i,m){
 const r=items[i],j=r[6].indexOf(m),[id,kind]=TH.picks[i][j]
 const pref=preferred(r),pos=pref?pref[3]:r[10][j][2]
 let node=TH.nodes[id]
 if(pref&&pref[2]!==node?.[4]){
  const [file,base]=SCHEMES.data[pref[2]]
  node=[file,base,0,null,pref[2]]
 }
 const box=document.createElement('div');box.className='cover'
 el.prepend(box)
 const caption=document.createElement('span');caption.className='cap'
 function fallback(){
  box.replaceChildren();box.className='cover symbol'
  const symbol=r[0]==='BYD|1013206800'?'mount':kind
  if(symbols[symbol])box.innerHTML='<svg width="74" viewBox="0 0 64 64"><path d="'+symbols[symbol]+'" stroke="#164850" stroke-width="2.3" stroke-linejoin="round" stroke-linecap="round" fill="none"/></svg>'
  else icon(box,[r[0],r[1],r[10][j][0],r[3]])
  caption.textContent=tr('Символ','Символ','Icon')
  if(node)el.querySelector('small').textContent=cats[r[3]][lang]+' · '+tr('Схема внутри','Схема всередині','Diagram inside')
  box.append(caption)
 }
 if(mode==='icon'||!node||mode==='auto'&&!TH.allowed.includes(kind))return fallback()
 const [src,bg,count,crop,key]=node
 const holder=document.createElement('div');holder.className='sheet';box.append(holder)
 const layers=[bg,src].filter(Boolean)
 holder.style.visibility='hidden';let loaded=0
 for(const path of layers){
  const img=new Image();img.alt='';img.loading='lazy';img.onerror=fallback;img.onload=()=>{if(++loaded===layers.length)holder.style.visibility='visible'};img.src=archive.url(path);holder.append(img)
 }
 caption.textContent=tr('Схема','Схема','Diagram')+(pos?' · № '+pos:'')
 box.append(caption)
 const sub=el.querySelector('small');sub.textContent=cats[r[3]][lang]
 if(crop){
  const [w,h,ox,oy,ow,oh]=crop
  const points=matchesAt(key,pos)
  const x=Math.min(ox,...points.map(p=>p[0])),y=Math.min(oy,...points.map(p=>p[1]))
  const bw=Math.max(ox+ow,...points.map(p=>p[0]))-x,bh=Math.max(oy+oh,...points.map(p=>p[1]))-y
  const scale=Math.min(Math.min(265,window.innerWidth-78)/bw,150/bh)
  holder.style.cssText+=';width:'+w*scale+'px;height:'+h*scale+'px;left:calc(50% - '+(x+bw/2)*scale+'px);top:'+(91-(y+bh/2)*scale)+'px'
  markPoints(holder,key,pos,'tile')
 }else if(matchesAt(key,pos).length){
  const [, ,w,h]=SCHEMES.data[key],scale=Math.min(265/w,150/h)
  holder.style.cssText+=';width:'+w*scale+'px;height:'+h*scale+'px;top:'+(91-h*scale/2)+'px'
  markPoints(holder,key,pos,'tile')
 }
}

'use strict';
const $=id=>document.getElementById(id),part=$('part'),bag=$('basket'),query=$('parts-query'),model=$('model'),cat=$('cat'),store={},languages=['ru','uk','en'],params=new URLSearchParams(location.hash.slice(1));
const {items,names,models,short,nodes}=DB
const newCount=items.length
store.photos=originals
store.stock=stock
for(const [i,x] of stock.entries()){
 const photo=originals.find(o=>o.id===x.id)
 const model=x.rows[0][0]
 let m=models.indexOf(model)
 if(m<0){m=models.push(model)-1;short.push(model)}
 const t=names.push([x.ru,x.uk,photo?.titles[2]||x.en,'edited',x.ru])-1
 items.push([x.id,x.oe,t,x.category,photo?'photos':'stock',photo?originals.indexOf(photo):i,[m],'A',false,[],[[t,t,'']],null])
 TH.picks.push([[-1,'none']])
}
DB.versionCount=models.length
let photos=originals.length&&params.has('photos')?params.get('photos')==='1':!!document.body.dataset.photos
const ids=new Map(items.map((r,i)=>[r[0],i])),brands=[...new Set(items.map(r=>r[0].split('|')[0]))];
let lang=Math.max(0,languages.indexOf(params.get('lang')||document.documentElement.lang)),brand='',selected='',category='',only=false,limit=18,active=null,position=0,rows=[],timer,nonce=0,chosen=[],pending='',lastFocus;
const tr=(...v)=>v[lang],esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),title=(r,m=focusModel(r))=>names[r[10]?.[r[6].indexOf(m)]?.[0]??r[2]][lang],fmt=n=>n.toLocaleString(['ru-RU','uk-UA','en-US'][lang]),words=s=>s.toLowerCase().replaceAll('ё','е').replace(/[^а-яa-z0-9іїєґ一-龥]/gu,'');
const cats={body:['Кузов','Кузов','Body'],electric:['Электрика','Електрика','Electrical'],chassis:['Ходовая и тормоза','Ходова й гальма','Chassis & brakes'],lights:['Оптика','Оптика','Lighting'],power:['Двигатель и охлаждение','Двигун і охолодження','Powertrain & cooling'],inside:['Салон','Салон','Interior'],fix:['Крепёж','Кріплення','Fasteners'],other:['Другие детали','Інші деталі','Other parts']};
const aliases={'бид':'byd','бяд':'byd','бід':'byd','биайди':'byd','байд':'byd','биді':'byd','сонг':'song','сонґ':'song','плюс':'plus','сил':'seal','сіл':'seal','силион':'sealion','силіон':'sealion','хан':'han','танг':'tang','юань':'yuan','долфин':'dolphin','зикр':'zeekr','зекр':'zeekr','зікр':'zeekr','ликсян':'liauto','лисян':'liauto','лісян':'liauto','ли':'li','лі':'li','авто':'auto','нио':'nio','ніо':'nio','сяоми':'xiaomi','сяомі':'xiaomi','денза':'denza','джили':'geely','джилі':'geely','джетур':'jetour','фары':'фар','фари':'фар','фара':'фар','бампера':'бампер','амортизаторы':'амортизатор','амортизатори':'амортизатор','радиатора':'радиатор','радіатора':'радіатор'};
const searchNames=names.map(a=>words(a.slice(0,3).join(' '))+' '+words(a[4])),searchModels=models.map(m=>words(m)),carChoices=[...new Set(short.slice(0,DB.versionCount||85))].sort()
function pretty(m){return m.replace('привод сверить по VIN',tr('привод сверить по VIN','привід звірити за VIN','check drivetrain by VIN')).replace('Zeekr','ZEEKR').replace('исполнение 2019 с кожухом запаски',tr('исполнение 2019 с кожухом запаски','версія 2019 з кожухом запаски','2019 with spare wheel cover')).replace('год не указан',tr('год не указан','рік не вказаний','year unspecified')).replace('Южная Америка',tr('Южная Америка','Південна Америка','South America')).replace('экспортная',tr('экспортная','експортна','export')).replace('Турция, серо-голубой салон',tr('Турция, серо-голубой салон','Туреччина, сіро-блакитний салон','Turkey, blue-grey interior')).replace('Латинская Америка, европейский стандарт, сине-зелёный салон',tr('Латинская Америка, европейский стандарт, сине-зелёный салон','Латинська Америка, європейський стандарт, синьо-зелений салон','Latin America, European standard, blue-green interior'))}
function switcher(){return ['RU','UA','EN'].map((n,i)=>'<button data-lang="'+i+'" aria-pressed="'+(i===lang)+'">'+n+'</button>').join('')}
function url(){
 const p=new URLSearchParams({lang:languages[lang]})
 p.set('photos',photos?'1':'0')
 if(active){p.set('id',active.id);p.set('v',position)}
 location.replace('#'+p)
}
function selectLanguage(i){lang=i;layout();if(active)product();if(bag.open)basket();url()}
function layout(){
 document.documentElement.lang=languages[lang]
 document.title=tr('Каталог запчастей','Каталог запчастин','Parts catalogue')+' | EVLine'
 document.querySelector('header .langs').innerHTML=switcher()
 $('route').innerHTML=tr('Из Китая','З Китаю','From China')+' <img src="ev32/china.svg" alt=""> → '+tr('в Украину','в Україну','to Ukraine')+' <img src="ev32/ukraine.svg" alt="">'
 $('heading').textContent=tr('Запчасти для китайских авто','Запчастини для китайських авто','Parts for Chinese cars')
 $('subtitle').textContent=tr('Найдите деталь по модели или номеру и добавьте её в список для расчёта цены.','Знайдіть деталь за моделлю або номером і додайте її до списку для розрахунку ціни.','Find a part by model or number and add it to your quote list.')
 hubLayout();query.placeholder=tr('Деталь, модель или артикул','Деталь, модель або артикул','Part, model or OE number');query.setAttribute('aria-label',query.placeholder)
 $('quick').textContent=tr('Быстрый выбор модели','Швидкий вибір моделі','Choose a model')
 $('try').innerHTML=tr('Например','Наприклад','Try')+' '+[archive?'10132068-00':'1437323400',archive?'NIO EC7':'BYD Song L',tr('фара','фара','headlight')].map(t=>'<button data-query="'+t+'">'+t+'</button>').join('')
 $('title').textContent=tr('Каталог запчастей','Каталог запчастин','Parts catalogue')
 $('photos').hidden=!originals.length;$('only').hidden=!archive;$('photos').textContent=tr('С фото','З фото','With photos')+' · '+originals.length
 $('only').textContent=tr('Только со схемой','Лише зі схемою','With diagrams')
 $('reset').textContent=tr('Сбросить','Скинути','Reset')
 $('part-more').textContent=tr('Показать ещё','Показати ще','Show more')
 $('note').textContent=tr('Тестовый каталог EVLine 3.2. Названия переведены автоматически и требуют сверки. Цены и наличие уточняются. Заявки не отправляются.','Тестовий каталог EVLine 3.2. Назви перекладено автоматично й потрібно звірити. Ціни й наявність уточнюються. Заявки не надсилаються.','EVLine 3.2 test catalogue. Automatically translated names need review. Confirm pricing and availability separately. Requests are not sent.')
 filters();badge();filter()
}
function filters(){
 $('part-brands').innerHTML=(photos?['BYD']:['',...brands]).map(b=>'<button data-brand="'+esc(b)+'" aria-pressed="'+(b===brand)+'">'+(esc(pretty(b))||tr('Все марки','Усі марки','All brands'))+'</button>').join('')
 let cars=(photos?[...new Set(originals.map(x=>x.model))]:carChoices).filter(m=>!brand||m.startsWith(brand+' ')),opts=(a,b)=>'<option value="'+esc(a)+'">'+esc(b)+'</option>'
 model.innerHTML=opts('',tr('Все модели','Усі моделі','All models'))+cars.map(m=>opts(m,pretty(m))).join('');model.value=selected
 cat.innerHTML=opts('',tr('Все категории','Усі категорії','All categories'))+Object.entries(cats).map(([k,v])=>opts(k,v[lang])).join('');cat.value=category
 for(let field of [model,cat])field.setAttribute('aria-label',field.options[0].text)
}
function reset(){photos=false;url();brand=category=selected=query.value='';only=false;limit=18;filters();filter()}
function tokens(){return query.value.toLowerCase().trim().split(/\s+/).map(x=>words(x)).filter(Boolean).map(x=>aliases[x]||x)}
function matchText(r,m,t){
 let ref=r[10]?.[r[6].indexOf(m)]
 return searchModels[m].includes(t)||searchNames[ref?.[0]??r[2]].includes(t)||(ref&&searchNames[ref[1]].includes(t))
}
function preferred(r){
 const pref=SCHEMES.preferred?.[r[0]]
 if(!pref||selected&&short[pref[0]]!==selected)return
 const q=words(query.value)
 if(!q||q===words(r[1]))return pref
}
function focusModel(r){
 const pref=preferred(r)
 if(pref)return pref[0]
 const terms=tokens(),s=(only?r[9]:r[6]).filter(m=>!selected||short[m]===selected)
 return s.find(m=>terms.length&&terms.every(t=>matchText(r,m,t)||r[0].toLowerCase().includes(t)))??s[0]??r[6][0]
}
function filter(){
 let q=tokens(),full=words(query.value),cars=selected?new Set(models.map((m,i)=>short[i]===selected?i:-1)):null,exact=[]
 rows=[]
 for(let i=photos?newCount:0;i<items.length;i++){
  if(photos&&items[i][4]!=='photos')continue
  let r=items[i],available=only?r[9]:r[6]
  if((brand&&!r[0].startsWith(brand+'|'))||!available.length||(category&&category!==r[3])||(cars&&!available.some(m=>cars.has(m))))continue
  if(full){
   let oe=r[0].split('|')[1].toLowerCase()
   if(oe===full){exact.push(i);continue}
   if(!oe.includes(full)&& !available.some(m=>(!cars||cars.has(m))&&q.every(s=>oe.includes(s)||matchText(r,m,s))))continue
  }
  rows.push(i)
 }
 if(exact.length)rows=exact
 if(!photos&&!brand&&!selected&&!category&&!only&&!full){
  const featured=['BYD|1013206800','BYD|1132525500','Zeekr|6600137689','Avatr|0910605010S214','BYD|1320529700','Geely|6608486254'].map(k=>ids.get(k)).filter(i=>i!==undefined)
  rows=featured.concat(rows.filter(i=>!featured.includes(i)))
 }
 $('photos').setAttribute('aria-pressed',photos)
 $('only').hidden=photos||!archive
 $('total').textContent=(photos?tr('Из исходной подборки · ','З початкової добірки · ','Original collection · '):'')+tr('Найдено','Знайдено','Results')+' · '+fmt(rows.length)
 $('only').setAttribute('aria-pressed',only);$('reset').hidden=!(photos||brand||selected||category||query.value||only)
 show()
}
function icon(el,r){evlinePartSketch(el,{title:names[r[2]][0],uk:names[r[2]][1],group:({lights:'light',chassis:'wheel',power:'service',electric:'electric',body:'body'})[r[3]]})}
function inBag(k){return chosen.some(v=>v.key===k)}
function tile(r,m){
 const pref=preferred(r)
 const ref=pref?[r[2],pref[4],pref[3]]:r[10]?.[r[6].indexOf(m)],n=names[ref?.[0]??r[2]],node=ref?names[ref[1]][lang]:''
 let extra=[]
 if(ref?.[0]!==ref?.[1]&&node&&node.toLowerCase()!==n[lang].toLowerCase())extra.push(node)
 if(ref?.[2])extra.push('№ '+ref[2])
 if(n[3]==='check'&&lang<2&&n[lang]!==n[2])extra.push(n[2])
 return '<h3>'+esc(n[lang])+'</h3>'+(extra.length?'<div class="place">'+esc(extra.join(' · '))+'</div>':'')
}
function show(){
 const g=$('results');g.replaceChildren()
 for(let i of rows.slice(0,limit)){
  let r=items[i],m=focusModel(r),el=document.createElement('article');el.className='finder-card';el.dataset.id=i
  el.innerHTML='<div class="part-car"><div><strong>'+esc(pretty(short[m]))+'</strong><small>'+esc(cats[r[3]][lang])+(r[9].includes(m)?' · '+tr('Схема','Схема','Diagram'):'')+'</small></div></div>'+tile(r,m)+'<span class="part-code">OE '+esc(r[1])+'</span><div class="cardline"><button class="open">'+tr('Подробнее','Докладніше','View details')+' →</button><button class="add" aria-label="'+tr('В список','До списку','Add to list')+' '+esc(r[1])+'" aria-pressed="'+inBag(r[0])+'">'+(inBag(r[0])?'✓':'+')+'</button></div>'
  if(r[4]==='photos'){
   const img=new Image();img.src=originals[r[5]].photos[0];img.alt=title(r);img.className='real-photo';el.prepend(img)
  }else paint(el,i,m)
  g.append(el)
 }
 if(!rows.length)g.innerHTML='<div class="finder-empty"><strong>'+tr('Совпадений нет','Збігів немає','No matches')+'</strong><button id="newReq">'+tr('Добавить запрос в список','Додати запит до списку','Save request')+'</button><button id="clear">'+$('reset').textContent+'</button></div>'
 $('part-more').hidden=limit>=rows.length
}
function badge(){saveList();$('listBtn').textContent=tr('Мой список','Мій список','My list')+' · '+chosen.length}
function toggle(i,version){
 let r=items[i];if(inBag(r[0]))chosen=chosen.filter(v=>v.key!==r[0]);else chosen.push({key:r[0],version:version||models[focusModel(r)]})
 badge();show();if(active)product()
}
async function openItem(i,v){
 const r=items[i],ticket=++nonce
 if(!r)return
 lastFocus=i
 try{if(!store[r[4]])store[r[4]]=await archive.json(r[4])}catch{$('status').textContent=tr('Не удалось открыть деталь. Повторите попытку.','Не вдалося відкрити деталь. Спробуйте знову.','Unable to load part. Please retry.');return}
 if(ticket!==nonce)return
 active=store[r[4]][r[5]]
 if(active.id!==r[0])throw Error('Index mismatch')
 const target=models[focusModel(r)],j=active.rows.findIndex(a=>a[0]===target&&(!r[9].includes(models.indexOf(target))||a[11]))
 position=Number.isInteger(v)&&active.rows[v]?v:(preferred(r)?.[1]??Math.max(0,j))
 product();if(!part.open)part.showModal();url()
}
const notes={
body:['Сравните форму и точки крепления со снятой деталью.','Порівняйте форму й точки кріплення зі знятою деталлю.','Compare the shape and mounting points with the original part.'],
electric:['Сверьте маркировку и разъёмы с вашей деталью.','Звірте маркування та роз’єми з вашою деталлю.','Compare the markings and connectors with your part.'],
lights:['Сверьте сторону установки и исполнение оптики.','Звірте бік встановлення й виконання оптики.','Check the mounting side and lighting specification.'],
chassis:['Уточните исполнение ходовой части и место установки.','Уточніть виконання ходової частини й місце встановлення.','Check the chassis specification and installation position.'],
power:['Сверьте модификацию автомобиля и код узла.','Звірте модифікацію автомобіля й код вузла.','Check the vehicle variant and assembly code.'],
inside:['Сверьте исполнение салона и цвет отделки.','Звірте виконання салону й колір оздоблення.','Check the interior version and trim colour.'],
fix:['Сверьте размеры крепежа и нужное количество.','Звірте розміри кріплення та потрібну кількість.','Check the fastener dimensions and required quantity.'],
other:['Сравните заводскую маркировку с номером OE.','Порівняйте заводське маркування з номером OE.','Compare the factory marking against the OE number.']}
const closeX=()=>'<button class="ev-x" data-close aria-label="'+tr('Закрыть','Закрити','Close')+'">×</button>'
function product(){
 const x=active,r=items[ids.get(x.id)],a=x.rows[position],v=names[r[11]?.[position]??r[2]],bg=x.backgrounds?.[a[1]],src=a[11]?archive.url(a[11]):'',link=src?'drawing32.html#'+encodeURIComponent(a[1])+'/'+encodeURIComponent(a[3])+'/'+languages[lang]:src
 const di=tr('Схема узла','Схема вузла','Assembly diagram'),zoom=tr('Увеличить схему','Збільшити схему','Enlarge diagram'),no=x.hidden_drawings?.[a[1]]
 const graphics=src?'<img src="'+esc(src)+'" alt="'+di+'">'+(bg?'<img class="over" src="'+esc(archive.url(bg))+'" alt="">':'')+'<a target="_blank" aria-label="'+zoom+'" href="'+esc(link)+'"></a><a target="_blank" class="ev-zoom" aria-label="'+zoom+'" href="'+esc(link)+'">⤢</a>':''
 const field=(label,value)=>value?'<dt>'+label+'</dt><dd>'+esc(value)+'</dd>':''
 let media='<div class="ev-media"><div class="ev-stage '+(src?'live':'')+'">'+graphics+'</div><small class="ev-caption">'+(src?di+(a[3]?' · № '+esc(a[3]):'')+' · '+tr('Фото детали нет','Фото деталі немає','No part photo'):tr('Иллюстрация категории','Ілюстрація категорії','Category illustration')+' · '+(no?tr('Схема неполная','Схема неповна','Incomplete diagram'):tr('Схемы нет','Схеми немає','No diagram')))+'</small>'+
 (x.rows.length>1?'<label>'+tr('Версия автомобиля и позиция','Версія автомобіля й позиція','Vehicle version and position')+' · '+x.rows.length+'<select id="version">'+x.rows.map((d,j)=>'<option value="'+j+'" '+(j===position?'selected':'')+'>'+esc(pretty(d[0]))+' · '+esc(d[1])+' № '+esc(d[3]||'—')+(d[11]?(matchesAt(d[1],d[3]).length?tr(' · с подсветкой',' · з підсвічуванням',' · highlighted'):''):' *')+'</option>').join('')+'</select></label>':'')+'</div>'
 if(x.photos?.length){
  const label=tr('Фото детали','Фото деталі','Part photo')
  media='<div class="ev-media"><div class="ev-stage live"><img id="realMain" alt="'+label+'" src="'+x.photos[0]+'"><a target="_blank" href="'+x.photos[0]+'" aria-label="'+label+'"></a></div><small class="ev-caption">'+label+' · '+x.photos.length+'</small><div class="thumbs">'+x.photos.map((p,i)=>'<button data-pic="'+i+'"><img src="'+p+'" alt="'+label+' '+(i+1)+'"></button>').join('')+'</div></div>'
 }
 const detail=(!position&&v[3]==='edited'&&x[languages[lang]]?.description)||((src&&a[3]?tr('На схеме '+pretty(short[models.indexOf(a[0])])+' деталь отмечена номером ','На схемі '+pretty(short[models.indexOf(a[0])])+' деталь позначено номером ','The '+pretty(short[models.indexOf(a[0])])+' diagram lists this part at position ')+a[3]+'. ':'')+notes[r[3]][lang])
 const review=names[nodes[a[2]]]?.[3]==='conflict'||x.grade==='C'||['check','missing','recovered','conflict'].includes(v[3])||x.names.length>1
 const sourceNotice=v[3]==='missing'?tr('Источник не указал название детали. Сверьте номер и схему.','Джерело не вказало назву деталі. Звірте номер і схему.','The source omits the part name. Check the number and diagram.'):lang!==2&&['machine','check','structured'].includes(v[3])?tr('Исходное название','Початкова назва','Original name'):''
 const reference=tr('Сведения из каталога','Відомості з каталогу','Catalogue reference')
 let node=a[6]==='铝排'&&a[2]==='Copper bar'?['Материал узла требует проверки','Матеріал вузла потребує перевірки','Assembly material needs review']:a[2]?names[nodes[a[2]]]:null,nodeName=node?.[lang]===['Деталь по номеру OE','Деталь за номером OE','Part by OE number'][lang]?a[2]:node?.[lang]
 const info='<div class="ev-info"><strong class="ev-model">'+esc(pretty(short[models.indexOf(a[0])]))+'</strong><h2 id="partName">'+esc(v[lang])+'</h2><dl>'+field('OE',x.oe)+field(tr('Код детали','Код деталі','Part code'),a[8]!==a[4]&&a[8].length<48?a[8]:'')+field(tr('Узел','Вузол','Assembly'),nodeName)+field(tr('Позиция','Позиція','Position'),a[3])+'</dl>'+
 (review?'<p class="warn">'+tr('Номер или назначение нужно уточнить до заказа.','Номер або призначення потрібно уточнити до замовлення.','Confirm the number or function before ordering.')+'</p>':'')+
 '<p class="ev-note">'+esc(detail)+' '+tr('Совместимость нужно проверить по VIN.','Сумісність потрібно перевірити за VIN.','Fitment must be checked against the VIN.')+'</p>'+
 (sourceNotice?'<p class="origin">'+sourceNotice+(a[6]||v[4]?' · '+esc(a[6]||v[4]):'')+'</p>':'')+'<details><summary>'+reference+'</summary><div class="ev-details">'+esc(pretty(a[0]))+'<br>'+esc(a[1])+' · '+esc(a[2])+'<br>'+esc(a[6]||'—')+(a[8]?'<br>'+esc(a[8]):'')+(x.names.length>1?'<br>'+x.names.filter(n=>n!==a[6]).map(esc).join('<br>'):'')+'</div></details></div>'
 part.innerHTML='<div class="ev-top"><span>'+cats[r[3]][lang]+'</span><div class="langs">'+switcher()+'</div>'+closeX()+'</div><div class="ev-content">'+media+info+'</div><div class="ev-bottom"><span>'+tr('Цена и наличие по запросу','Ціна й наявність за запитом','Price and availability on request')+'</span><button class="ev-cta" id="addItem">'+(inBag(x.id)?tr('Открыть список','Відкрити список','View list'):tr('Добавить в список','Додати до списку','Add to list'))+'</button></div>'
 const infoMore=typeof PARTDETAIL==='undefined'?null:PARTDETAIL[x.id]
 if(infoMore&&(infoMore[0]===a[1]||['photos','stock'].includes(r[4]))){
  const [nodeRef,code,remark,options]=infoMore
  const dl=document.createElement('details')
  dl.innerHTML='<summary>'+tr('Справка PartsBond','Довідка PartsBond','PartsBond reference')+'</summary><div class="ev-details">'+[nodeRef,code,remark,...options].filter(Boolean).map(esc).join('<br>')+'<p>'+tr('Список справочный. Проверьте исполнение по VIN.','Список довідковий. Перевірте виконання за VIN.','Reference only. Check the variant by VIN.')+'</p></div>'
  part.querySelector('.ev-info').append(dl)
 }
 if(x.flags?.includes('check_text')){
  const note=document.createElement('p');note.className='warn';note.textContent=tr('Текст одного из узлов требует проверки.','Текст одного з вузлів потребує перевірки.','An assembly description requires review.')
  part.querySelector('.ev-info').prepend(note)
 }
 resizeStage?.disconnect()
 if(src){
 const stage=part.querySelector('.ev-stage')
 markStage(stage,a[1],a[3])
 for(const link of stage.querySelectorAll('a')){link.href='#';link.removeAttribute('target');link.onclick=e=>{e.preventDefault();zoomSheet(a,bg)}}
}
const related=document.createElement('button');related.className='related';related.textContent=tr('Справочник модели','Довідник моделі','Model reference')+' →'
related.onclick=()=>{part.close();library(short[models.indexOf(a[0])].replace(/ 20\d\d.*$/,''))}
part.querySelector('.ev-info').append(related)
 if(!src&&!x.photos?.length)icon(part.querySelector('.ev-stage'),r)
 if($('version'))$('version').onchange=e=>{position=+e.target.value;product();url()}
 const exact={key:x.id,version:a[0],node:String(a[1]||''),pos:String(a[3]??''),names:v.slice(0,3).map(String)}
 const existing=chosen.findIndex(z=>z.key===x.id)
 if(existing>=0&&itemLine(chosen[existing])!==itemLine(exact))$('addItem').textContent=tr('Обновить в списке','Оновити в списку','Update in list')
 $('addItem').onclick=()=>{
  if(existing<0)chosen.push(exact);else chosen[existing]=exact
  badge();show();part.close();basket()
 }
 document.title=v[lang]+' · '+r[1]+' | EVLine'
}
const listKey='ev32:quote-items:v1'
let draftPhone='',draftVIN='',draftNote='',channel=0,busy=false,storageError=false
function itemLine({key,version,request,node,pos,names:labels}){
 if(request)return request
 const r=items[ids.get(key)]
 return pretty(version)+' — '+(labels?.[lang]||title(r,models.indexOf(version)))+' · OE '+r[1]+(node?' · '+node:'')+(pos?' № '+pos:'')
}
function restoreList(){
 try{
  const old=JSON.parse(sessionStorage.getItem(listKey)||'[]')
  if(!Array.isArray(old))return
  const seen=new Set()
  for(const row of old){
   if(typeof row?.key!=='string'||seen.has(row.key))continue
   const {key,version,request,last}=row
   const r=items[ids.get(key)]
   if(typeof request==='string'&&request.trim())chosen.push({key,request})
   else if(r&&r[6].some(i=>models[i]===version))chosen.push({key,version,node:typeof row.node==='string'?row.node:'',pos:typeof row.pos==='string'?row.pos:'',names:Array.isArray(row.names)&&row.names.length===3&&row.names.every(n=>typeof n==='string')?row.names:undefined})
   else if(typeof last==='string'&&last.trim())chosen.push({key:'review:'+key,request:last})
   seen.add(key)
  }
 }catch{storageError=true}
}
function saveList(){
 try{
  if(chosen.length)sessionStorage.setItem(listKey,JSON.stringify(chosen.map(row=>({...row,last:itemLine(row)}))))
  else sessionStorage.removeItem(listKey)
  storageError=false
 }catch{storageError=true}
}
$('connect').form.addEventListener('submit',()=>{try{sessionStorage.removeItem(listKey)}catch{}})
restoreList()
function basket(){
 const content=chosen.map(itemLine)
 const label=tr('Список для расчёта','Список для розрахунку','Quote list')
 bag.setAttribute('aria-label',label)
 const btn=tr('Получить расчёт','Отримати розрахунок','Get a quote')
 const tel=tr('Ваш телефон','Ваш телефон','Phone number')
 const note=tr('Комментарий','Коментар','Comments')
 const contact=tr('Как связаться','Як зв’язатися','Contact method')
 const controls='<div class="ev-top"><span>'+label+' · '+chosen.length+'</span><div class="langs">'+switcher()+'</div>'+closeX()+'</div>'
 const lines=content.map((s,i)=>'<div class="chosen"><span>'+esc(s)+'</span><button data-remove="'+i+'" aria-label="'+tr('Удалить','Видалити','Remove')+' '+esc(s)+'">×</button></div>').join('')
 const empty=tr('Нажмите «+» у нужной детали.','Натисніть «+» біля потрібної деталі.','Select + next to a part.')
 const via=[tr('Звонок','Дзвінок','Call me'),'Telegram','Viber','WhatsApp']
 const warning=storageError?'<p role="alert">'+tr('Список не сохранён. Не обновляйте страницу.','Список не збережено. Не оновлюйте сторінку.','List not saved. Keep this page open.')+'</p>':''
 const fields='<div class="reply"><input id="quotePhone" type="tel" autocomplete="tel" maxlength="24" placeholder="'+tel+'" aria-label="'+tel+'" required><select id="quoteVia" aria-label="'+contact+'">'+via.map(x=>'<option>'+x+'</option>').join('')+'</select></div>'+
 '<details id="quoteMore"><summary>VIN · '+note+'</summary><input id="quoteVin" aria-label="VIN" placeholder="VIN" maxlength="17" autocapitalize="characters"><textarea rows="2" id="quoteNote" maxlength="1500" aria-label="'+note+'" placeholder="'+note+'"></textarea></details>'+
 '<small>'+tr('Отправляя заявку, вы принимаете ','Надсилаючи заявку, ви приймаєте ','By submitting you agree to our ')+'<a href="'+(lang===0?'/ru/privacy/':'/privacy/')+'" target="_blank" rel="noopener">'+tr('условия обработки данных','умови обробки даних','privacy policy (UA)')+'</a></small><p id="quoteAlert" role="alert"></p>'
 bag.innerHTML=controls+'<div class="bag">'+warning+(content.length?lines+'<form id="quoteForm" novalidate>'+fields+'</form><div id="quotePreview" hidden tabindex="-1"></div>':'<p>'+empty+'</p>')+'</div><div class="ev-bottom">'+(content.length?'<button class="ev-cta" form="quoteForm" type="submit">'+btn+'</button><button id="copy">'+tr('Скопировать список','Скопіювати список','Copy list')+'</button>':'')+'<button data-close>'+tr('В каталог','До каталогу','Back to catalogue')+'</button></div>'
 if(!bag.open)bag.showModal()
 if(!content.length)return
 const form=$('quoteForm'),phone=$('quotePhone'),vin=$('quoteVin'),comment=$('quoteNote'),reply=$('quoteVia'),err=$('quoteAlert'),preview=$('quotePreview')
 phone.value=draftPhone;vin.value=draftVIN;comment.value=draftNote;reply.selectedIndex=channel
 $('quoteMore').open=!!(draftVIN||draftNote)
 form.oninput=()=>{draftPhone=phone.value;draftVIN=vin.value;draftNote=comment.value;channel=reply.selectedIndex;err.textContent=''}
 const text=content.join('\n')
 $('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(text);$('copy').textContent=tr('Скопировано','Скопійовано','Copied')}
  catch{let box=$('draft');if(!box){box=document.createElement('textarea');box.id='draft';box.readOnly=true;box.value=text;form.before(box)}box.focus();box.select()}
 }
 form.onsubmit=async e=>{
  e.preventDefault()
  if(busy)return
  const warn=(msg,input)=>{err.textContent=msg;input.focus();err.scrollIntoView({block:'nearest'})}
  let number=phone.value.replace(/[\s()\-]/g,'')
  if(/^[1-9]\d{8}$/.test(number))number='+380'+number
  if(!/^(?:\+?380\d{9}|0\d{9}|\+(?!380)[1-9]\d{8,14})$/.test(number))return warn(tr('Проверьте номер телефона','Перевірте номер телефону','Check the phone number'),phone)
  const id=vin.value.trim().toUpperCase()
  if(id&&!/^[A-HJ-NPR-Z0-9]{17}$/.test(id)){$('quoteMore').open=true;return warn(tr('Проверьте VIN','Перевірте VIN','Check VIN'),vin)}
  const message=[label,text,comment.value.trim(),contact+' · '+reply.value].filter(Boolean).join('\n')
  busy=true;err.textContent=''
  const controls=[...bag.querySelectorAll('button,input,textarea,select')]
  controls.forEach(x=>x.disabled=true)
  try{
   const result=await window.evSubmit({kind:'parts',car:[...new Set(chosen.map(x=>x.version).filter(Boolean))].join(', '),vin:id,phone:number,message,files:[]})
   if(!result?.ok||!result.lead_id)throw Error()
   const demo=result.preview
   preview.textContent=[demo?tr('Предпросмотр заявки · без отправки','Попередній перегляд · без надсилання','Preview · not sent'):tr('Заявку получили','Заявку отримали','Request received'),number+' · '+reply.value,id?'VIN …'+id.slice(-4):'',comment.value.trim()].filter(Boolean).join('\n')
   form.hidden=true;preview.hidden=false
   const submit=bag.querySelector('.ev-cta')
   submit.type='button';submit.textContent=demo?tr('Изменить заявку','Змінити заявку','Edit request'):tr('Готово','Готово','Done')
   submit.onclick=()=>{if(demo)basket();else bag.close()}
   if(!demo){chosen=[];draftPhone=draftVIN=draftNote='';badge();show();bag.querySelectorAll('[data-remove]').forEach(x=>x.hidden=true)}
   preview.focus();preview.scrollIntoView({block:'nearest'})
  }catch{phone.disabled=false;warn(tr('Не получили подтверждение. Повторите попытку.','Немає підтвердження. Спробуйте ще раз.','No confirmation. Please try again.'),phone)}
  finally{busy=false;controls.forEach(x=>x.disabled=false)}
 }
}
bag.addEventListener('cancel',e=>{if(busy)e.preventDefault()})
document.onclick=e=>{
 let el=e.target.closest('button,a,article');if(!el)return
 let a=el.dataset
 if(a.pic!=null){$('realMain').src=active.photos[+a.pic];$('realMain').nextElementSibling.href=active.photos[+a.pic];return}
 if(a.lang!=null)return selectLanguage(+a.lang)
 if(a.close!=null)return el.closest('dialog').close()
 if(a.remove!=null){chosen.splice(+a.remove,1);badge();show();basket();return}
 if(a.brand!=null){brand=a.brand;selected='';limit=18;filters();filter();return}
 if(a.car){e.preventDefault();reset();query.value=a.car;filter();$('models').scrollIntoView({block:'start'});return}
 if(a.query){reset();query.value=a.query;filter();return}
 if(el.id==='newReq'){let request=[selected||brand,query.value,category?cats[category][lang]:''].filter(Boolean).join(' · ');if(request&&!chosen.some(x=>x.request===request))chosen.push({key:'custom'+Date.now(),request});badge();basket();return}
 if(el.id==='clear'||el.id==='reset')return reset()
 let card=el.closest('article');if(card){let i=+card.dataset.id;if(el.classList.contains('add'))toggle(i);else openItem(i)}
}
query.oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>{limit=18;filter()},130)}
model.onchange=()=>{selected=model.value;limit=18;filter()}
cat.onchange=()=>{category=cat.value;limit=18;filter()}
$('photos').onclick=()=>{let next=!photos;reset();photos=next;brand=photos?'BYD':'';filters();filter();url()}
$('only').onclick=()=>{only=!only;limit=18;filter()}
$('part-more').onclick=()=>{limit+=18;show()}
$('listBtn').onclick=basket
part.onclose=()=>{resizeStage?.disconnect();part.querySelector('.stampArea')?.remove();active=null;url();document.title=tr('Каталог запчастей','Каталог запчастин','Parts catalogue')+' | EVLine';if(!bag.open)document.querySelector('article[data-id="'+lastFocus+'"] .open')?.focus({preventScroll:true})}
for(let d of [part,bag])d.onclick=e=>{if(!busy&&e.target===d)d.close()}
layout()
if(params.has('q')){query.value=params.get('q');filter()}
if(params.has('library'))library(params.get('library'))
if(!location.hash&&document.documentElement.dataset.start)params.set('id',document.documentElement.dataset.start)
if(ids.has(params.get('id')))openItem(ids.get(params.get('id')),params.has('v')?+params.get('v'):undefined)

function hubLayout(){
 $('home').href=['/ru/','/','/en/'][lang]
 $('partsTab').textContent=tr('Запчасти','Запчастини','Parts')
 $('carsTab').textContent=tr('Справочник','Довідник','Reference')
 $('connect').textContent=tr('Выйти','Вийти','Sign out')
 $('status').textContent=''; $('status').title=tr('Каталог обновлён','Каталог оновлено','Catalogue updated')+' · '+archive.snapshot.slice(0,16).replace('T',' ')+' · '+tr('Киев','Київ','Kyiv')+' · '+fmt(items.length)
 $('carsTab').onclick=()=>library('')
 $('partsTab').onclick=()=>partsView()
 $('libTitle').textContent=tr('Модели и комплектации','Моделі та комплектації','Models and trims')
 $('lookup').placeholder=tr('Марка, модель, год или номер','Марка, модель, рік або номер','Make, model, year or part number')
 $('more').textContent=$('part-more').textContent
 $('license').innerHTML='Wikidata · CC0 &nbsp; / &nbsp; Open EV Data 1.24 · <a href="CDLA.txt">CDLA-Permissive-2.0</a>'
 if(!$('library').hidden)renderLibrary()
}
function partsView(q){
 $('library').hidden=true;$('partsPane').hidden=false
 $('partsTab').setAttribute('aria-pressed',true);$('carsTab').setAttribute('aria-pressed',false)
 if(q!=null){reset();query.value=q;filter()}
 window.scrollTo(0,0)
}
function library(q){
 $('library').hidden=false;$('partsPane').hidden=true
 $('partsTab').setAttribute('aria-pressed',false);$('carsTab').setAttribute('aria-pressed',true)
 $('lookup').value=q;$('library').dataset.source='all'
 $('lookup').oninput=()=>renderLibrary()
 renderLibrary();window.scrollTo(0,0)
}
function renderLibrary(cut=18){
 const tabs=[['all',tr('Все','Усі','All')],['ev','Open EV Data',ev],['cc','Wikidata',cc]]
 if(archive)tabs.push(['qx','QXBSK',qx],['offer',tr('Номера поставщиков','Номери постачальників','Supplier references'),offers])
 if(archive&&refs.length)tabs.push(['toc',tr('Разделы QXBSK','Розділи QXBSK','QXBSK sections'),refs[0]],['miit','MIIT',refs[1]],['units',tr('Коды агрегатов','Коди агрегатів','Component codes'),refs[2]],['series',tr('Серии QXBSK','Серії QXBSK','QXBSK series'),refs[3]],['models',tr('Названия моделей','Назви моделей','Model names'),refs[4]])
 const src=$('library').dataset.source,terms=$('lookup').value.split(/\s+/).map(words).filter(Boolean)
 $('sources').replaceChildren();$('matches').replaceChildren()
 const results=[]
 for(const [k,title,data] of tabs){
  let found=data?.filter(a=>terms.every(t=>words(a.slice(0,k==='qx'?5:9).join(' ')).includes(t)))
  let b=document.createElement('button');b.textContent=title+(found?' · '+fmt(found.length):'');b.setAttribute('aria-pressed',k===src)
  b.onclick=()=>{$('library').dataset.source=k;renderLibrary()};$('sources').append(b)
  if(found&&(src==='all'||src===k))for(const a of found)results.push([k,title,a])
 }
 $('summary').textContent=fmt(results.length)+' · '+tr('Справочные данные. Применимость проверяется по VIN.','Довідкові дані. Сумісність перевіряється за VIN.','Reference only. Check fitment by VIN.')
 for(const [k,label,a] of results.slice(0,cut)){
  const el=document.createElement('div')
  let model=a[0]+' '+a[1],desc='',heading=model,link=''
  const unit=(n,u)=>n?n+' '+u:''
  if(k==='ev'){
   heading=a.slice(0,5).filter(Boolean).join(' ')
   desc=[a[5],unit(a[6],'kW'),unit(a[7],'kWh'),unit(a[8],'km WLTP')].filter(Boolean).join(' · ')
  }else if(k==='cc'){
   model=a[2];heading=model+' '+a[3];desc=a.slice(4,7).join(' × ')+' mm · '+tr('База','База','Wheelbase')+' '+a[7]+' mm'
   link=a[8]
  }else if(k==='qx'){
   heading+=' '+a[2];desc=a[3];link=a[5]
  }else if(k==='toc'){heading+=' · '+a[3]+' · '+a[4];desc=a[6];link=a[7]
  }else if(k==='series'){desc=a[2];link=a[3]
  }else if(k==='models'){model=a[1];heading=model;desc=[a[2],a[3],a[4]].filter(Boolean).join(' · ')
  }else if(k==='miit'){model=a[1]||a[2]||a[0];heading=a[0]+' · '+model;desc=[a[2],a[3],a[4],unit(a[5],'kWh'),a[6]].filter(Boolean).join(' · ')
  }else if(k==='units'){heading=a[2];desc=a[0]+' · '+a[1]+' · '+a[3];model=a[2]
  }else{heading=a[0]+' · '+a[1];desc=[a[2],a[3],a[4]].filter(Boolean).join(' · ');model=a[1]}
  el.innerHTML='<small>'+esc(label)+'</small><h3>'+esc(heading)+'</h3><p>'+esc(desc)+'</p>'
  const btn=document.createElement('button');btn.textContent=tr('Искать запчасти','Шукати запчастини','Find parts')+' →';btn.onclick=()=>partsView(model);el.append(btn)
  if(/^https:\/\/www\.(qxbsk\.com|wikidata\.org)\//.test(link)){
   const l=document.createElement('a');l.href=link;l.target='_blank';l.rel='noopener noreferrer';l.textContent=tr('Источник','Джерело','Source')+' ↗';el.append(l)
  }
  $('matches').append(el)
 }
 $('more').hidden=results.length<=cut;$('more').onclick=()=>renderLibrary(cut+18)
}
function zoomSheet(a,bg){
 const box=document.createElement('dialog');box.className='sheetZoom'
 const [, ,w,h]=SCHEMES.data[a[1]]
 const view=document.createElement('div');view.style.aspectRatio=w+'/'+h
 const btn=document.createElement('button');btn.textContent='×   '+a[1]+'   № '+a[3];btn.onclick=()=>box.close()
 for(const src of [bg,a[11]].filter(Boolean)){const img=document.createElement('img');img.src=archive.url(src);view.append(img)}
 markPoints(view,a[1],a[3],'zoom');view.onclick=()=>view.classList.toggle('big')
 box.append(btn,view);document.body.append(box);box.onclose=()=>box.remove();box.showModal()
}

}