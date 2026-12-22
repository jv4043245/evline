import {parseNeed,lookup,catalogMatch} from "./lookup.mjs";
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
  dock.hidden=!!document.activeElement?.matches("input,textarea,select") || heroActions.getBoundingClientRect().bottom>0 ||
    last.getBoundingClientRect().top<innerHeight;
}
addEventListener("scroll",positionDock,{passive:true});
addEventListener("resize",positionDock);
addEventListener("focusin",positionDock);
addEventListener("focusout",()=>requestAnimationFrame(positionDock));
positionDock();

const dialog=$("#quote"), chats=$("#chats"), photo=$("#photo"), need=$("#need");
all("[data-chat]").forEach(btn=>btn.onclick=()=>chats.showModal());
all("dialog").forEach(modal=>{
  modal.querySelector(".close").onclick=()=>modal.close();
  modal.onclick=e=>{
    if(e.target!==modal)return;
    const box=modal.getBoundingClientRect();
    if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)modal.close();
  };
});

const gallery=$("#gallery"), slides=all("#gallery .slides img");
let shot=0;
function showShot(number){
  shot=(number+slides.length)%slides.length;
  slides.forEach((img,i)=>{
    if(i===shot && !img.hasAttribute("src"))img.src=img.dataset.src;
    img.hidden=i!==shot;
  });
  $(".gallery-bar strong").textContent=slides[shot].alt;
  $(".gallery-bar span").textContent=(shot+1)+" / "+slides.length;
}
all("[data-shot]").forEach(btn=>btn.onclick=()=>{
  showShot(Number(btn.dataset.shot));
  gallery.showModal();
});
$("#prev-photo").onclick=()=>showShot(shot-1);
$("#next-photo").onclick=()=>showShot(shot+1);
gallery.addEventListener("keydown",e=>{
  if(e.key==="ArrowRight")showShot(shot+1);
  if(e.key==="ArrowLeft")showShot(shot-1);
});
let startX;
gallery.addEventListener("touchstart",e=>{startX=e.touches.length===1?e.touches[0].clientX:null},{passive:true});
gallery.addEventListener("touchend",e=>{
  if(startX==null)return;
  const dx=e.changedTouches[0].clientX-startX;
  if(Math.abs(dx)>55)showShot(shot+(dx<0?1:-1));
  startX=null;
},{passive:true});

const suggestions=$("#suggestions");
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
    hint.querySelector("span").textContent=tr("Авто","Авто","Car")+" · "+detected;
    const examples=all("[data-kind=estimate]");
    const i=examples.findIndex(el=>el.dataset.car===detected);
    hint.querySelector("strong").textContent=i>=0 && indicative[i].test(rest)
      ? tr("Орієнтир","Ориентир","Estimate")+": "+examples[i].querySelector(".value").textContent.trim() : "";
  }
  suggestions.hidden=!matches.length && hint.hidden;
}

const files=[];
function resizeNeed(){
  need.style.height="auto";
  need.style.height=Math.min(180,need.scrollHeight)+"px";
}
need.addEventListener("input",()=>{resizeNeed();suggest()});
function showRequest(text="",addDetails=false){
  let value=need.value.trim();
  const clean=s=>s.replace(/\s+/g," ").toLowerCase();
  if(text && !clean(value).includes(clean(text))){
    const combined=[value,text].filter(Boolean).join("\n");
    if(combined.length<=need.maxLength)need.value=combined;
  }
  resizeNeed();
  suggest();
  const next=(need.value.trim() || files.length) && !addDetails ? callback : need;
  next.focus({preventScroll:true});
  $("#fast").scrollIntoView({block:"center"});
}
function showFiles(){
  const host=$("#attachments");
  host.replaceChildren();
  files.forEach((file,i)=>{
    const button=document.createElement("button");
    button.type="button";
    button.innerHTML=icon("X");
    button.prepend(document.createTextNode(file.name));
    button.setAttribute("aria-label",tr("Видалити","Удалить","Remove")+" "+file.name);
    button.onclick=()=>{files.splice(i,1);showFiles();$(".attach").focus({preventScroll:true})};
    host.append(button);
  });
}
$(".attach").onclick=()=>{damage=false;photo.click()};
let damage=false;
$("#damage").onclick=()=>{damage=true;photo.click()};
photo.addEventListener("cancel",()=>damage=false);
photo.onchange=()=>{
  for(const f of photo.files){
    if(!files.some(a=>a.name===f.name && a.size===f.size && a.lastModified===f.lastModified))files.push(f);
  }
  photo.value="";
  showFiles();
  if(damage && files.length)showRequest(tr("Після ДТП","После ДТП","Collision damage"));
  damage=false;
};
document.addEventListener("click",e=>{
  const btn=e.target.closest("[data-ask]");
  if(!btn)return;
  const {car="",name=""}=btn.dataset;
  const query=btn.closest("#empty")?search.value.trim():"";
  const make=query && query.toLowerCase().includes(car.toLowerCase())?"":car;
  const text=[make,query||name].filter(Boolean).join(" ");
  showRequest(text,btn.closest(".brandlist")!==null);
});
$(".complete button").onclick=()=>dialog.close();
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
  $(".complete p").textContent=[need.value,...files.map(f=>f.name),callback.value].filter(Boolean).join(" · ");
  dialog.showModal();
  $(".complete button").focus();
};
const rows=all(".part");
const search=$("#search"),brand=$("#brand"),model=$("#model"),category=$("#category");
const refine=$("#refine");
refine.onclick=()=>refine.setAttribute("aria-expanded",refine.getAttribute("aria-expanded")!=="true");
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
  const active=[brand,model,category].filter(el=>el.value).length;
  refine.querySelector("span").textContent=active?String(active):"";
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
  $(".legend p").hidden=kind==="stock";
  reset.hidden=!kind && ![search,brand,model,category].some(el=>el.value);
}
populateModels();
filterCatalog();
const pastTab=$('[data-filter=past]');
pastTab.hidden=true;
tabs.forEach(btn=>btn.onclick=()=>{
  kind=btn.dataset.filter;
  limit=7;
  filterCatalog();
});
all('a[href="#prices"]').forEach(link=>link.onclick=()=>{
  search.value=need.value.trim().replace(/\s+/g," ").slice(0,search.maxLength);
  brand.value=kind=category.value="";
  populateModels();
  limit=7;
  filterCatalog();
});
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
