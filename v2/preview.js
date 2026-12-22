import {models,parseNeed,lookup,needsSide,catalogMatch} from "./lookup.mjs";
const locales = ["uk", "ru", "en"];
const index = locales.indexOf(document.documentElement.lang);
// Old shared preview links used a query instead of a language directory.
const requested = new URLSearchParams(location.search).get("lang");
if (locales.includes(requested) && requested!==locales[index]) {
  location.replace(requested==="uk"?"/v2/":"/v2/"+requested+"/");
}
const tr = (uk, ru, en) => [uk, ru, en][index];
const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const icon = name => `<svg aria-hidden="true" class="i"><use href="/v2/icons.svg#${name}"></use></svg>`;
const menu=$(".menu");
function toggleNav(open) {
  if(menu.getAttribute("aria-expanded")===String(open))return;
  $("#nav").classList.toggle("expanded",open);
  menu.setAttribute("aria-expanded",open);
  menu.innerHTML=icon(open?"X":"Menu");
}
function closeMenus(except) {
  all("header details").forEach(d=>{if(d!==except)d.open=false});
}
menu.onclick=()=>toggleNav(menu.getAttribute("aria-expanded")!=="true");
document.addEventListener("click",e=>{
  closeMenus(e.target.closest("header details"));
  if(e.composedPath().includes(menu))return;
  if(!e.target.closest("#nav") || e.target.closest("a, [data-ask]")) toggleNav(false);
  if(e.target.closest("header a")) closeMenus();
});
document.addEventListener("keydown",e=>{
  if(e.key==="Escape"){closeMenus(); toggleNav(false)}
});
all("[data-step]").forEach(btn=>btn.onclick=()=>{
  all("[data-step]").forEach(el=>el.setAttribute("aria-pressed",btn===el));
  $("#evidence").src=btn.dataset.src;
  $("#evidence").alt=btn.querySelector("strong").textContent;
});

const reviews=all("blockquote");
let current=0;
all(".switch button").forEach((button,i)=>button.onclick=()=>{
  current=(current+(i?1:-1)+reviews.length)%reviews.length;
  reviews.forEach((el,n)=>el.hidden=n!==current);
  $(".switch span").textContent=(current+1)+" / "+reviews.length;
});

const dock=$(".dock"), heroActions=$(".headline .actions"), last=$(".last");
function positionDock(){
  dock.hidden=heroActions.getBoundingClientRect().bottom>0 ||
    last.getBoundingClientRect().top<innerHeight;
}
addEventListener("scroll",positionDock,{passive:true});
addEventListener("resize",positionDock);
positionDock();

const dialog=$("#quote"), chats=$("#chats"), form=$("#quote form");
const photo=$("#photo"), part=$("#part"), reply=$("#reply"), need=$("#need");
const via=$("#via");
all("[data-chat]").forEach(btn=>btn.onclick=()=>chats.showModal());
all("dialog").forEach(modal=>{
  modal.querySelector(".close").onclick=()=>modal.close();
  modal.onclick=e=>{
    if(e.target!==modal)return;
    const box=modal.getBoundingClientRect();
    if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)modal.close();
  };
});

const car=$("#car"), position=$("#position"), suggestions=$("#suggestions");
const products=all("#suggestions a").map(el=>({...el.dataset,el}));
const status=products[0]?.el.querySelector(".available span").textContent;
const indicative=[
  /^(?:передн\S+ |front )?(?:фара|headlight)$/i,
  /^(?:передн\S+ |front )?(?:бампер|bumper)$/i,
  /^(?:амортизатор|shock absorber)$/i,
  /^(?:лобов\S+ (?:скло|стекло)|windscreen|windshield)$/i
];
function suggest() {
  const matches=lookup(need.value,products);
  const {car:detected,rest}=parseNeed(need.value);
  for(const {el} of products)el.hidden=true;
  for(const {item,kind} of matches){
    item.el.hidden=false;
    item.el.querySelector(".available span").textContent=kind==="cross"
      ? tr("Звірити за VIN","Сверить по VIN","Check VIN first") : status;
  }
  const hint=$("#identified");
  hint.hidden=matches.length>0 || !detected;
  if(!hint.hidden){
    hint.querySelector("span").textContent=detected;
    const examples=all("[data-kind=estimate]");
    const i=examples.findIndex(el=>el.dataset.car===detected);
    hint.querySelector("strong").textContent=i>=0 && indicative[i].test(rest)
      ? tr("Орієнтир","Ориентир","Estimate")+": "+examples[i].querySelector(".value").textContent.trim() : "";
  }
  suggestions.hidden=!matches.length && hint.hidden;
}

function modelOptions(){
  const menu=$("#model-options");
  const brand=Object.keys(models).find(name=>same(name,car.value.trim()));
  menu.replaceChildren();
  menu.hidden=!brand;
  if(!brand)return;
  for(const model of models[brand]){
    const option=document.createElement("button");
    option.type="button";
    option.textContent=model;
    option.onclick=()=>{
      car.value=brand+" "+model;
      car.dispatchEvent(new Event("input"));
      part.focus();
    };
    menu.append(option);
  }
}
let autoCar=false;
function clearVin(){
  $("#vin").value="";
  $("#vin").hidden=true;
  $("#show-vin").setAttribute("aria-expanded","false");
}
car.oninput=()=>{
  autoCar=false;
  clearVin();
  modelOptions();
};

const list=()=>need.value.split(",").map(x=>x.trim()).filter(Boolean);
const same=(a,b)=>a.toLowerCase()===b.toLowerCase();
function syncParts(value) {
  if(part.value!==value)part.value=value;
  if(need.value!==value)need.value=value;
  $("#side").hidden=!needsSide(value);
  if($("#side").hidden)position.value="";
  suggest();
  part.setCustomValidity("");
  const items=list();
  all(".point").forEach(btn=>btn.setAttribute("aria-pressed",items.some(x=>same(x,btn.dataset.name))));
}
need.oninput=()=>{
  position.value="";
  syncParts(need.value);
  const {car:detected}=parseNeed(need.value);
  if(detected && parseNeed(car.value).car!==detected){
    clearVin();
    car.value=detected;
    autoCar=true;
  }
};
part.oninput=()=>{position.value="";syncParts(part.value)};
all(".point").forEach(btn=>btn.onclick=()=>{
  const items=list(), name=btn.dataset.name;
  const i=items.findIndex(x=>same(x,name));
  if(i<0)items.push(name);
  else items.splice(i,1);
  const value=items.join(", ");
  if(value.length>need.maxLength){$(".dock [data-ask]").click();return}
  syncParts(value);
  need.scrollLeft=need.scrollWidth;
});

const contacts={};
let channel=0;
function setChannel(n) {
  contacts[channel]=reply.value;
  channel=n;
  reply.type=n===1?"text":n===4?"email":"tel";
  reply.placeholder=n===1?"@username":n===4?"name@example.com":"+380 00 000 00 00";
  reply.setAttribute("aria-label",via.value);
  reply.autocomplete=n===1?"off":reply.type;
  reply.value=contacts[n]||"";
  reply.setCustomValidity("");
}
setChannel(0);
via.onchange=()=>setChannel(via.selectedIndex);
// A price example is a separate request. Keep the visitor's own parts and photos.
let draft;
document.addEventListener("click",event=>{
  const btn=event.target.closest("[data-ask]");
  if(!btn)return;
  if(btn.dataset.name || btn.closest("#empty")){
    const photos=new DataTransfer();
    for(const file of photo.files)photos.items.add(file);
    draft={autoCar,side:position.value,car:$("#car").value,parts:need.value,vin:$("#vin").value,vinHidden:$("#vin").hidden,photos:photos.files};
    photo.value="";
    reflectPhoto();
    position.value="";
    syncParts(btn.dataset.name || $("#search").value);
    if(!btn.dataset.car){clearVin();car.value="";autoCar=false;}
  }
  if(btn.dataset.car){
    autoCar=false;
    if(btn.dataset.name||$("#car").value!==btn.dataset.car){
      clearVin();
    }
    $("#car").value=btn.dataset.car;
  }
  if(!btn.dataset.car && (autoCar||!car.value.trim())){
    const {car:detected,rest}=parseNeed(need.value);
    if(car.value!==detected)clearVin();
    car.value=detected;
    autoCar=!!detected;
    if(detected&&!rest){
      syncParts("");
      autoCar=false;
    }
  }
  modelOptions();
  if(!channel&&!reply.value)reply.value=$("#callback").value;
  dialog.showModal();
  dialog.scrollTop=0;
});
$("#show-vin").onclick=e=>{
  const vin=$("#vin");
  vin.hidden=!vin.hidden;
  e.currentTarget.setAttribute("aria-expanded",!vin.hidden);
  if(!vin.hidden)vin.focus();
  else vin.value="";
};
$(".attach").onclick=$(".upload").onclick=()=>photo.click();
function reflectPhoto(){
  part.setCustomValidity("");
  $(".selected").hidden=!photo.files.length;
  $(".selected span").textContent=Array.from(photo.files,f=>f.name).join(", ");
  const badge=$(".attach span");
  badge.hidden=!photo.files.length;
  badge.textContent=photo.files.length;
}
photo.onchange=reflectPhoto;
$(".selected button").onclick=()=>{photo.value="";reflectPhoto()};
reply.oninput=()=>reply.setCustomValidity("");
form.onsubmit=e=>{
  e.preventDefault();
  if(!parseNeed(part.value).rest&&!photo.files.length){
    part.setCustomValidity(tr("Вкажіть деталь або додайте фото","Укажите деталь или добавьте фото","Enter a part or attach a photo"));
  }
  const v=reply.value.trim();
  if((reply.type==="tel"&&!validPhone(v))||
     (channel===1&&!/^@?[a-zA-Z0-9_]{5,32}$/.test(v))){
    reply.setCustomValidity(channel===1?tr("Вкажіть @username","Укажите @username","Enter @username"):tr("Перевірте номер телефону","Проверьте номер телефона","Check the phone number"));
  }
  if(!form.reportValidity())return;
  $(".complete p").textContent=[$("#car").value,part.value||photo.files[0]?.name,position.value,via.value].filter(Boolean).join(" · ");
  form.hidden=true;
  $(".complete").hidden=false;
  $(".complete button").focus();
};
$(".complete button").onclick=()=>dialog.close();
dialog.onclose=()=>{
  if(form.hidden){
    autoCar=false;
    form.reset();clearVin();if(!draft)$("#fast").reset();
    for(const key of Object.keys(contacts))delete contacts[key];
    reply.value="";setChannel(0);reflectPhoto();syncParts("");
    $(".complete").hidden=true;form.hidden=false;
  }
  if(draft){
    $("#car").value=draft.car;
    $("#vin").value=draft.vin;
    $("#vin").hidden=draft.vinHidden;
    $("#show-vin").setAttribute("aria-expanded",!draft.vinHidden);
    photo.files=draft.photos;
    reflectPhoto();
    syncParts(draft.parts);
    autoCar=draft.autoCar;
    position.value=draft.side;
    draft=null;
  }
};

const validPhone=value=>/^\+?\d{7,15}$/.test(value.replace(/[\s()-]/g,""));
const callback=$("#callback");
callback.oninput=()=>callback.setCustomValidity("");
$("#fast").onsubmit=event=>{
  event.preventDefault();
  if(!validPhone(callback.value)){
    callback.setCustomValidity(tr("Перевірте номер телефону","Проверьте номер телефона","Check the phone number"));
    callback.reportValidity();
    return;
  }
  $(".complete p").textContent=[need.value,photo.files[0]?.name,callback.value].filter(Boolean).join(" · ");
  form.hidden=true;
  $(".complete").hidden=false;
  dialog.showModal();
  $(".complete button").focus();
};
all("[data-topic]").forEach(btn=>btn.onclick=()=>$("#topic"+btn.dataset.topic).showModal());

const rows=all(".part");
const search=$("#search"),brand=$("#brand"),model=$("#model"),category=$("#category");
const tabs=all("[data-filter]");
let kind="";
const more=$("#more"),reset=$("#reset");
let limit=7;
function populateModels(){
  model.length=1;
  const cars=rows.filter(el=>!brand.value||brand.value===el.dataset.brand).map(el=>el.dataset.car);
  for(const car of [...new Set(cars)].sort()){
    const label=brand.value?car.slice(brand.value.length+1):car;
    model.add(new Option(label,car));
  }
}
function filterCatalog(){
  const matches=rows.filter(({dataset:d})=>
    (!brand.value||brand.value===d.brand) && (!model.value||model.value===d.car) &&
    (!category.value||category.value===d.category) &&
    (!kind || d.kind===kind) &&
    catalogMatch(search.value,d));
  const visible=new Set(matches.slice(0,limit));
  rows.forEach(el=>el.hidden=!visible.has(el));
  $("#empty").hidden=matches.length>0;
  const ask=$("#empty button");
  ask.dataset.car=model.value||brand.value;
  $("#total").textContent=tr("Знайдено: ","Найдено: ","Found: ")+matches.length;
  more.hidden=matches.length<=limit;
  more.querySelector("span").textContent=Math.min(8,Math.max(0,matches.length-limit));
  tabs.forEach(el=>el.setAttribute("aria-pressed",el.dataset.filter===kind));
  $(".legend p").hidden=!!kind;
  reset.hidden=!kind && ![search,brand,model,category].some(el=>el.value);
}
populateModels();
filterCatalog();
const pastTab=$('[data-filter=past]');
pastTab.hidden=true;
async function loadPastPrices(){
  const response=await fetch("/api/parts-catalog",{cache:"no-store",credentials:"omit"});
  if(!response.ok)throw Error("Catalog unavailable");
  const {items}=await response.json();
  if(!items.length)return;
  const brands=new Map([...brand.options].map(option=>[option.value.toLowerCase(),option.value]));
  const fragment=document.createDocumentFragment();
  const added=[];
  for(const item of items){
    const el=$("#catalog-part").content.firstElementChild.cloneNode(true);
    const make=brands.get(item.brand.toLowerCase())||item.brand;
    brands.set(make.toLowerCase(),make);
    const car=make+" "+item.model;
    Object.assign(el.dataset,{car,brand:make,model:item.model,category:item.category,
      name:item.names[index],terms:item.names.join(" ")});
    el.querySelector(".description .model").textContent=car;
    el.querySelector("strong").textContent=item.names[index];
    el.querySelector(".value").textContent=item.uah.toLocaleString("uk-UA",{minimumFractionDigits:item.uah%1?2:0,maximumFractionDigits:2})+(index===2?" UAH":" грн");
    added.push(el);
    fragment.append(el);
  }
  $(".parts").append(fragment);
  rows.push(...added);
  const selectedBrand=brand.value, selectedModel=model.value;
  brand.length=1;
  for(const make of [...brands.values()].filter(Boolean).sort())brand.add(new Option(make,make));
  brand.value=selectedBrand;
  populateModels();
  model.value=selectedModel;
  pastTab.hidden=false;
  pastTab.querySelector("span").textContent=added.length;
  $('[data-filter=""] span').textContent=rows.length;
  filterCatalog();
}
loadPastPrices().catch(()=>{$("#price-error").hidden=false});
tabs.forEach(btn=>btn.onclick=()=>{
  kind=btn.dataset.filter;
  limit=7;
  filterCatalog();
});
$(".shortcuts a").onclick=()=>{
  if(!need.value.trim())return;
  search.value=need.value.slice(0,search.maxLength);
  brand.value=kind=category.value="";
  populateModels();
  limit=7;
  filterCatalog();
};
for(const el of [search,brand,model,category]){
  el.addEventListener(el===search?"input":"change",()=>{
    if(el===brand)populateModels();
    if(el===model && model.value && !brand.value){
      const selected=model.value;
      brand.value=rows.find(el=>el.dataset.car===selected).dataset.brand;
      populateModels();
      model.value=selected;
    }
    limit=7;
    filterCatalog();
  });
}
more.onclick=()=>{
  const next=all(".part:not([hidden])").length;
  limit+=8;
  filterCatalog();
  all(".part:not([hidden])")[next]?.focus({preventScroll:true});
};
reset.onclick=()=>{
  search.value=brand.value=kind=category.value="";
  populateModels();
  limit=7;
  filterCatalog();
  search.focus();
};
