// Drafts live only in this document. No storage, submission or form values in URLs.
const {lookup,words,models,parseNeed,estimateMatch,needsSide,quoteLines,quoteStock}=await import("./lookup.mjs"+new URL(import.meta.url).search);
const one=(s,root=document)=>root.querySelector(s);
const all=(s,root=document)=>Array.from(root.querySelectorAll(s));
const lang=()=>document.documentElement.lang;
const t=(uk,ru,en)=>({uk,ru,en})[lang()];
const drafts=new Map();
let active="parts";
const byMake=new Map();
function makeIn(text){
 const normalized=" "+words(text)+" ";
 return [...Object.keys(models),"BMW","Audi","Tesla","Volkswagen","Mercedes","Volvo","Toyota","Honda","Ford","Hyundai","Kia","Porsche","Mazda","Nissan","Geely","Chery"].find(name=>normalized.includes(" "+words(name)+" "));
}
function fresh(tel="",value=""){
 return {value,tel,files:[],rejected:[],brand:"",vin:"",offer:"",family:""};
}
const fileText={
 uk:{title:"Не додано",size:"більше 10 МБ",count:"уже є 5 файлів",go:"Продовжити без цих файлів",remove:"Видалити"},
 ru:{title:"Не добавлено",size:"больше 10 МБ",count:"уже есть 5 файлов",go:"Продолжить без этих файлов",remove:"Удалить"},
 en:{title:"Not added",size:"over 10 MB",count:"5 files already added",go:"Continue without these files",remove:"Remove"}
};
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
   list.replaceChildren(...draft.files.map(f=>{
     const b=button("×  "+f.name,()=>{
       draft.files=draft.files.filter(x=>x!==f);paint();pick.focus();
     });
     b.setAttribute("aria-label",labels.remove+" "+f.name);
     return b;
   }));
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
function mount(){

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
 for(const strip of all(".makes .strip,.techStrip"))strip.hidden=strip.classList.contains("techStrip")!==(mode==="tech");
}
for(const btn of all(".switch button"))btn.onclick=()=>switchMode(btn.dataset.mode);
switchMode(one(".fast")?active:one("form").dataset.mode);
const refNote=t("Звіримо сумісність за VIN.","Проверим совместимость по VIN.","We will check fitment by VIN.");
const fallback=t("Перевіримо наявність і ціну за вашим запитом.","Проверим наличие и цену по вашему запросу.","We’ll check the price and availability for your request.");
for(const form of all("form")){
 const box=form.closest(".request"),done=one(".done",box),err=one(".error",form);
 const tel=one("[type=tel]",form),area=one("textarea",form),match=one(".match",form);
 const submit=one("[type=submit]",form),defaultAction=submit.firstChild.textContent;
 const mode=form.dataset.mode;
 const quotes=box.closest(".catalog-quote")?all("#order .example"):[];
 const rows=all(".inventory .product").map(card=>({...card.dataset,card}));
 const product=!!form.closest(".item");
 const key=product?location.pathname.split("/").at(-2):mode;
 const seed=area.defaultValue;
 const source=drafts.get(mode);
 const draft=drafts.get(key)||fresh(source?.tel,product?seed:"");
 drafts.set(key,draft);
 function selectMake(make){
   let text=draft.value;
   if(draft.brand && (text===draft.brand||text.startsWith(draft.brand+" ")))
     text=text.slice(draft.brand.length).replace(/^\s*—?\s*/,"");
   const manual=makeIn(text);
   if(make&&manual&&makeIn(make)!==manual)return false;
   draft.brand="";
   if(make&&!manual&&!text.toLowerCase().includes(make.toLowerCase())){
     text=make+(mode==="tech"?" — ":" ")+text;
     draft.brand=make;
   }
   draft.value=text;
   return true;
 }
 // First make inherits an unassigned question. Later makes get separate
 // requests, including their own offer and File objects.
 function selectService(make){
   const family=makeIn(make)||"other";
   const previous=makeIn(draft.value)||draft.family;
   if(previous&&previous!==family){
     byMake.set(previous,{...draft});
     Object.assign(draft,byMake.get(family)||fresh(draft.tel));
   }
   draft.family=family;
   if(!seed||!draft.brand||makeIn(draft.brand)!==family)
     selectMake(make);
 }
 if(!product&&seed)selectService(seed.split(" —")[0]);
 const attach=attachments(form,draft);
 tel.value=draft.tel;
 area.value=draft.value;
 const makeHint=t("Вкажіть модель і деталь або додайте фото.","Укажите модель и деталь или добавьте фото.","Add the model and part or attach a photo.");
 const vinAction=t("Перевірити оновлення за VIN","Проверить обновления по VIN","Check updates by VIN");
 const packageAction=t("Перевірити сумісність пакета","Проверить совместимость пакета","Check package compatibility");
 function update(){
   draft.value=area.value;
   if(draft.vin&&!area.value.includes(draft.vin))draft.vin="";
   const lynk=one('.rates[data-family="lynk"]');
   submit.firstChild.textContent=draft.vin?vinAction+" ":lynk?packageAction+" ":defaultAction;
   for(const b of all(".rates button"))b.setAttribute("aria-pressed",String(area.value.includes(b.dataset.fill)));
   if(quotes.length){
     area.style.height="";
     if(area.value)area.style.height=Math.min(Math.max(area.scrollHeight+2,84),180)+"px";
   }
   if(!match||(!rows.length&&!quotes.length))return;
   match.replaceChildren();
   if(draft.brand&&area.value.trim()===draft.brand){
     const msg=document.createElement("p");msg.textContent=makeHint;match.append(msg);return;
   }
   const queries=quotes.length?quoteLines(area.value):[];
   const results=quotes.length?quoteStock(queries,rows):lookup(area.value,rows);
   for(const {item} of results){
     const copy=item.card.cloneNode(true);
     copy.hidden=false;copy.target="_blank";copy.rel="noopener noreferrer";
     const hint=document.createElement("small");
     hint.textContent=(quotes.length?t("У наявності","В наличии","In stock")+" · ":"")+refNote;
     one("div",copy).append(hint);
     match.append(copy);
   }
   const estimates=quotes.filter(btn=>queries.some(query=>estimateMatch(query,btn.dataset)));
   for(const btn of estimates){
     const info=document.createElement("p");
     info.className="estimate-note";
     info.textContent=t("Під замовлення","Под заказ","To order")+" · "+btn.dataset.car+" · "+btn.dataset.name+" · "+one("strong",btn).textContent.trim()+" "+t("за шт. з доставкою з Китаю та митними платежами. Звіримо за VIN.","за шт. с доставкой из Китая и растаможкой. Сверим по VIN.","each including shipping from China and customs. We’ll check the VIN.");
     match.append(info);
   }
   const text=area.value.trim();
   const tips=[];
   if(quotes.length&&text.length>=3){
     const description=words(text);
     const hasCar=makeIn(text)||/\b[a-hj-npr-z0-9]{17}\b/i.test(text);
     if(!hasCar&&!/\d/.test(text)){
       tips.push(t("Додайте марку, модель і рік або VIN.","Добавьте марку, модель и год или VIN.","Add the make, model and year or the VIN."));
     }
     if(needsSide(description)||/(^| )(дверь|двері|door)( |$)/.test(description)&&!/(лев|лів|прав|left|right)/.test(description))
       tips.push(t("Для парних деталей вкажіть бік.","Для парных деталей укажите сторону.","Specify left or right for paired parts."));
   }
   if(!tips.length&&!results.length&&!estimates.length&&text.length>=3&&words(text)!==words(makeIn(text)||""))tips.push(fallback);
   if(tips.length){
     const msg=document.createElement("p");msg.textContent=tips.join(" ");match.append(msg);
   }
 }
 area.oninput=()=>{
   if(draft.brand&&(!area.value.startsWith(draft.brand)||parseNeed(area.value).car))draft.brand="";
   if(mode==="tech"&&!seed&&!draft.brand&&!draft.files.length&&!area.value.trim())draft.family="";
   update();
 };
 update();
 function edit(){form.hidden=false;done.hidden=true}
 one("[data-edit]",box).onclick=()=>{edit();area.focus()};
 tel.oninput=()=>{draft.tel=tel.value;err.textContent="";tel.removeAttribute("aria-invalid")};
 form.onsubmit=e=>{
  e.preventDefault();
  if(attach.blocked())return;
  const digits=tel.value.replace(/[ ().-]/g,"");
  if(!/^(0\d{9}|380\d{9}|\+380\d{9}|\+(?!380)[1-9]\d{7,14})$/.test(digits)){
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
   one("[data-choose]",form).onclick=()=>{
     const stored=new Map(previous());
     options.forEach((input,j)=>input.checked=stored.has(String(j)));
     sync();picker.showModal();one(".choices",picker).scrollTop=0;
   };
   picker.onchange=sync;
   one("[data-custom]",picker).onclick=()=>{
     if(selected().length||previous().length)apply.click();
     else {picker.close();area.focus()}
   };
   apply.onclick=()=>{
     const stored=new Map(previous());
     const keep=lines();
     for(const name of stored.values()){
       const index=keep.lastIndexOf(name);
       if(index>=0)keep.splice(index,1);
     }
     const before=keep.join("\n").trim();
     const picked={};
     for(const input of selected()){
       const index=options.indexOf(input);
       const name=stored.get(String(index))||input.value;
       if(!(" "+words(before)+" ").includes(" "+words(name)+" "))picked[index]=name;
     }
     const text=[before,...Object.values(picked)].filter(Boolean).join("\n");
     if(text.length>area.maxLength){
       picker.close();err.textContent=t("Скоротіть опис або додайте список файлом.","Сократите описание или прикрепите список файлом.","Shorten the description or attach a list.");area.focus();return;
     }
     draft.picks=picked;area.value=text;picker.close();update();area.focus();area.setSelectionRange(text.length,text.length);
   };
   one("[data-upload]").onclick=()=>{
     edit();box.scrollIntoView({block:"center"});one("[data-file]",form).click();
   };
 }

 for(const btn of all("[data-fill]")){
   if(one(".fast")&&mode!==(btn.closest(".techStrip")?"tech":"parts"))continue;
   btn.onclick=()=>{
     switchMode(mode);edit();
     let next=btn.dataset.fill;
     if(btn.matches("#order .example")&&area.value.trim()&&area.value.trim()!==draft.brand){
       // A reference price for a different car must not overwrite the customer's model.
       next=btn.dataset.name;
     }
     if(btn.closest(".strip,.techStrip")||btn.hasAttribute("data-other")){
       if(mode==="tech"){
         selectService(next);
         attach.paint();tel.value=draft.tel;err.textContent="";tel.removeAttribute("aria-invalid");
       }else if(!selectMake(next)){
         const msg=document.createElement("p");
         msg.textContent=t("У запиті є інша марка. Змініть її в тексті.","В запросе уже есть другая марка. Измените её в тексте.","A different make is already in the request. Edit the text to change it.");
         match.replaceChildren(msg);area.focus();return;
       }
       area.value=draft.value;
       if(btn.hasAttribute("data-other")){
         area.placeholder=t("Марка, модель, рік і завдання","Марка, модель, год и задача","Make, model, year and task");
       }
     }else if(next){
       if(btn.matches(".example")&&draft.brand&&area.value.trim()===draft.brand){
         area.value="";draft.brand="";
       }
       if(btn.closest(".rates")){
         if(draft.offer&&area.value.includes(draft.offer))area.value=area.value.replace(draft.offer,"").trimEnd();
         draft.offer=next;
         draft.vin=btn.dataset.vin?next:"";
       }
       if(!area.value.toLowerCase().includes(next.toLowerCase())){
         if(btn.closest(".parts-hub")&&area.value.length+next.length+2>area.maxLength){
           err.textContent=t("Скоротіть опис або додайте список файлом.","Сократите описание или прикрепите список файлом.","Shorten the description or attach a list.");area.focus();return;
         }
         const current=area.value.trimEnd();
         area.value=current+(current?(current.endsWith("—")?" ":"\n"):"")+next+" ";
       }
     }
     update();
     box.scrollIntoView({block:"center"});area.focus({preventScroll:true});area.setSelectionRange(area.value.length,area.value.length);
   };
 }
}
if(new URLSearchParams(location.search).get("task")==="module")one('[data-task="1"]')?.click();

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
   document.title=page.title;
   document.documentElement.lang=page.language;
   document.body.replaceWith(document.importNode(page.body,true));
   mount();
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
