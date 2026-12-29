// Standalone concept. Only browser memory, no requests or customer data in URLs.
const el=id=>document.getElementById(id);
const tasks={media:"Язык, карты, приложения",update:"Обновить ПО",warning:"Ошибка на панели",module:"После замены блока"};
const groups=[
 {name:"BYD",sub:"Denza, Yangwang, Fang Cheng Bao · Проверка обновлений по VIN бесплатна",rate:"Диагностика $50",opts:["BYD","Denza","Yangwang","Fang Cheng Bao"],services:[
 ["vin","Проверить обновления","По VIN проверим доступные версии. Установка оплачивается отдельно.","Бесплатно","update"],
 ["diag","Диагностика блоков","Считаем ошибки и проверим установленные версии.","$50","warning"],
 ["install","Обновление всех блоков","Подбор и установка ПО для вашей комплектации.","от $250","update"],
 ["code","Программирование","Настройки языка, региона и функций зависят от версии ПО.","от $150","media"],
 ["cal","Калибровка","Уточним, какой узел требует настройки.","от $100","module"]]},
 {name:"Lynk & Co 09",sub:"Язык, навигация и приложения",rate:"19 000 грн",opts:["Lynk & Co 09"],services:[
 ["lynk","Мультимедиа одним пакетом","Перевод меню, Waze, Google Maps, местное время и погода.","19 000 грн","media"]]},
 {name:"Zeekr",sub:"9X и 8X · Приложения и связь",rate:"Цена после проверки",opts:["Zeekr 9X","Zeekr 8X"],services:[
 ["apps","Магазин приложений","Укажите, какие приложения хотите установить."],
 ["sim","SIM и интернет","Уточним вариант подключения и условия тарифа."],
 ["online","Онлайн-сервисы","Напишите, какой сервис хотите подключить."]]}
];
const offers=groups.flatMap(g=>g.services);
const car=el("car"),issue=el("issue"),drafts=new Map();
const fresh=()=>({model:"",files:[],text:"",tasks:new Set(),services:new Set()});
let d=fresh();
const clean=v=>v.trim().toLowerCase().replace(/з[ие]к[ае]?р/g,"zeekr").replace(/денза/g,"denza").replace(/бид|бивайди/g,"byd").replace(/линк/g,"lynk").replace(/[хХ]/g,"x").replace(/[^a-zа-я0-9]+/g," ").trim();
const detect=v=>{
 const s=clean(v);
 if(/^(byd|denza|yangwang|fang cheng bao)( |$)/.test(s))return 0;
 if(/^(lynk( co)? (09|9)|09)( |$)/.test(s))return 1;
 if(/^(zeekr )?(9x|8x)( |$)/.test(s))return 2;
 return -1;
};
function make(parent,tag,text=""){
 const a=document.createElement(tag);a.textContent=text;parent.append(a);return a;
}
function btn(parent,text,run,selected){
 const b=make(parent,"button",text);b.type="button";b.onclick=run;
 if(selected!==undefined)b.setAttribute("aria-pressed",String(selected));return b;
}
function rate(label,sub,price,run,active){
 const b=btn(el("rates"),"",run,active);b.className="rate";
 const name=make(b,"span",label);make(name,"small",sub);
 make(b,"span",(active?"✓ ":"")+(price||"")+"  "+(active?"":"↗"));return b;
}
function save(){
 d.text=issue.value;
 if(d.model.trim())drafts.set(clean(d.model),d);
}
function change(value){
 const key=clean(value);
 if(key===clean(d.model)){d.model=value;car.value=value;draw();return}
 save();
 const prior=d;
 const carry=!prior.model.trim()||clean(value).startsWith(clean(prior.model)+" ")&&detect(prior.model)<0;
 if(carry)drafts.delete(clean(prior.model));
 d=drafts.get(key)||(carry?{...prior}:fresh());
 d.model=value;car.value=value;issue.value=d.text;el("error").textContent="";
 draw();photos();
}
function choose(value){
 change(value);el('request').scrollIntoView({block:"nearest"});
}
function toggle(set,id){if(set.has(id))set.delete(id);else set.add(id)}
for(const [key,label] of Object.entries(tasks)){
 const b=btn(el("tasks"),label,()=>{toggle(d.tasks,key);draw()},false);
 b.dataset.key=key;
}
function draw(){
 const v=d.model.trim(),s=clean(v),j=detect(v),g=groups[j];
 const sub=j===0&&!s.startsWith('byd');
 const tip=el("tip"),rates=el("rates"),cars=el("cars");
 for(const b of el("tasks").children)b.setAttribute("aria-pressed",String(d.tasks.has(b.dataset.key)));
 tip.replaceChildren();rates.replaceChildren();cars.replaceChildren();el("drafts").replaceChildren();
 el("clear").hidden=!v;el("all").hidden=!v;
 const hints=s===""?["BYD","Zeekr 9X","Zeekr 8X","Lynk & Co 09"]:groups.flatMap(a=>a.opts).filter(n=>clean(n).includes(s)&&clean(n)!==s);
 for(const n of hints.slice(0,5))btn(cars,n,()=>choose(n));
 for(const old of [...new Set(drafts.values())].reverse())if(old!==d&&identity(old.model)!==identity(d.model)&&(old.text||old.files.length||old.services.size||old.tasks.size))btn(el("drafts"),"Вернуться · "+old.model,()=>choose(old.model));
 const lines=[];
 const pick=id=>d.services.has(id);
 document.querySelector(".proof").hidden=!!v&&j!==1;
 const active=id=>d.tasks.has(id);
 if(!v){
   if(d.tasks.size)lines.push("Укажите автомобиль. Покажем доступные варианты или передадим вопрос мастеру.");
   for(const x of groups)rate(x.name,x.sub,x.rate,()=>choose(x.name));
   rate("Другая марка","Напишите модель и год, мастер проверит возможность работ.","",()=>{car.focus();car.scrollIntoView({block:"center"})});
 }else if(!g||sub){
   if(s==="zeekr")lines.push("Выберите 9X или 8X выше. Если модель другая, допишите её в поле.");
   else if(s==="lynk"||s==="lynk co")lines.push("Для Lynk & Co 09 есть пакет мультимедиа. Уточните модель.");
   else lines.push("Возможность и стоимость работ уточнит мастер до записи. Пригодится фото экрана с версией ПО.");
   make(rates,"p",sub?"Для этой марки проверим совместимость отдельно. Цены BYD автоматически не применяются.":"Оставьте точное название автомобиля и свой вопрос. Если нужной услуги нет в списке, мастер проверит её отдельно.");
   rate("Выбрать другой автомобиль","Сохраним этот черновик до закрытия страницы.","",()=>{change("");car.focus()});
 }else{
   const info={
    vin:"Проверка доступных обновлений по VIN бесплатна. VIN можно сообщить мастеру позже.",
    diag:"Диагностика блоков — $50. Фото ошибки поможет подготовиться.",
    install:"Обновление всех блоков — от $250. Сначала проверим доступные версии.",
    code:"Программирование — от $150. Уточним конкретные функции по версии ПО.",
    cal:"Калибровка — от $100. Укажите, какой узел меняли.",
    lynk:"Пакет мультимедиа — 19 000 грн. Для проверки совместимости пригодится фото версии ПО."
   };
   if(j===0){
     if(active("update")&&!pick("vin")&&!pick("install"))lines.push("Доступные обновления проверим по VIN бесплатно. Установка всех обновлений — от $250.");
     if(active("warning")&&!pick("diag"))lines.push(info.diag);
     if(active("media")&&!pick("code"))lines.push("Язык и функции зависят от версии ПО. Программирование — от $150. Карты и приложения уточним отдельно.");
     if(!d.tasks.size&&!d.services.size)lines.push("Проверка обновлений по VIN бесплатна. Диагностика блоков — $50.");
   }
   if(j===1&&(!d.tasks.size||active("media"))&&!pick("lynk"))lines.push(info.lynk);
   if(j===2)lines.push("Для приложений и связи уточним цену по версии системы. Приложите фото экрана «О системе».");
   if(active("module")||(j!==0&&(active("warning")||active("update"))))lines.push("По этой задаче сначала проверим возможность работ на вашей модели.");
   for(const id of d.services)if(info[id])lines.push(info[id]);
   make(rates,"p",g.name+" · Можно выбрать несколько услуг. Итоговую стоимость согласуем отдельно.");
   for(const [id,label,desc,price] of g.services)rate(label,desc,price,()=>{toggle(d.services,id);draw();el("tip").scrollIntoView({block:"nearest"})},pick(id));
   if(d.services.size)make(tip,"b",[...d.services].map(id=>offers.find(x=>x[0]===id)[1]).join(" · "));
 }
 for(const msg of new Set(lines))make(tip,"span",msg);
}
function photos(){
 const box=el("files");for(const img of box.querySelectorAll("img"))URL.revokeObjectURL(img.src);box.replaceChildren();
 for(const f of d.files){
   const b=btn(box,"× "+f.name,()=>{d.files=d.files.filter(x=>x!==f);photos();el('error').textContent=""});
   b.setAttribute("aria-label","Удалить "+f.name);
   const img=document.createElement("img");img.src=URL.createObjectURL(f);img.alt="";img.onerror=()=>{URL.revokeObjectURL(img.src);img.remove()};b.prepend(img);
 }
}
const identity=v=>clean(v).replace(/ 20\d\d$/,"");
let editing=null;
car.onfocus=()=>{editing=d;save()};
car.onblur=()=>{editing=null};
car.oninput=()=>{
 const value=car.value;
 const previous=editing||d;
 if(!editing)editing=previous;
 const preserve=!previous.model.trim()||identity(value)===identity(previous.model)||clean(value).startsWith(clean(previous.model)+' ')&&['byd','denza','zeekr','lynk'].includes(clean(previous.model));
 const existing=drafts.get(clean(value));
 if(existing&&existing!==previous){
   d=existing;
 }else if(preserve){
   d={...previous,model:value};
   drafts.delete(clean(previous.model));
 }else{
   d=drafts.get(clean(value))||{...fresh(),model:value};
 }
 issue.value=d.text;el("error").textContent="";draw();photos();
};
issue.oninput=()=>{d.text=issue.value;el("error").textContent=""};
el("all").onclick=el("clear").onclick=()=>{change("");car.focus()};
el("upload").onclick=()=>el("file").click();
el("file").onchange=e=>{
 const a=Array.from(e.target.files);e.target.value="";el("error").textContent="";
 for(const f of a){
   if(!f.type.startsWith("image/")||f.size>10485760||d.files.length>=5){el("error").textContent="Не добавлено фото. Проверьте тип, размер и количество файлов.";continue}
   if(!d.files.some(o=>o.name===f.name&&o.size===f.size&&o.lastModified===f.lastModified))d.files.push(f);
 }
 photos();
};
el("request").onsubmit=e=>{
 e.preventDefault();save();
 if(!d.model.trim()&&!el("tel").value.trim()&&!d.text.trim()&&!d.files.length&&!d.tasks.size){el("error").textContent="Для примера выберите задачу или укажите автомобиль.";car.focus();return}
 el("error").textContent="";
 el("result").textContent=[d.model,...Array.from(d.tasks,id=>tasks[id]),...Array.from(d.services,id=>offers.find(o=>o[0]===id)[1]),d.text,el("tel").value?"Телефон указан":"",d.files.length?"Фото · "+d.files.length:""].filter(Boolean).join("\n");
 el("summary").showModal();
};
el("edit").onclick=el("close").onclick=()=>el("summary").close();
draw();
