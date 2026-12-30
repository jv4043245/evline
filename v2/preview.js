// Drafts live only in this document. No storage, submission or form values in URLs.
const {words,models,parseNeed,estimateMatch,analyzeQuote,cardConflict,addStock,removePart,pickerKey,stockKey}=await import("./lookup.mjs"+new URL(import.meta.url).search);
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
let sharedPhone="";
function rememberPhone(value){
 sharedPhone=value;
 for(const el of all("form [type=tel]"))if(el.value!==value)el.value=value;
}
document.addEventListener("input",e=>{if(e.target.matches("form [type=tel]"))rememberPhone(e.target.value)},true);
function decide(message,choices){
 const dialog=one("#choose-car"),buttons=one("div",dialog);
 one("p",dialog).textContent=message;buttons.replaceChildren();
 for(const [label,fn] of choices){
   const b=document.createElement("button");b.textContent=label;
   b.onclick=()=>{dialog.close();fn()};buttons.append(b);
 }
 one("[data-cancel]",dialog).onclick=()=>dialog.close();
 dialog.showModal();
}
function offerCallback(form,done,phone,context,add){
 const tech=form.dataset.mode==="tech";
 const dialog=one("#choose-car"),heading=one("h2",dialog),cancel=one("[data-cancel]",dialog);
 const oldTitle=heading.textContent,oldCancel=cancel.textContent;
 const callback=t("Зворотний дзвінок","Обратный звонок","Callback");
 heading.textContent=t("Що потрібно?","Что вам нужно?","How can we help?");
 cancel.textContent=t("Скасувати","Отмена","Cancel");
 dialog.addEventListener("close",()=>{heading.textContent=oldTitle;cancel.textContent=oldCancel},{once:true});
 const label=tech?t("Описати завдання","Описать задачу","Describe the task"):t("Додати деталь або фото","Добавить деталь или фото","Add a part or photo");
 decide(phone,[
   [label,add],
   [callback,()=>finish(form,done,[callback+" · "+(tech?t("Програмування","Программирование","Programming"):t("Запчастини","Запчасти","Parts")),context,phone],{callback:true})]
 ]);
}
function viewImage(images,index){
 const viewer=one("#viewer");
 viewer.openImages(images,index);
 history.pushState({viewer:true},"",location.href);
}
function summaryFiles(form,done){
 const root=one(".summary-files",done);
 root.replaceChildren();
 for(const row of all(".fileRow",form)){
   const source=one(".openFile",row),label=one(".fileName",row);
   if(!source){root.append(label.cloneNode(true));continue}
   // The form owns the blob URL. Reuse its preview and gallery without
   // reading the file again or including attachments in the chat link.
   const thumb=source.cloneNode(true);
   thumb.onclick=()=>source.click();
   one("img",thumb).onerror=()=>thumb.replaceWith(label.cloneNode(true));
   root.append(thumb);
 }
}
function enableCopy(done,lines,phone,callback){
 const status=one(".copy-status",done);
 status.replaceChildren();
 const copy=one("[data-copy-request]",done);
 copy.onclick=async()=>{
   const text=lines.filter(line=>line&&line!==phone).flatMap(line=>{
     if(typeof line==="string")return line;
     return Array.from(line.children).filter(child=>!child.matches("details")).map(child=>
       child.matches(".quote-row")?Array.from(child.children,c=>c.textContent).join(" — "):child.textContent);
   }).join("\n");
   // Copy only on request. Never prefill a third-party URL.
   const digits=phone.replace(/\D/g,"").replace(/^380(?=\d{9}$)/,"0");
   const pattern=(/^0\d{9}$/.test(digits)?"(?:\\+?3[ ().-]*8[ ().-]*)?":"\\+?")+digits.split("").join("[ ().-]*");
   const payload=text.replace(new RegExp("(?<!\\d)"+pattern+"(?!\\d)","g"),"…").replace(/\b[a-hj-npr-z0-9]{17}\b/gi,vin=>"…"+vin.slice(-4));
   try{
     await navigator.clipboard.writeText(payload);
     status.textContent=callback?
       t("Скопійовано. Додайте номер для дзвінка в чаті.","Скопировано. Добавьте номер для звонка в чате.","Copied. Add a callback number in the chat."):
       one(".summary-files",done).childElementCount?
       t("Скопійовано. Файли додайте в чаті.","Скопировано. Файлы приложите в чате.","Copied. Attach files in the chat."):
       t("Скопійовано","Скопировано","Copied");
   }catch{
     const field=document.createElement("textarea");
     field.readOnly=true;field.value=payload;
     const label=t("Скопіюйте текст","Скопируйте текст","Copy this text");
     field.setAttribute("aria-label",label);status.replaceChildren(label,field);
     field.focus();field.select();
   }
 };
}
function finish(form,done,lines,{missingVin=false,callback=false}={}){
 const vin=one(".vin-later",done);
 if(vin)vin.hidden=!missingVin;
 one("[data-summary]",done).replaceChildren(...lines.filter(Boolean).flatMap((line,i)=>i?["\n",line]:[line]));
 summaryFiles(form,done);
 enableCopy(done,lines,one("[type=tel]",form).value,callback);
 form.hidden=true;done.hidden=false;done.focus({preventScroll:true});
 done.scrollIntoView({block:done.getBoundingClientRect().height>innerHeight-48?"start":"nearest"});refreshJump();
}
let observer;
function refreshJump(){
 const jump=one(".returnRequest"),box=all(".request").find(b=>!b.hidden);
 if(!jump||!box)return;
 const service=box.classList.contains("techBox");
 const n=service?garage.current.services.size:0;
 const submit=one("[type=submit]",box);
 const rect=(service?submit:box).getBoundingClientRect(),below=service?rect.bottom>innerHeight:rect.top>innerHeight;
 const initiated=service?n>0:!!one("textarea",box).value.trim()||!!one(".fileRow",box);
 jump.textContent=t("До запиту","К запросу","My request")+(n?" · "+n:"")+(below?" ↓":" ↑");
 jump.hidden=!initiated||!one("form",box).offsetHeight||(!below&&(service?rect.top:rect.bottom)>=60)||
   (!service&&(!one(".catalog-quote")||one("footer").getBoundingClientRect().top<=innerHeight));
 jump.onclick=()=>{
   if(service){submit.scrollIntoView({block:"center"});submit.focus({preventScroll:true});return}
   box.scrollIntoView({block:"start"});
 };
}
function observeJump(){
 observer?.disconnect();
 if(!window.IntersectionObserver)return;
 observer=new IntersectionObserver(refreshJump,{rootMargin:"-60px 0px 0px",threshold:[0,1]});
 for(const b of all(".request, .techBox [type=submit], footer"))observer.observe(b);
 refreshJump();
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

   list.replaceChildren(...draft.files.map((f,index)=>{
     const row=document.createElement("div");row.className="fileRow";
     const remove=button("×",()=>{
       draft.files.splice(index,1);draft.undo={f,index};paint();pick.focus({preventScroll:true});
     });
     remove.className="removeFile";remove.setAttribute("aria-label",labels.remove+" "+f.name);
     const label=document.createElement("span");label.textContent=f.name;label.className="fileName";
     if(/^image\/(jpeg|png|webp|gif|avif|heic|heif)$/i.test(f.type)){
       const img=document.createElement("img");img.alt=f.name;
       const open=button("",()=>{const images=all("img",list);viewImage(images,images.indexOf(img))});
       open.className="openFile";open.setAttribute("aria-label",t("Переглянути ","Посмотреть ","View ")+f.name);
       img.onerror=()=>{URL.revokeObjectURL(img.src);open.replaceWith(label)};
       img.src=URL.createObjectURL(f);open.append(img,label);row.append(open);
     }else row.append(label);
     row.append(remove);return row;
   }));
   if(draft.undo){
     const undo=button(t("Повернути файл","Вернуть файл","Restore file"),()=>{
        const {f,index}=draft.undo;
        draft.files.splice(index,0,f);draft.undo=null;paint();
     });
     undo.className="undoFile";list.append(undo);
   }
   if(form.dataset.mode==="tech")form.classList.toggle("withFiles",!!(draft.files.length||draft.rejected.length));

   error.replaceChildren();
   if(!draft.rejected.length)return;
   const title=document.createElement("strong");title.textContent=labels.title;
   const rows=draft.rejected.map(({name,why})=>{
     const row=document.createElement("div");
     row.textContent=name+" — "+(why==="count"&&draft.files.length<5?t("виберіть ще раз","выберите ещё раз","select again"):labels[why]);return row;
   });
   error.append(title,...rows,button(labels.go,()=>{
     draft.rejected=[];paint();one("[type=tel]",form).focus();
   }));
 }
 pick.onclick=()=>input.click();
 input.onchange=()=>{
   const chosen=Array.from(input.files);input.value="";
   if(chosen.length)draft.undo=null;
   for(const file of chosen){
     const id=key(file);
     if(draft.files.some(f=>key(f)===id))continue;
     draft.rejected=draft.rejected.filter(r=>r.id!==id&&!(r.name===file.name&&r.why==="count"));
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
 let view=home?"":box.dataset.view??page;
 const checkPrice=t("ціну уточнимо","цену уточним","price on request");
 const heading=one(".techHub h1"),title=heading?.textContent,originalTitle=document.title;
 const unspecifiedZeekr=v=>words(v).replace(/\b20[12]\d\b/g,"").trim()==="zeekr";
 const forModel=v=>groups.find(g=>g.key===classify(v)||(g.key==="zeekr"&&unspecifiedZeekr(v)));
 const questionLabel=t("Запит без моделі","Запрос без модели","Request without a model");
 const unknown=t("Майстер перевірить можливість і ціну до запису.","Мастер проверит возможность и цену до записи.","A technician will confirm availability and price before booking.");
 const goBack=t("Повернутися","Вернуться","Resume");
 const current=()=>garage.current;
 const notice=(node,text)=>{const span=document.createElement("span");span.textContent=text;node.append(span)};
 const compact=s=>words(s).replaceAll(" ","");
 const options=groups.flatMap(g=>g.opts);
 const featured=groups.flatMap(g=>g.key==="byd"?g.opts.slice(0,1):g.opts).slice(0,6);
 let attach,owner,expandedFor,manualMake=false;
 const ask=one("[data-ask]",form),issueLabel=one("label[for=issue]",form);
 function showQuestion(open){
   if(!ask)return;
   ask.hidden=open;
   ask.setAttribute("aria-expanded",String(open));
   issueLabel.hidden=question.hidden=one(".upload",form).hidden=!open;
 }
 if(ask)ask.onclick=()=>{showQuestion(true);question.focus({preventScroll:true});question.scrollIntoView({block:"nearest"})};
 const edit=()=>{form.hidden=false;done.hidden=true};
 function choose(model,focus=false){
   manualMake=false;view="";edit();garage.select(model);render(true);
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
 function quote(d){
   const key=classify(d.model);
   const group=groups.find(item=>item.key===key);
   const selected=offers.filter(([id])=>d.services.has(id));
   const prices=new Map((group?.services||[]).map(([id,,,price])=>[id,price]));
   const services=selected.map(([id,label])=>label+" · "+(prices.get(id)||checkPrice));
   const estimates=[];
   const general=!d.tasks.size&&!selected.length;
   let needsCheck=general||selected.some(([id])=>!prices.get(id));
   // General rates are examples, never a quote for an unspecified task.
   if(general&&view!==key){
     if(key==="byd")estimates.push(t("Перевірка оновлень за VIN безкоштовна.","Проверка обновлений по VIN бесплатна.","Free VIN check for available updates.")+" "+group.rate);
     if(key==="lynk")estimates.push(group.services[0][1]+" · "+group.rate);
   }
   for(const task of d.tasks){
     if(selected.some(row=>row[4]===task&&group?.services.includes(row)))continue;
     if(group?.key==="byd"&&task==="update"){
       estimates.push(t("Перевірка за VIN безкоштовна. Оновлення всіх блоків ","Проверка по VIN бесплатна. Обновление всех блоков ","Free VIN check. Full module update ")+prices.get("install"));
     }else if(group?.key==="byd"&&task==="warning"){
       estimates.push(group.rate);
     }else if(group?.key==="byd"&&task==="media"){
       estimates.push(t("Програмування ","Программирование ","Programming ")+prices.get("code"));
     }else if(group?.key==="lynk"&&task==="media"){
       estimates.push(group.services[0][1]+" · "+group.rate);
     }else{
       needsCheck=true;
     }
   }
   return {key,group,services,estimates,needsCheck};
 }
 function render(keepPosition=false){
   const stable=(keepPosition||box.contains(document.activeElement))&&catalog&&matchMedia("(max-width:760px)").matches;
   const before=stable?box.getBoundingClientRect().top:0;
   box.dataset.view=view;
   const d=current(),v=d.model.trim();
   const {key,group:g,services:selected,estimates,needsCheck}=quote(d);
   if(owner!==d){
     if(car.value!==d.model)car.value=d.model;
     question.value=d.value;phone.value=sharedPhone;showQuestion(!!(d.value||d.files.length||d.rejected.length));
     // Input edits can keep the same files but change the active draft object.
     attach=attachments(form,d);
     owner=d;err.textContent="";phone.removeAttribute("aria-invalid");
   }
   const genericZeekr=unspecifiedZeekr(v);
   one("[data-clear]",form).hidden=!v;
   car.placeholder=manualMake?t("Марка, модель і рік","Марка, модель и год","Make, model and year"):genericZeekr?"Zeekr 9X / 8X":t("Наприклад, BYD Song Plus","Например, BYD Song Plus","e.g. BYD Song Plus");
   const choices=manualMake&&!v?[]:!v?(home||!d.tasks.size&&!form.classList.contains("showMakes")?[]:featured):genericZeekr?groups.find(x=>x.key==="zeekr").opts:
     options.filter(n=>compact(n).includes(compact(v))&&compact(n)!==compact(v));
   chips(one(".suggestCars",form),choices.slice(0,6));
   chips(one(".savedCars",form),garage.saved().map(x=>x.model),true);
   for(const btn of all("[data-task]",form))btn.setAttribute("aria-pressed",String(d.tasks.has(btn.dataset.task)));
   const folded=!!selected.length&&!d.tasks.size&&expandedFor!==d;
   one(".techTasks",form).hidden=one("h2",form).hidden=folded;
   one("[data-expand-tasks]",form).hidden=!folded;
   const lines=new Set();
   tip.replaceChildren();
   const has=id=>d.tasks.has(id),picked=id=>d.services.has(id);
   const vin=t("VIN можна повідомити пізніше.","VIN можно сообщить позже.","You can provide the VIN later.");
   if(!v){
     if(d.tasks.size&&home)lines.add(t("Вкажіть авто для розрахунку.","Укажите авто для расчёта.","Enter a car for a quote."));
   }else if(!g){
     if(genericZeekr)lines.add(t("Виберіть 9X або 8X чи впишіть іншу модель.","Выберите 9X или 8X либо впишите другую модель.","Choose 9X or 8X or enter a different model."));
     else if(family(v)==="zeekr")lines.add(t("Послуги для 9X і 8X. Для вашої моделі уточнимо окремо.","Услуги указаны для 9X и 8X. Для вашей модели уточним отдельно.","The listed services are for 9X and 8X. We’ll check your model separately."));
     else if(key==="sub")lines.add(t("Для цієї марки перевіримо послуги й ціну окремо від BYD.","Для этой марки проверим услуги и цену отдельно от BYD.","We’ll check services and pricing for this make separately from BYD."));
     else lines.add(unknown);
   }else if(key==="byd"){
     if(picked("vin"))lines.add(vin);
     if(has("warning")&&!picked("diag"))lines.add(t("Додайте фото помилки.","Приложите фото ошибки.","Attach a photo of the warning."));
     if(has("media")&&!picked("code"))lines.add(t("Мови й карти залежать від версії ПЗ.","Языки и карты зависят от версии ПО.","Languages and maps depend on the software version."));
   }else if(key==="lynk"&&(!d.tasks.size||has("media"))&&!picked("lynk")){
     lines.add(t("Додайте фото версії ПЗ.","Приложите фото версии ПО.","Attach a photo of the software version."));
   }else if(key==="zeekr"){
     lines.add(t("Додайте фото екрана «Про систему».","Приложите фото экрана «О системе».","Attach a photo of the About screen."));
   }
   if(g&&needsCheck&&(d.tasks.size||selected.length))lines.add(unknown);
   if(catalog&&g&&!d.tasks.size&&!selected.length&&!genericZeekr&&view===key)lines.clear();
   const vinMode=picked("vin");
   one("span",ask).textContent=vinMode?t("Додати VIN або фото","Добавить VIN или фото","Add VIN or photo"):t("Фото або запитання","Фото или вопрос","Photo or question");
   issueLabel.textContent=vinMode?t("VIN або запитання","VIN или вопрос","VIN or question"):t("Питання майстру","Вопрос мастеру","Question for the technician");
   question.placeholder=vinMode?t("VIN можна повідомити пізніше","VIN можно сообщить позже","You can provide the VIN later"):t("Опишіть задачу","Опишите задачу","Describe the issue");
   for(const line of [...selected,...estimates])notice(tip,line);
   for(const line of lines)notice(tip,line);
   if(g&&home&&v){
     const a=document.createElement("a");a.href=new URL(g.key+"/#services",one("[data-hub]",box).href);a.textContent=g.name+" · "+t("Усі послуги →","Все услуги →","All services →");tip.append(a);
   }
   submit.firstChild.textContent=key==="byd"&&picked("vin")&&selected.length===1&&!has("warning")&&!has("module")&&!has("media")?
     t("Перевірити оновлення за VIN ","Проверить обновления по VIN ","Check updates by VIN "):initial;
   if(catalog){
     const actual=forModel(v)?.key,shown=view==="all"?"":view||actual;
     const requested=v||makeIn(d.value);
     const other=!!requested&&!!shown&&(actual||forModel(requested)?.key)!==shown;
     one(".brandMenu",catalog).hidden=!!shown;
     if(page){
       const match=page===shown;
       heading.textContent=match?title:heading.dataset.default;
       one(".crumb").hidden=!match;
       document.title=match?originalTitle:heading.dataset.default+" · EVLine";
     }
     const allMakes=one("[data-all]",catalog);
     allMakes.hidden=!shown&&(!actual||view!=="all");
     allMakes.textContent=view==="all"?t("Моє авто","Моё авто","My car"):allMakes.dataset.label;
     for(const panel of all("[data-family]",catalog)){
       panel.hidden=panel.dataset.family!==shown;
       one("h3",panel).hidden=page===shown;
       one(".detailsLink",panel).hidden=page===shown;
       for(const b of all("[data-service]",panel))b.setAttribute("aria-pressed",String(picked(b.dataset.service)));
     }
     for(const media of all(".proofs [data-proof]")){
       media.hidden=media.dataset.proof!==(shown||(!v?"lynk":""));
       if(media.hidden)one("video",media)?.pause();
     }
     const note=one(".modelNote",catalog),section=one(".techHead h2",catalog);
     section.textContent=section.dataset.title;
     note.textContent="";

     if(other)note.textContent=t("У запиті ","В запросе ","Your request is for ")+requested+". "+t("Нижче ціни для ","Ниже цены для ","Prices below are for ")+groups.find(g=>g.key===shown).name+".";
     if(stable&&before<innerHeight)window.scrollBy(0,box.getBoundingClientRect().top-before);
     refreshJump();
   }
   for(const link of all('[data-contact-intent="byd"],.reach a'))link.dataset.programmingMake=family(v)||"unspecified";
 }
 one("[data-expand-tasks]",form).onclick=()=>{
   expandedFor=current();render(true);one("[data-task]",form).focus({preventScroll:true});
 };
 const initialDraft=current();
 if(catalog)one("[data-all]",catalog).dataset.label=one("[data-all]",catalog).textContent;
 if(view&&!keepCar&&!initialDraft.model&&!initialDraft.value&&!initialDraft.files.length&&!initialDraft.rejected.length&&!initialDraft.tasks.size&&!initialDraft.services.size&&!garage.saved().length)garage.open(page);
 if(!home&&!page&&new URLSearchParams(location.search).get("task")==="module")current().tasks.add("module");
 car.onfocus=()=>{
   garage.begin();
   if(!home&&!car.value&&!form.classList.contains("showMakes")){
     form.classList.add("showMakes");render();
   }
 };
 car.oninput=()=>{if(car.value.trim())manualMake=false;view="";garage.type(car.value);render()};
 car.onblur=()=>{garage.end()};
 one("[data-clear]",form).onclick=()=>choose("",true);
 question.oninput=()=>{current().value=question.value};
 phone.oninput=()=>{current().tel=phone.value;err.textContent="";phone.removeAttribute("aria-invalid")};
 const toggle=(set,id)=>set.has(id)?set.delete(id):set.add(id);
 for(const btn of all("[data-task]",form))btn.onclick=()=>{toggle(current().tasks,btn.dataset.task);render()};
 if(catalog){
   function pickService(b){
     const id=b.dataset.service,group=groups.find(g=>g.key===b.closest("[data-family]").dataset.family);
     const d=current(),mine=d.model.trim()||makeIn(d.value);
     const name=group.name,service=group.services.find(row=>row[0]===id);
     const apply=()=>{
       const top=b.getBoundingClientRect().top;
       edit();
       if(current()===d)toggle(d.services,id);
       else current().services.add(id);
       render();
       if(matchMedia("(max-width:760px)").matches){
         window.scrollBy(0,b.getBoundingClientRect().top-top);
         refreshJump();
       }
     };
     if(d.services.has(id)||forModel(d.model)?.key===group.key)return apply();
     if(!d.model&&mine&&forModel(mine)?.key===group.key&&!garage.saved().some(x=>forModel(x.model)?.key===group.key)){
       const first=d.value.split(/[,;\n]/)[0].trim();
       d.model=first.length<=32&&forModel(first)?.key===group.key&&options.some(n=>words(first)===words(n))?first:mine;
       owner=null;return apply()
     }
     const target=garage.saved().find(x=>forModel(x.model)?.key===group.key)?.model||name;
     if(!mine&&!(d.value||d.files.length||d.rejected.length||garage.saved().length)){
       garage.select(target);return apply()
     }
     const forCar=t("Для ","Для ","For ");
     decide(service[1],[
       [forCar+(mine||questionLabel)+" · "+checkPrice,()=>{apply()}],
       [forCar+target,()=>{
         if(!d.model&&(d.value||d.files.length||d.rejected.length)){
           // Start a separate vehicle, leaving unassigned attachments in their own draft.
           garage.separate(target);
         }else garage.select(target);
         apply()
       }]
     ]);
   }
   for(const b of all("[data-service]",catalog))b.onclick=()=>pickService(b);
   one("[data-all]",catalog).onclick=()=>{
     view=view==="all"?"":"all";render();
     catalog.scrollIntoView({block:"start"});
   };
   one("[data-other]",catalog).onclick=()=>{
     edit();manualMake=true;render();car.focus({preventScroll:true});car.select();car.scrollIntoView({block:"center"});
   };
 }

 form.onsubmit=e=>{
   e.preventDefault();
   if(attach.blocked())return;
   if(!validPhone(phone.value)){err.textContent=err.dataset.phone;phone.setAttribute("aria-invalid","true");phone.focus();return}
   const d=current();
   if(!d.tasks.size&&!d.services.size&&!d.value.trim()&&!d.files.length){
     return offerCallback(form,done,phone.value,d.model.trim(),()=>{showQuestion(true);question.focus()});
   }
   const explicit=v=>v.match(/zeekr\s*([89])[xх]/i)?.[1];
   const differentModels=explicit(d.model)&&explicit(d.value)&&explicit(d.model)!==explicit(d.value);
   const modelMake=makeIn(d.model),questionMake=differentModels?"Zeekr "+explicit(d.value)+"X":makeIn(d.value);
   if(modelMake&&questionMake&&modelMake!==questionMake&&d.confirmed!==d.model+"|"+d.value){
     const vehicle=d.value.split(/[,;\n]/)[0].trim();
     const target=!differentModels&&words(vehicle).startsWith(words(questionMake)+" ")&&vehicle.length<32&&/\d/.test(vehicle)?vehicle:questionMake;
     decide(t("В полі авто ","В поле авто ","Vehicle field ")+d.model+t(", у питанні ",", в вопросе ",", in the question ")+questionMake,[
       [t("Підтвердити ","Подтвердить ","Confirm ")+d.model,()=>{d.confirmed=d.model+"|"+d.value;form.requestSubmit()}],
       [t("Для ","Для ","For ")+target,()=>{
         garage.end();
         if(garage.saved().some(x=>words(x.model)===words(target))){
           err.textContent=t("Це авто вже має окремий запит. Виберіть його або уточніть модель.","У этого авто уже есть отдельный запрос. Выберите его или уточните модель.","There is a separate request for this car. Select it or specify a model.");
           car.focus();car.select();return
         }
         d.model=target;view="";owner=null;render();car.focus();
       }],
       [t("Змінити питання","Изменить вопрос","Edit question"),()=>{showQuestion(true);question.focus()}]
     ]);return
   }
   const {services,estimates,needsCheck}=quote(d);
   const parts=[
     unspecifiedZeekr(d.model)?d.model+" · "+t("модель уточнимо","модель уточним","model to confirm"):d.model,...Array.from(d.tasks,id=>tasks[id]),...services,
     ...estimates.map(line=>t("За прайсом","По прайсу","Listed rate")+" · "+line),
     d.value,d.files.length?t("Файли","Файлы","Files")+" · "+d.files.length:"",
     needsCheck?unknown:"",phone.value
   ];
   const missingVin=d.services.has("vin")&&!/\b[a-hj-npr-z0-9]{17}\b/i.test(d.value+" "+d.model);
   err.textContent="";finish(form,done,parts,{missingVin});
   let resume=one(".savedCars",done);
   if(!resume){resume=document.createElement("div");resume.className="savedCars";done.append(resume)}
   chips(resume,garage.saved().map(x=>x.model),true);
 };
 one("[data-edit]",box).onclick=()=>{edit();showQuestion(true);question.focus()};
 one("[data-add-vin]",box).onclick=()=>{
   edit();showQuestion(true);question.focus({preventScroll:true});
   question.setSelectionRange(question.value.length,question.value.length);
   question.scrollIntoView({block:"center"});
 };
 render();
}


function mount(keepCar=false){
const sellerLink=one('footer a[href$="#seller"]');
if(sellerLink){sellerLink.target="_blank";sellerLink.rel="noopener"}
const locationBar=one(".techHub .where");
if(locationBar)locationBar.append(one(".returnRequest"));
for(const span of all("footer .footer-contacts__heading span")){
 if(span.textContent.trim()!=="+38 (093) 525-10-24")continue;
 const call=document.createElement("a");call.href="tel:+380935251024";call.textContent=span.textContent;span.replaceWith(call);
}
const priceList=one(".price-list");
priceList?.classList.toggle("arrived",location.hash==="#prices");

one("[data-contact]").onclick=()=>{
 const dialog=one("#contact"),list=one(".contacts",dialog);
 const first=one(active==="tech"?'a[href="tel:+380630630304"]':'a[href="tel:+380935251024"]',list);
 if(first)list.prepend(first.closest(".direct").parentElement);
 dialog.showModal();
};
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
viewer.openImages=(items,index)=>{photos=items;pos=index;show(0);viewer.showModal()};
viewer.addEventListener("close",()=>{
 if(history.state?.viewer)history.back();
 photos=[];one("img",viewer).removeAttribute("src");
});
for(const b of all("[data-photo]")) b.onclick=()=>{
 const images=all("[data-photo] img",b.parentElement);
 viewImage(images,images.indexOf(one("img",b)));
};
one("[data-prev]").onclick=()=>show(-1);one("[data-next]").onclick=()=>show(1);
viewer.onkeydown=e=>{if(e.key==="ArrowRight")show(1);if(e.key==="ArrowLeft")show(-1)};
let start;
viewer.ontouchstart=e=>{start=e.touches.length===1?e.touches[0].clientX:null};
viewer.ontouchend=e=>{if(start==null||e.touches.length||window.visualViewport?.scale>1.05)return;let diff=e.changedTouches[0].clientX-start;if(Math.abs(diff)>55)show(diff<0?1:-1)};
function switchMode(mode){
 active=mode;
 for(const input of all("form [type=tel]"))input.value=sharedPhone;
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
 const detail=form.closest(".item"),product=!!detail;
 const catalog=product?JSON.parse(detail.dataset.catalog):null;
 const quotes=catalog?.quotes||all('.example[data-kind="estimate"]').map(card=>({...card.dataset,card,price:one("strong",card).textContent.trim()}));
 const rows=catalog?.rows||all(".inventory .product").map(card=>({...card.dataset,card,
   name:one("h3",card).textContent,price:one("strong",card).textContent.trim(),add:one("[data-add-stock]",card.parentElement)}));
 const item=product&&rows.find(row=>row.sku===detail.dataset.sku);
 const key=product?"sku:"+item.sku:mode;
 const source=drafts.get(mode);
 const typeWarning=t("Назва деталі не збігається з артикулом.","Название детали не совпадает с артикулом.","The part name does not match the part number.");
 function fitsCar(text,target){
   const brand=makeIn(text),model=parseNeed(text).car;
   if(brand&&brand!==target.brand||model&&model!==target.car)return false;
   return !analyzeQuote(text,rows).some(line=>line.conflict==="car"||
     line.car&&![words(target.car),words(target.brand)].includes(words(line.car))||
     line.references.some(other=>other.car!==target.car));
 }
 const withStock=(text,target)=>addStock(text,target,rows);
 const compatible=product&&source&&fitsCar(source.value,item);
 const inherited=compatible?analyzeQuote(source.value,rows).flatMap(line=>line.references):[];
 const draft=compatible?source:drafts.get(key)||fresh();
 if(!compatible)drafts.set(key,draft);
 const fixed=product?item.car+" · "+item.name+" · "+item.sku:"";
 let concern="";
 if(product){
   const chosen=one(".chosenPart",form);
   node(chosen,"strong",fixed);
   const link=node(chosen,"a",t("Додати до запиту","Добавить в запрос","Add to request"));
   link.href=location.pathname.split("/parts/")[0]+"/parts/#request-parts";
   link.onclick=e=>{
     if(e.ctrlKey||e.metaKey||e.shiftKey)return;
     if(concern){e.preventDefault();e.stopPropagation();match.scrollIntoView({block:"center"});return}
     const dest=source||draft;
     if(dest!==draft&&(dest.value||dest.files.length)){
       e.preventDefault();e.stopPropagation();
       decide(t("Зберегти запити окремо?","Сохранить запросы отдельно?","Keep requests separate?"),[
         [t("До поточного запиту","К текущему запросу","Return to request"),()=>navigate(new URL(link.href),true)],
         [t("Окремо для ","Отдельно для ","Separate request for ")+item.car,()=>{tel.focus();box.scrollIntoView({block:"center"})}]
       ]);return
     }
     const merged=withStock(draft.value,item);
     if(merged.length>area.maxLength){e.preventDefault();e.stopPropagation();err.textContent=t("Скоротіть опис","Сократите описание","Shorten the description");return}
     draft.value=merged;drafts.set(mode,draft);drafts.delete(key);
   };
 }
 function checkItem(text){
   match.replaceChildren();concern="";
   if(!text)return;
   const report=analyzeQuote(text,rows);
   const refs=report.flatMap(line=>line.references);
   const foreign=refs.some(row=>row.car!==item.car)||(!refs.includes(item)&&refs.some(row=>!inherited.includes(row)));
   const mismatch=report.find(line=>line.conflict)?.conflict||cardConflict(text,item,rows);
   if(foreign||mismatch||!fitsCar(text,item)){
     concern=foreign?t("Вказано артикул іншого товару.","Указан артикул другого товара.","Part number belongs to another item."):
       mismatch==="type"?typeWarning:
       mismatch==="side"?t("Сторона не збігається з артикулом.","Сторона не совпадает с артикулом.","The side does not match this part number."):
       mismatch==="axle"?t("Ця деталь для передньої осі.","Эта деталь для передней оси.","This is a front axle part."):
       t("Авто не збігається з карткою.","Автомобиль не совпадает с карточкой.","Vehicle differs from this listing.");
     const warn=node(match,"div","","line warning");
     node(warn,"strong",concern);
     action(warn,t("Виправити","Исправить","Edit"),()=>area.focus());
     action(warn,t("До підбору","К подбору","Find another part"),()=>{
       const url=new URL(location.pathname.split("/parts/")[0]+"/parts/#request-parts",location);
       if(!source||source===draft||!source.value&&!source.files.length){
         drafts.set(mode,draft);drafts.delete(key);
       }
       navigate(url,true);
     });
   }
 }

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
 tel.value=sharedPhone;
 area.value=draft.value;
 function update(){
   draft.value=area.value;
   if(!product){
     area.style.height="";
     if(area.value)area.style.height=Math.min(Math.max(area.scrollHeight+2,84),180)+"px";
   }
   if(product){checkItem(area.value.trim());return}
   if(!match||!one("[data-copy]",form))return;
   const text=area.value.trim(),make=makeIn(text),model=parseNeed(text).car;
   const report=analyzeQuote(area.value,rows,quotes);
   const summary=one(".price-summary"),copy=one("[data-copy]",form);
   match.classList.toggle("compact",report.length>1);
   for(const row of rows)row.add.setAttribute("aria-pressed",String(report.some(line=>line.references.includes(row)&&!line.conflict)));
   copy.hidden=!text;
   one(".parts-contact span",form).textContent="";
   match.replaceChildren();
   const summaries=[],seen=new Set();
   const hasVIN=/\b[a-hj-npr-z0-9]{17}\b/i.test(text);
   if(/^(?:vin[\s:–-]*)?[a-hj-npr-z0-9]{17}$/i.test(text)){
     node(match,"p",t("VIN додано. Яка деталь потрібна?","VIN добавлен. Какая деталь нужна?","VIN added. Which part do you need?"));
     if(summary)summary.textContent="";
     return;
   }
   let priced=false;
   for(const line of report){
     const {stock,estimate,conflict,sideNeeded,mismatch}=line;
     if(conflict){
       const warn=node(match,"div","","line warning");
       removal(warn,line);
       if(mismatch){
         const side={front:t("передня вісь","передняя ось","front axle"),right:t("праворуч","справа","right"),left:t("ліворуч","слева","left"),center:t("по центру","по центру","centre")}[mismatch.side];
         node(warn,"strong",conflict==="type"?mismatch.sku+" · "+typeWarning:mismatch.sku+" — "+side+". ");
         if(conflict!=="type")node(warn,"span",conflict==="axle"?t("Ви вказали задню вісь.","Вы указали заднюю ось.","You asked for the rear axle."):t("В описі інший бік. Звіримо за VIN.","В описании другая сторона. Сверим по VIN.","The side differs from your description. We’ll check the VIN."));
         const opts=node(warn,"div","","options");
         action(opts,t("Залишити опис без номера","Оставить описание без номера","Keep description only"),()=>{
           const before=area.value.slice(0,mismatch.start),after=area.value.slice(mismatch.end);
           replaceText((before.replace(/[,;\s]+$/,"")+(after?"\n"+after.replace(/^[,;\s]+/,""):"")).trim());
         });
       }else if(line.car&&line.references.length){
         node(warn,"strong",line.car+" · "+line.references.map(part=>part.sku).join(", ")+" — "+t("перевірте модель","проверьте модель","check the model"));
       }else node(warn,"strong",t("Перевірте авто й артикул. Сумісність уточнимо за VIN.","Проверьте автомобиль и артикул. Уточним совместимость по VIN.","Check the car and part number. We’ll confirm fitment by VIN."));
       action(one(".options",warn)||node(warn,"div","","options"),t("Редагувати","Исправить","Edit"),()=>{area.focus();area.setSelectionRange(line.start,line.start+line.text.length)});
       continue;
     }
     for(const {item} of stock){
       const identity=stockKey(line,item);
       if(seen.has(identity))continue;
       seen.add(identity);
       const card=item.card.cloneNode(true);
       card.hidden=false;
       const vehicle=[item.car,line.year,line.vin&&"VIN …"+line.vin.slice(-4)].filter(Boolean).join(" · ");
       one("small",card).textContent=[vehicle,item.sku,line.quantity].filter(Boolean).join(" · ");
       if(report.length===1)node(one("div",card),"small",t("У наявності","В наличии","In stock")+" · "+refNote);
       if(item.family==="lamp"&&line.stock[0].kind==="name")
         node(one("div",card),"small",t("Лише для центру кришки багажника","Только для центра крышки багажника","For the centre of the tailgate only"));
       if(item.family==="arm"&&report.some(x=>x.group===line.group&&x.bothArms&&x.stock.some(hit=>hit.item===item)))
         node(one("div",card),"small",t("Ціну лівого уточнимо.","Цену левого уточним.","We’ll check the left arm price."));
       const entry=node(match,"div","","stock-match");
       entry.append(card);
       removal(entry,line,item.name+" · "+item.sku);
       summaries.push(one("small",card).textContent+" · "+one("strong",card).textContent.trim());
     }
     if(stock.length&&!sideNeeded)continue;
     if(!estimate&&!sideNeeded&&(text.length<3||hasVIN&&words(line.text).length===17||words(line.text)===words(make||"")))continue;
     const block=node(match,"div","","line");
     if(!stock.length)removal(block,line);
     if(estimate){
       const value=[estimate.car,line.year,line.vin&&"VIN …"+line.vin.slice(-4),estimate.name,line.quantity].filter(Boolean).join(" · ")+" — "+estimate.price+" "+t("за шт.","за шт.","each");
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
 function removal(container,line,title=line.text){
   container.classList.add("removable");
   const remove=action(container,"×",()=>{
     const next=removePart(area.value,line);
     if(!replaceText(next))return;
     const buttons=all(".remove-part",match);
     (buttons.find(el=>Number(el.dataset.start)>=line.start)||buttons.at(-1)||area).focus({preventScroll:true});
     if(!buttons.length)box.scrollIntoView({block:"nearest"});
   });
   remove.className="remove-part";
   remove.dataset.start=line.start;
   remove.setAttribute("aria-label",t("Видалити","Удалить","Remove")+" · "+title);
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
 function requestSummary(){
   const text=area.value.trim();
   const list=analyzeQuote(product?withStock(text,item):text,rows,quotes);
   const pending=t("Уточнить менеджер","Уточнит менеджер","Manager to confirm");
   const result=document.createElement("span");
   let previous="",lastSource="";
   function row(car,name,price,vehicle={},source=""){
     const header=[car,vehicle.year,vehicle.vin&&"VIN "+vehicle.vin].filter(Boolean).join(" · ");
     if(header&&header!==previous){
       node(result,"span",header,"quote-car");
       lastSource="";
     }
     previous=header;
     const line=node(result,"span","","quote-row");
     node(line,"span",name);
     node(line,"strong",price||pending,price?"":"pending");
     if(source&&source!==lastSource){
       node(line,"small",source==="stock"?
         t("Зі складу · Нова пошта коштом покупця","Со склада · Новая почта за счёт покупателя","Stock · buyer pays Nova Poshta shipping"):
         t("Під замовлення · доставка з Китаю й митні платежі включені. Точна ціна за VIN.","Под заказ · доставка из Китая и растаможка включены. Точная цена по VIN.","Import estimate · includes shipping from China and customs. Final price by VIN."));
     }
     lastSource=source;
   }
   const seen=new Set();
   for(const line of list){
     const hits=line.stock.filter(hit=>hit.kind!=="prefix");
     for(const {item:part} of hits){
       const identity=stockKey(line,part);
       if(seen.has(identity))continue;
       seen.add(identity);
       row(part.car,part.name+" · "+part.sku+(line.quantity?" · "+line.quantity:""),part.price,line,"stock");
       if(part.family==="arm"&&list.some(x=>x.group===line.group&&x.bothArms&&x.stock.some(hit=>hit.item===part)))row(part.car,t("Лівий важіль","Левый рычаг","Left control arm"),"",line);
     }
     if(hits.length)continue;
     const {car,estimate}=line;
     const label=car&&line.text.toLowerCase().startsWith(car.toLowerCase())?
       line.text.slice(car.length).replace(/^[ ·—-]*(?:20[12]\d)?[ ·—-]*/,""):"";
     if(/^(?:vin\b|[a-hj-npr-z0-9]{17}\b|прошу |пожалуйста |будь ласка |please )/i.test(line.text)&&!line.references.length&&!estimate){
       node(result,"span",line.text,"quote-car");continue;
     }
     row(car,label||line.text,estimate&&estimate.price+" "+t("за шт.","за шт.","each"),line,estimate?"order":"");
   }
   const vins=text.match(/\b[a-hj-npr-z0-9]{17}\b/gi)||[];
   if(!result.childElementCount){
     if(text)node(result,"span",text,"quote-car");
     row("",t("За фото або списком","По фото или списку","Photo or list"));
   }else for(const vin of new Set(vins)){
     if(!result.textContent.includes(vin))node(result,"span","VIN · "+vin,"quote-car");
   }
   if(text&&seen.size){
     const original=node(result,"details","","original-request");
     node(original,"summary",t("Мій опис","Моё описание","My description"));
     node(original,"span",text);
   }
   return result;
 }
 form.onsubmit=e=>{
  e.preventDefault();
  if(attach.blocked())return;
  if(concern){match.scrollIntoView({block:"center"});return}
  if(!validPhone(tel.value)){
    err.textContent=err.dataset.phone;tel.setAttribute("aria-invalid","true");tel.focus();return;
  }
  const description=area.value.trim();
  if(!product&&!draft.files.length&&(!description||!analyzeQuote(description,rows).length||/^(?:vin[\s:–-]*)?[a-hj-npr-z0-9]{17}$/i.test(description))){
    return offerCallback(form,done,tel.value,description,()=>area.focus());
  }
  const lines=[requestSummary(),tel.value,draft.files.length?t("Файли","Файлы","Files")+" · "+draft.files.length:""];
  if(one(".warning",match))lines.push(t("Потрібна перевірка за VIN","Нужна проверка по VIN","VIN check needed"));
  err.textContent="";finish(form,done,lines);
 };
 const picker=one("#part-picker");
 if(picker&&one("[data-choose]",form)){
   const apply=one("[data-apply]",picker);
   const options=all("input",picker);
   const selected=()=>options.filter(el=>el.checked);
   const lines=()=>area.value.split("\n");
   function previous(){
     const entries=lines();
     return Object.entries(draft.picks||{}).flatMap(([id,original])=>{
       const key=pickerKey(original,rows);
       const matches=entries.filter(value=>pickerKey(value,rows)===key);
       return matches.length===1?[[id,matches[0]]]:[];
     });
   }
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

 if(!product)for(const row of rows)row.add.onclick=()=>{
   switchMode(mode);edit();
   if(!fitsCar(area.value,row)){
     decide(t("У запиті інше авто.","В запросе другой автомобиль.","Your request is for another vehicle."),[
       [t("До запиту","К запросу","My request"),()=>box.scrollIntoView({block:"start"})],
       [t("Окремо для ","Отдельно для ","Separate request for ")+row.car,()=>navigate(new URL(row.card.href),true)]
     ]);
     return;
   }
   if(replaceText(withStock(area.value,row)))box.scrollIntoView({block:"start"});
 };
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
 const cards=all(".inventory .stock-entry");
 let count=0;
 function nextPage(){
  count+=6;
  cards.forEach((card,j)=>card.hidden=j>=count);
  more.hidden=count>=cards.length;
 }
 more.onclick=nextPage;nextPage()
}
observeJump();
if(location.hash==="#request-tech"&&one("#request-tech"))one("#request-tech").scrollIntoView({block:"start"});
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
   const languageChange=lang()!==page.language,oldView=one(".techBox")?.dataset.view;
   document.title=page.title;
   document.documentElement.lang=page.language;
   garage.end();revokePhotos(document);
   document.body.replaceWith(document.importNode(page.body,true));
   if(languageChange&&oldView!=null&&one(".techBox"))one(".techBox").dataset.view=oldView;
   mount(languageChange||!push);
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
 if(url.pathname+url.search===current&&url.hash&&!a.closest(".brandMenu")){revision++;return}
 event.preventDefault();
 navigate(url,true);
});
window.addEventListener("popstate",()=>{
 if(one("#viewer")?.open){one("#viewer").close();return}
 if(history.state?.viewer)history.replaceState(null,"",location.href);
 if(location.pathname+location.search!==current)navigate(new URL(location.href),false);
 else revision++;
});
mount();
