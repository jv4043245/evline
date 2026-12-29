// Drafts live only in this document. No storage, submission or form values in URLs.
const {words,models,parseNeed,estimateMatch,analyzeQuote}=await import("./lookup.mjs"+new URL(import.meta.url).search);
const one=(s,root=document)=>root.querySelector(s);
const all=(s,root=document)=>Array.from(root.querySelectorAll(s));
const lang=()=>document.documentElement.lang;
const t=(uk,ru,en)=>({uk,ru,en})[lang()];
const drafts=new Map();
let active="parts";
const [{createGarage,classify,family},{techCatalog}]=await Promise.all(["tech-state","tech-offers"].map(name=>import("./"+name+".mjs"+new URL(import.meta.url).search)));
const validPhone=value=>/^(0\d{9}|380\d{9}|\+380\d{9}|\+(?!380)[1-9]\d{7,14})$/.test(value.replace(/[ ().-]/g,""));
function makeIn(text){
 const normalized=" "+words(text)+" ";
 return [...Object.keys(models),"BMW","Audi","Tesla","Volkswagen","Mercedes","Volvo","Toyota","Honda","Ford","Hyundai","Kia","Porsche","Mazda","Nissan","Geely","Chery"].find(name=>normalized.includes(" "+words(name)+" "));
}
function fresh(tel="",value=""){
 return {value,tel,files:[],rejected:[],brand:""};
}
const fileText={
 uk:{title:"Не додано",size:"більше 10 МБ",count:"уже є 5 файлів",go:"Продовжити без цих файлів",remove:"Видалити"},
 ru:{title:"Не добавлено",size:"больше 10 МБ",count:"уже есть 5 файлов",go:"Продолжить без этих файлов",remove:"Удалить"},
 en:{title:"Not added",size:"over 10 MB",count:"5 files already added",go:"Continue without these files",remove:"Remove"}
};
function revokePhotos(root){
 for(const img of all(".files img",root))URL.revokeObjectURL(img.src);
}
function attachments(form,draft){
 const input=one("[type=file]",form),pick=one("[data-file]",form),list=one(".files",form),error=one(".fileError",form);
 const labels=fileText[lang()];
 const key=f=>[f.name,f.size,f.lastModified].join("|");
 function button(text,run){
   const b=document.createElement("button");
   b.type="button";b.textContent=text;b.onclick=run;
   return b;
 }
 function paint(){
   revokePhotos(list);
   list.replaceChildren(...draft.files.map(f=>{
     const b=button("×  "+f.name,()=>{
       draft.files=draft.files.filter(x=>x!==f);paint();pick.focus();
     });
     b.setAttribute("aria-label",labels.remove+" "+f.name);
     if(/^image\/(jpeg|png|webp|gif|avif|heic)$/i.test(f.type)){
       const img=document.createElement("img");img.alt="";
       img.onerror=()=>{URL.revokeObjectURL(img.src);img.remove()};
       img.src=URL.createObjectURL(f);b.prepend(img);
     }
     return b;
   }));
   if(draft.files.length&&form.dataset.mode==="parts"){
     const note=document.createElement("p");
     note.textContent=t("Додано файлів: ","Добавлено файлов: ","Files added: ")+draft.files.length+". "+
       t("Можна додати модель авто або фото VIN.","Можно добавить модель авто или фото VIN.","You can add the car model or a photo of its VIN.");
     list.append(note);
   }
   error.replaceChildren();
   if(!draft.rejected.length)return;
   const title=document.createElement("strong");title.textContent=labels.title;
   const rows=draft.rejected.map(({name,why})=>{
     const row=document.createElement("div");
     row.textContent=name+" — "+labels[why];return row;
   });
   error.append(title,...rows,button(labels.go,()=>{
     draft.rejected=[];paint();one("[type=tel]",form).focus();
   }));
 }
 pick.onclick=()=>input.click();
 input.onchange=()=>{
   const chosen=Array.from(input.files);input.value="";
   for(const file of chosen){
     const id=key(file);
     if(draft.files.some(f=>key(f)===id))continue;
     draft.rejected=draft.rejected.filter(r=>r.id!==id);
     const why=file.size>10*1024*1024?"size":draft.files.length>=5?"count":"";
     if(why)draft.rejected.push({id,name:file.name,why});
     else draft.files.push(file);
   }
   paint();
 };
 paint();
 return {paint,blocked(){
   if(!draft.rejected.length)return false;
   one("button",error).focus();return true;
 }};
}
document.addEventListener("click",e=>{const menu=one(".langs");if(!menu.contains(e.target))menu.open=false});
document.addEventListener("keydown",e=>{const menu=one(".langs");if(e.key==="Escape"&&menu.open){menu.open=false;one("summary",menu).focus()}});
// One in-memory set of drafts for home, the service hub and model pages.
const garage=createGarage(fresh);
function setupTech(form,keepCar){
 const {tasks,groups}=techCatalog(lang());
 const box=form.closest(".techBox"),page=box.dataset.page,home=page==="home";
 const car=one("#car",form),question=one("#issue",form),phone=one("[type=tel]",form);
 const tip=one(".techTip",form),err=one(".error",form),done=one(".done",box);
 const submit=one(".next",form),initial=submit.firstChild.textContent;
 const offers=groups.flatMap(g=>g.services),catalog=one(".techColumns aside");
 const heading=one(".techHub h1"),title=heading?.textContent,originalTitle=document.title;
 const forModel=v=>groups.find(g=>g.key===classify(v)||(g.key==="zeekr"&&family(v)==="zeekr"&&!/\d/.test(v)));
 const questionLabel=t("Запит без моделі","Запрос без модели","Request without a model");
 const unknown=t("Майстер перевірить можливість і ціну до запису.","Мастер проверит возможность и цену до записи.","A technician will confirm availability and price before booking.");
 const goBack=t("Повернутися","Вернуться","Resume");
 const current=()=>garage.current;
 const notice=(node,text)=>{const span=document.createElement("span");span.textContent=text;node.append(span)};
 const compact=s=>words(s).replaceAll(" ","");
 const options=groups.flatMap(g=>g.opts);
 const featured=groups.flatMap(g=>g.key==="byd"?g.opts.slice(0,1):g.opts).slice(0,6);
 let attach,owner;
 const ask=one("[data-ask]",form),issueLabel=one("label[for=issue]",form);
 function showQuestion(open){
   if(!ask)return;
   ask.hidden=open;
   ask.setAttribute("aria-expanded",String(open));
   issueLabel.hidden=question.hidden=!open;
 }
 if(ask)ask.onclick=()=>{showQuestion(true);question.focus()};
 const edit=()=>{form.hidden=false;done.hidden=true};
 function choose(model,focus=false){
   edit();garage.select(model);render();
   if(focus)car.focus();
 }
 function chips(root,items,back=false){
   root.replaceChildren();
   for(const model of items){
     const b=document.createElement("button");b.type="button";
     b.textContent=(back?goBack+" · ":"")+(model||questionLabel);
     b.onclick=()=>choose(model);root.append(b);
   }
 }
 function render(){
   const d=current(),v=d.model.trim(),key=classify(v),g=groups.find(x=>x.key===key);
   if(owner!==d){
     if(car.value!==d.model)car.value=d.model;
     question.value=d.value;phone.value=d.tel;showQuestion(!!d.value);
     // Input edits can keep the same files but change the active draft object.
     attach=attachments(form,d);
     owner=d;err.textContent="";phone.removeAttribute("aria-invalid");
   }
   const genericZeekr=family(v)==="zeekr"&& !/\d/.test(v);
   one("[data-clear]",form).hidden=!v;
   const choices=!v?(home?[]:featured):genericZeekr?groups.find(x=>x.key==="zeekr").opts:
     options.filter(n=>compact(n).includes(compact(v))&&compact(n)!==compact(v));
   chips(one(".suggestCars",form),choices.slice(0,6));
   chips(one(".savedCars",form),garage.saved().map(x=>x.model),true);
   for(const btn of all("[data-task]",form))btn.setAttribute("aria-pressed",String(d.tasks.has(btn.dataset.task)));
   const prices=new Map(offers.map(([id,,,price])=>[id,price]));
   const selected=(forModel(v)?.services||[]).filter(([id])=>d.services.has(id));
   const lines=new Set();
   tip.replaceChildren();
   const has=id=>d.tasks.has(id),picked=id=>d.services.has(id);
   const vin=t("Перевірка доступних оновлень за VIN безкоштовна. VIN можна повідомити майстру пізніше.","Проверка доступных обновлений по VIN бесплатна. VIN можно сообщить мастеру позже.","Checking available updates by VIN is free. You can provide your VIN later.");
   if(!v){
     if(d.tasks.size)lines.add(t("Додайте авто, щоб побачити послуги й ціни.","Добавьте авто, чтобы увидеть услуги и цены.","Enter a car to see services and prices."));
   }else if(!g){
     if(genericZeekr)lines.add(t("Виберіть 9X або 8X чи впишіть іншу модель.","Выберите 9X или 8X либо впишите другую модель.","Choose 9X or 8X or enter a different model."));
     else if(family(v)==="zeekr")lines.add(t("Послуги для 9X і 8X. Для вашої моделі уточнимо окремо.","Услуги указаны для 9X и 8X. Для вашей модели уточним отдельно.","The listed services are for 9X and 8X. We’ll check your model separately."));
     else if(key==="sub")lines.add(t("Для цієї марки перевіримо послуги й ціну окремо від BYD.","Для этой марки проверим услуги и цену отдельно от BYD.","We’ll check services and pricing for this make separately from BYD."));
     else lines.add(unknown);
   }else if(key==="byd"){
     if(picked("vin"))lines.add(vin);
     if(has("update")&&!picked("vin")&&!picked("install"))lines.add(t("Перевірка за VIN безкоштовна. Оновлення всіх блоків ","Проверка по VIN бесплатна. Обновление всех блоков ","Free VIN check. Full module update ")+prices.get("install")+".");
     if(has("warning")&&!picked("diag"))lines.add(g.rate+". "+t("Додайте фото помилки.","Приложите фото ошибки.","Attach a photo of the warning."));
     if(has("media")&&!picked("code"))lines.add(t("Програмування ","Программирование ","Programming ")+prices.get("code")+". "+t("Мови й карти залежать від версії ПЗ.","Языки и карты зависят от версии ПО.","Languages and maps depend on the software version."));
     if(!d.tasks.size&&!selected.length)lines.add(t("Перевірка оновлень за VIN безкоштовна.","Проверка обновлений по VIN бесплатна.","Free VIN check for available updates.")+" "+g.rate+".");
   }else if(key==="lynk"&&(!d.tasks.size||has("media"))&&!picked("lynk")){
     lines.add(g.services[0][1]+" · "+g.rate+". "+t("Додайте фото версії ПЗ.","Приложите фото версии ПО.","Attach a photo of the software version."));
   }else if(key==="zeekr"){
     lines.add(g.rate+". "+t("Додайте фото екрана «Про систему».","Приложите фото экрана «О системе».","Attach a photo of the About screen."));
   }
   if(g&&(has("module")||key!=="byd"&&(has("update")||has("warning"))))lines.add(unknown);
   for(const [,label,,price] of selected)notice(tip,label+(price?" · "+price:""));
   for(const line of lines)notice(tip,line);
   if(g&&home&&v){
     const a=document.createElement("a");a.href=new URL(g.key+"/#services",one("[data-hub]",box).href);a.textContent=g.name+" · "+t("Усі послуги →","Все услуги →","All services →");tip.append(a);
   }
   submit.firstChild.textContent=key==="byd"&&picked("vin")&&selected.length===1&&!has("warning")&&!has("module")&&!has("media")?
     t("Перевірити оновлення за VIN ","Проверить обновления по VIN ","Check updates by VIN "):initial;
   if(catalog){
     const shown=forModel(v)?.key;
     one(".brandMenu",catalog).hidden=!!v;
     if(page){
       const match=page===shown;
       heading.textContent=match?title:heading.dataset.default;
       one(".crumb").hidden=!match;
       document.title=match?originalTitle:heading.dataset.default+" · EVLine";
     }
     one("[data-all]",catalog).hidden=!v;
     const intro=one("[data-intro]",catalog);
     if(intro)intro.hidden=page!==shown;
     for(const panel of all("[data-family]",catalog)){
       panel.hidden=panel.dataset.family!==shown;
       one(".detailsLink",panel).hidden=page===shown;
       for(const b of all("[data-service]",panel))b.setAttribute("aria-pressed",String(picked(b.dataset.service)));
     }
     for(const media of all("[data-proof]",catalog)){
       media.hidden=media.dataset.proof!==(g?key:(!v?"lynk":genericZeekr?"zeekr":""));
       if(media.hidden)one("video",media)?.pause();
     }
     const note=one(".modelNote",catalog),section=one(".techHead h2",catalog);
     section.textContent=v&&!shown?t("Перевірка авто","Проверка авто","Vehicle check"):section.dataset.title;
     const jump=one(".where a");
     jump.textContent=section.textContent+" ↓";
     note.textContent=v&&!shown?v+" · "+unknown:"";
     if(genericZeekr)note.textContent=t("Оберіть послуги для 9X або 8X та вкажіть модель у запиті.","Выберите услуги для 9X или 8X и укажите модель в запросе.","Choose services for 9X or 8X and specify the model in your request.");
   }
   for(const link of all('[data-contact-intent="byd"],.reach a'))link.dataset.programmingMake=family(v)||"unspecified";
 }
 if(!home&&page&&!keepCar){
   // Only infer a vehicle on explicit navigation. Never switch a draft on blur.
   const draft=current(),raw=draft.value.trim().split(/[,;:—\n]/)[0].trim();
   if(!draft.model&&raw&&raw.length<=car.maxLength&&family(raw)!=="other"&&!garage.saved().length)garage.select(raw);
   if(!current().model||family(current().model)!=="other")garage.open(page);
 }
 if(!home&&!page&&new URLSearchParams(location.search).get("task")==="module")current().tasks.add("module");
 car.onfocus=()=>garage.begin();
 car.oninput=()=>{garage.type(car.value);render()};
 car.onblur=()=>{garage.end()};
 one("[data-clear]",form).onclick=()=>choose("",true);
 question.oninput=()=>{current().value=question.value};
 phone.oninput=()=>{current().tel=phone.value;err.textContent="";phone.removeAttribute("aria-invalid")};
 const toggle=(set,id)=>set.has(id)?set.delete(id):set.add(id);
 for(const btn of all("[data-task]",form))btn.onclick=()=>{toggle(current().tasks,btn.dataset.task);render()};
 if(catalog){
   for(const b of all("[data-service]",catalog))b.onclick=()=>{
     edit();toggle(current().services,b.dataset.service);render();
     if(matchMedia("(max-width:760px)").matches)tip.scrollIntoView({block:"nearest"});
   };
   for(const b of all("[data-all],[data-other]",catalog))b.onclick=()=>{
     if(b.hasAttribute("data-all")||family(current().model)!=="other")choose("");
     edit();car.focus();car.scrollIntoView({block:"center"});
   };
 }
 form.onsubmit=e=>{
   e.preventDefault();
   if(attach.blocked())return;
   if(!validPhone(phone.value)){err.textContent=err.dataset.phone;phone.setAttribute("aria-invalid","true");phone.focus();return}
   const d=current();
   const parts=[d.tel,d.model,...Array.from(d.tasks,id=>tasks[id]),...(forModel(d.model)?.services||[]).filter(([id])=>d.services.has(id)).map(x=>x[1]),d.value,d.files.length?t("Файли","Файлы","Files")+" · "+d.files.length:""];
   one("[data-summary]",done).textContent=parts.filter(Boolean).join("\n");
   err.textContent="";form.hidden=true;done.hidden=false;done.focus();
 };
 one("[data-edit]",box).onclick=()=>{edit();showQuestion(true);question.focus()};
 render();
}


function mount(keepCar=false){
const priceList=one(".price-list");
priceList?.classList.toggle("arrived",location.hash==="#prices");

one("[data-contact]").onclick=()=>one("#contact").showModal();
for(const d of all("dialog")){
 one(".close",d).onclick=()=>d.close();
 d.addEventListener("click",e=>{if(e.target===d){
   const r=d.getBoundingClientRect();
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();
 }});
}
const viewer=one("#viewer");
let photos=[],pos=0;
function show(step){
 pos=(pos+step+photos.length)%photos.length;
 const current=photos[pos],img=one("img",viewer);
 img.src=current.src;img.alt=current.alt;
 one("span",viewer).textContent=current.alt+(photos.length>1?" · "+(pos+1)+" / "+photos.length:"");
 for(const b of all("[data-prev],[data-next]",viewer)) b.hidden=photos.length===1;
}
for(const b of all("[data-photo]")) b.onclick=()=>{
 photos=all("[data-photo] img",b.parentElement);pos=photos.indexOf(one("img",b));show(0);viewer.showModal();
};
one("[data-prev]").onclick=()=>show(-1);one("[data-next]").onclick=()=>show(1);
viewer.onkeydown=e=>{if(e.key==="ArrowRight")show(1);if(e.key==="ArrowLeft")show(-1)};
let start;
viewer.ontouchstart=e=>{start=e.touches.length===1?e.touches[0].clientX:null};
viewer.ontouchend=e=>{if(start==null||e.touches.length||window.visualViewport?.scale>1.05)return;let diff=e.changedTouches[0].clientX-start;if(Math.abs(diff)>55)show(diff<0?1:-1)};
function switchMode(mode){
 active=mode;
 const phone=one('form[data-mode="'+mode+'"] [type=tel]');
 const other=one('form:not([data-mode="'+mode+'"]) [type=tel]');
 if(phone&&!phone.value&&other?.value){
   phone.value=other.value;phone.dispatchEvent(new Event("input"));
 }
 for(const btn of all(".switch button"))btn.setAttribute("aria-pressed",String(btn.dataset.mode===mode));
 for(const box of all(".fast .request"))box.hidden=box.id!=="request-"+mode;
 if(one(".fast"))for(const section of all(".makes,.fast ~ #prices"))section.hidden=mode==="tech";
}
for(const btn of all(".switch button"))btn.onclick=()=>{
 switchMode(btn.dataset.mode);
 if(btn.dataset.mode==="tech"&&matchMedia("(max-width:760px)").matches&&one(".fast").getBoundingClientRect().bottom>innerHeight)one(".fast").scrollIntoView({block:"start"});
};
switchMode(one(".fast")?active:one("form").dataset.mode);
const refNote=t("Звіримо сумісність за VIN.","Проверим совместимость по VIN.","We will check fitment by VIN.");
for(const form of all("form")){
 if(form.dataset.mode==="tech"){setupTech(form,keepCar);continue}
 const box=form.closest(".request"),done=one(".done",box),err=one(".error",form);
 const tel=one("[type=tel]",form),area=one("textarea",form),match=one(".match",form);
 const mode=form.dataset.mode;
 const quotes=mode==="parts"?all('.example[data-kind="estimate"]').map(card=>({...card.dataset,card,price:one("strong",card).textContent.trim()})):[];
 const rows=all(".inventory .product").map(card=>({...card.dataset,card}));
 const product=!!form.closest(".item");
 const key=product?location.pathname.split("/").at(-2):mode;
 const seed=area.defaultValue;
 const source=drafts.get(mode);
 const draft=drafts.get(key)||fresh(source?.tel,product?seed:"");
 drafts.set(key,draft);
 function selectMake(make){
   let text=draft.value;
   if(draft.brand && (text===draft.brand||text.startsWith(draft.brand+" ")||text.startsWith(draft.brand+"\n")))
     text=text.slice(draft.brand.length).replace(/^\s*—?\s*/,"");
   const manual=makeIn(text);
   if(make&&manual&&makeIn(make)!==manual)return false;
   draft.brand="";
   if(make&&!manual&&!text.toLowerCase().includes(make.toLowerCase())){
     text=make+(Object.values(draft.picks||{}).includes(text.split("\n")[0])?"\n":" ")+text;
     draft.brand=make;
   }
   draft.value=text;
   return true;
 }
 const attach=attachments(form,draft);
 tel.value=draft.tel;
 area.value=draft.value;
 function update(){
   draft.value=area.value;
   if(quotes.length){
     area.style.height="";
     if(area.value)area.style.height=Math.min(Math.max(area.scrollHeight+2,84),180)+"px";
   }
   if(!match||!quotes.length)return;
   const text=area.value.trim(),make=makeIn(text),model=parseNeed(text).car;
   const report=analyzeQuote(area.value,rows,quotes);
   const summary=one(".price-summary"),copy=one("[data-copy]",form);
   copy.hidden=!text;
   one(".parts-contact span",form).textContent="";
   match.replaceChildren();
   const summaries=[],seen=new Set();
   const hasVIN=/\b[a-hj-npr-z0-9]{17}\b/i.test(text);
   let priced=false;
   for(const line of report){
     const {stock,estimate,conflict,sideNeeded,mismatch}=line;
     if(conflict){
       const warn=node(match,"div","","line warning");
       if(mismatch){
         const side={front:t("передня вісь","передняя ось","front axle"),right:t("праворуч","справа","right"),left:t("ліворуч","слева","left"),center:t("по центру","по центру","centre")}[mismatch.side];
         node(warn,"strong",mismatch.sku+" — "+side+". ");
         node(warn,"span",conflict==="axle"?t("Ви вказали задню вісь.","Вы указали заднюю ось.","You asked for the rear axle."):t("В описі інший бік. Звіримо за VIN.","В описании другая сторона. Сверим по VIN.","The side differs from your description. We’ll check the VIN."));
         const opts=node(warn,"div","","options");
         action(opts,t("Залишити опис без номера","Оставить описание без номера","Keep description only"),()=>{
           const before=area.value.slice(0,mismatch.start),after=area.value.slice(mismatch.end);
           replaceText((before.replace(/[,;\s]+$/,"")+(after?"\n"+after.replace(/^[,;\s]+/,""):"")).trim());
         });
       }else node(warn,"strong",t("Перевірте авто й артикул. Сумісність уточнимо за VIN.","Проверьте автомобиль и артикул. Уточним совместимость по VIN.","Check the car and part number. We’ll confirm fitment by VIN."));
       action(one(".options",warn)||node(warn,"div","","options"),t("Редагувати","Исправить","Edit"),()=>{area.focus();area.setSelectionRange(line.start,line.start+line.text.length)});
       continue;
     }
     for(const {item} of stock){
       if(seen.has(item.sku))continue;
       seen.add(item.sku);
       const card=item.card.cloneNode(true);
       card.hidden=false;card.target="_blank";card.rel="noopener noreferrer";
       node(one("div",card),"small",t("У наявності","В наличии","In stock")+" · "+refNote);
       if(item.family==="lamp"&&line.stock[0].kind==="name")
         node(one("div",card),"small",t("Лише для центру кришки багажника","Только для центра крышки багажника","For the centre of the tailgate only"));
       if(item.family==="arm"&&line.bothArms)
         node(one("div",card),"small",t("Ціну лівого уточнимо.","Цену левого уточним.","We’ll check the left arm price."));
       match.append(card);
       summaries.push(item.sku+" · "+one("strong",card).textContent.trim());
     }
     if(stock.length&&!sideNeeded)continue;
     if(!estimate&&!sideNeeded&&(text.length<3||hasVIN&&words(line.text).length===17||words(line.text)===words(make||"")))continue;
     const block=node(match,"div","","line");
     if(estimate){
       const value=estimate.car+" · "+estimate.name+" — "+estimate.price+" "+t("за шт.","за шт.","each");
       node(block,"strong",value,"estimate-note");
       summaries.push(value);
       priced=true;
     }else if(!stock.length){
       node(block,"strong",line.text+" — "+t("ціну уточнимо","цену уточним","price on request"));
     }
     if(sideNeeded){
       const opts=node(block,"div","","options");
       const masculine=/рычаг|важіл/i.test(line.text);
       const neuter=/зеркал|дзеркал|крыл|крил|скло|стекло/i.test(line.text);
       const labels=t(["Зліва","Справа",masculine||neuter?"Обидва":"Обидві"],["Слева","Справа",masculine||neuter?"Оба":"Обе"],["Left","Right","Both"]);
       opts.setAttribute("role","group");opts.setAttribute("aria-label",line.text);
       labels.forEach((label,j)=>action(opts,label,()=>{
         const annotation=j===2?label.toLowerCase():t(masculine?["лівий","правий"]:neuter?["ліве","праве"]:["ліва","права"],masculine?["левый","правый"]:neuter?["левое","правое"]:["левая","правая"],["left","right"])[j];
         const name=line.text+" ("+annotation+")";
         replaceText(area.value.slice(0,line.start)+name+area.value.slice(line.start+line.text.length),()=>{
           for(const [key,val] of Object.entries(draft.picks||{}))if(val===line.text)draft.picks[key]=name;
         });
       }));
     }
   }
   if(priced)node(match,"p",t("Під замовлення з доставкою з Китаю й митними платежами. Звіримо за VIN.","Под заказ с доставкой из Китая и растаможкой. Сверим по VIN.","To order, including shipping from China and customs. We’ll check the VIN."));
   if(summary)summary.textContent=summaries.join(" · ");
   if(text.length>=2&&!hasVIN&&!seen.size&&!priced){
     if(!report.length&&model)node(match,"p",t("Яка деталь потрібна? Можна додати фото.","Какая деталь нужна? Можно добавить фото.","Which part do you need? You can attach a photo."));
     else if(make&&!model&&!/\b(?:model\s+[a-z0-9]+|[a-z]{0,5}\d{1,3}[a-z]?)\b/i.test(text)&&!report.some(x=>parseNeed(x.car).car||x.conflict)){
       node(match,"p",t("Укажіть модель і рік або додайте фото VIN під лобовим склом.","Укажите модель и год или добавьте фото VIN под лобовым стеклом.","Add the model and year or a photo of the VIN under the windscreen."));
     }else if(!make&&!model&&!/\d{5}/.test(text)){
       const help=node(match,"details","","guidance");match.prepend(help);
       node(help,"summary",t("Додати марку","Добавить марку","Add make"));
       const opts=node(help,"div","","options");
       for(const brand of Object.keys(models))action(opts,brand,()=>{
         if(replaceText(brand+" \n"+area.value)){
           draft.brand=brand;area.focus();area.setSelectionRange(brand.length+1,brand.length+1);
         }
       });
       node(match,"p",t("Для підбору додайте марку, модель і рік або VIN.","Для подбора добавьте марку, модель и год или VIN.","For fitment, add the make, model and year or VIN."));
     }
   }
 }
 function node(parent,tag,text,style=""){
   const el=document.createElement(tag);el.textContent=text;el.className=style;parent.append(el);return el;
 }
 function action(parent,label,run){
   const el=node(parent,"button",label);el.type="button";el.onclick=run;return el;
 }
 function replaceText(text,apply){
   if(text.length>area.maxLength){
     err.textContent=t("Скоротіть опис або додайте файл.","Сократите описание или приложите файл.","Shorten the request or attach a file.");area.focus();return false;
   }
   apply?.();area.value=text;area.dispatchEvent(new Event("input"));return true;
 }
 const copy=one("[data-copy]",form);
 if(copy)copy.onclick=async()=>{
   const status=one(".parts-contact span",form);
   try{
     await navigator.clipboard.writeText(area.value.trim());
     status.textContent=t("Скопійовано. Вставте текст у чат.","Скопировано. Вставьте текст в чат.","Copied. Paste the text in the chat.");
   }catch{
     area.focus();area.select();
     status.textContent=t("Скопіюйте виділений текст.","Скопируйте выделенный текст.","Copy the selected text.");
   }
 };
 function addExample(btn){
   const {car,name}=btn.dataset;
   const current=area.value.trim();
   const known=current.split(/[,;\n]/).map(part=>parseNeed(part).car||makeIn(part)).filter(Boolean);
   const last=known.at(-1);
   function add(target){
     priceList?.classList.remove("arrived");
     const items=analyzeQuote(current,rows,quotes);
     const example=quotes.find(q=>q.card===btn);
     const same=items.some(line=>(line.car||makeIn(line.text)||last)===target&&
       (line.estimate===example||(" "+words(line.text)+" ").includes(" "+words(name)+" ")||estimateMatch(car+" "+parseNeed(line.text).rest,example)));
     const suffix=last===target?name:target+" — "+name;
     if(!same&&!replaceText([current,suffix].filter(Boolean).join("\n")+" "))return;
     draft.brand="";
     if(same){update();node(match,"p",t("Вже в запиті","Уже в запросе","Already in your request")+" · "+name)}
     else if(target!==car)node(match,"p",example.price+" — "+t("ціна для ","цена для ","price for ")+car+". "+t("Для ","Для ","For ")+target+t(" ціну уточнимо."," цену уточним."," we’ll check the price."));
     box.scrollIntoView({block:"start"});
   }
   if(!last||last===car)return add(car);
   const dialog=one("#choose-car"),options=one("div",dialog);
   one("p",dialog).textContent=name+" · "+t("У запиті вже є ","В запросе уже есть ","Your request already includes ")+last+".";
   options.replaceChildren();
   for(const target of new Set([...known.reverse(),car]))action(options,t("Для ","Для ","For ")+target,()=>{dialog.close();add(target)});
   one("[data-cancel]",dialog).onclick=()=>dialog.close();
   dialog.showModal();
 }

 area.oninput=()=>{
   priceList?.classList.remove("arrived");
   if(!area.value.trim())draft.picks={};
   if(draft.brand&&(!area.value.startsWith(draft.brand)||parseNeed(area.value).car))draft.brand="";
   update();
 };
 update();
 function edit(){form.hidden=false;done.hidden=true}
 one("[data-edit]",box).onclick=()=>{edit();area.focus()};
 tel.oninput=()=>{draft.tel=tel.value;err.textContent="";tel.removeAttribute("aria-invalid")};
 form.onsubmit=e=>{
  e.preventDefault();
  if(attach.blocked())return;
  if(!validPhone(tel.value)){
    err.textContent=err.dataset.phone;tel.setAttribute("aria-invalid","true");tel.focus();return;
  }
  err.textContent="";form.hidden=true;done.hidden=false;done.focus();
 };
 const picker=one("#part-picker");
 if(picker&&one("[data-choose]",form)){
   const apply=one("[data-apply]",picker);
   const options=all("input",picker);
   const selected=()=>options.filter(el=>el.checked);
   const lines=()=>area.value.split("\n");
   const previous=()=>Object.entries(draft.picks||{}).filter(([,name])=>lines().includes(name));
   function sync(){
     const n=selected().length;
     apply.disabled=!n&&!previous().length;
     if(previous().length)apply.firstChild.textContent=t("Оновити запит","Обновить запрос","Update request");
     else apply.firstChild.textContent=t("Додати до запиту","Добавить в запрос","Add to request");
     one("span",apply).textContent=n?" · "+n:"";
   }
   const choices=one(".choices",picker),down=one("[data-scroll]",picker);
   function progress(){
     down.hidden=choices.scrollTop+choices.clientHeight>=choices.scrollHeight-2;
   }
   choices.onscroll=progress;
   down.onclick=()=>{choices.scrollBy(0,Math.max(80,choices.clientHeight-48));progress()};
   one("[data-choose]",form).onclick=()=>{
     const stored=new Map(previous());
     options.forEach((input,j)=>input.checked=stored.has(String(j)));
     sync();down.hidden=false;picker.showModal();
     choices.scrollTop=0;
     selected().at(-1)?.scrollIntoView({block:"center"});
     progress();
   };
   picker.onchange=sync;
   one("[data-custom]",picker).onclick=()=>{
     if(selected().length||previous().length){apply.click();area.focus()}
     else {picker.close();area.focus()}
   };
   apply.onclick=()=>{
     const stored=new Map(previous());
     const keep=lines();
     for(const [index,name] of stored){
       if(options[index]?.checked)continue;
       const pos=keep.lastIndexOf(name);
       if(pos>=0)keep.splice(pos,1);
     }
     const before=keep.join("\n").trim();
     const picked={},added=[];
     for(const input of selected()){
       const index=options.indexOf(input);
       const old=stored.get(String(index));
       if(old){picked[index]=old;continue}
       const name=input.value;
       if(!(" "+words(before)+" ").includes(" "+words(name)+" ")){picked[index]=name;added.push(name)}
     }
     const text=[before,...added].filter(Boolean).join("\n");
     if(text.length>area.maxLength){
       picker.close();err.textContent=t("Скоротіть опис або додайте список файлом.","Сократите описание или прикрепите список файлом.","Shorten the description or attach a list.");area.focus();return;
     }
     priceList?.classList.remove("arrived");draft.picks=picked;area.value=text;picker.close();update();
     if(selected().length)box.scrollIntoView({block:"start"});
     else area.focus();
     area.setSelectionRange(text.length,text.length);
   };
   one("[data-upload]").onclick=()=>{
     edit();box.scrollIntoView({block:"center"});one("[data-file]",form).click();
   };
 }

 for(const btn of all("[data-fill]")){
   btn.onclick=()=>{
     switchMode(mode);edit();
     let next=btn.dataset.fill;
     if(btn.dataset.kind==="estimate")return addExample(btn);
     if(btn.closest(".strip")){
       if(!selectMake(next)){
         const msg=document.createElement("p");
         msg.textContent=t("У запиті є інша марка. Змініть її в тексті.","В запросе уже есть другая марка. Измените её в тексте.","A different make is already in the request. Edit the text to change it.");
         match.replaceChildren(msg);area.focus();return;
       }
       area.value=draft.value;
     }else if(next){
       if(!area.value.toLowerCase().includes(next.toLowerCase())){
         if(btn.closest(".parts-hub")&&area.value.length+next.length+2>area.maxLength){
           err.textContent=t("Скоротіть опис або додайте список файлом.","Сократите описание или прикрепите список файлом.","Shorten the description or attach a list.");area.focus();return;
         }
         const current=area.value.trimEnd();
         area.value=current+(current?(current.endsWith("—")?" ":"\n"):"")+next+" ";
       }
     }
     update();
     priceList?.classList.remove("arrived");box.scrollIntoView({block:"center"});area.focus({preventScroll:true});area.setSelectionRange(area.value.length,area.value.length);
   };
 }
}

// Keep a short shelf as inventory grows. Numeric matches still scan the complete catalogue.
const more=one("[data-more]");
if(more){
 const cards=all(".inventory .product");
 let count=0;
 function nextPage(){
  count+=6;
  cards.forEach((card,j)=>card.hidden=j>=count);
  more.hidden=count>=cards.length;
 }
 more.onclick=nextPage;nextPage()
}
}
// Load only public, static pages. Keep drafts and File objects in memory when
// navigating between languages, products and services, including Back/Forward.
const pages=new Map();
let current=location.pathname+location.search,revision=0;
const initial=document.body.cloneNode(true);
pages.set(current,{body:initial,title:document.title,language:lang()});
async function navigate(url,push){
 const token=++revision,path=url.pathname+url.search;
 try{
   if(!pages.has(path)){
     const res=await fetch(url.pathname,{redirect:"error"});
     if(!res.ok)throw Error();
     const doc=new DOMParser().parseFromString(await res.text(),"text/html");
     if(!one("main .request form",doc)||!one(".langs",doc))throw Error();
     pages.set(path,{body:doc.body,title:doc.title,language:doc.documentElement.lang});
   }
   if(token!==revision)return;
   const page=pages.get(path);
   if(push)history.pushState(null,"",url);
   current=path;
   const languageChange=lang()!==page.language;
   document.title=page.title;
   document.documentElement.lang=page.language;
   garage.end();revokePhotos(document);
   document.body.replaceWith(document.importNode(page.body,true));
   mount(languageChange);
   const target=document.getElementById(url.hash.slice(1));
   if(target)target.scrollIntoView();
   else if(push&&!url.search)scrollTo(0,0);
 }catch{
   if(token!==revision)return;
   if(!push)history.replaceState(null,"",current);
   const message=document.createElement("div");
   message.className="loadError";message.setAttribute("role","alert");
   message.textContent=t("Не вдалося відкрити сторінку. Перевірте з’єднання та спробуйте ще раз.","Не удалось открыть страницу. Проверьте связь и повторите попытку.","Could not open this page. Check your connection and try again.");
   document.body.append(message);setTimeout(()=>message.remove(),5000);
 }
}
document.addEventListener("click",event=>{
 const a=event.target.closest("a[href]");
 if(!a||a.target||event.defaultPrevented||event.button||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
 const url=new URL(a.href);
 if(url.origin!==location.origin||!url.pathname.startsWith("/v2/")||!url.pathname.endsWith("/"))return;
 if(url.pathname+url.search===current&&url.hash){revision++;return}
 event.preventDefault();
 navigate(url,true);
});
window.addEventListener("popstate",()=>{
 if(location.pathname+location.search!==current)navigate(new URL(location.href),false);
 else revision++;
});
mount();
