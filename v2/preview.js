"use strict";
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

const dialog=$("#quote"), chats=$("#chats"), form=$("form");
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

const list=()=>need.value.split(",").map(x=>x.trim()).filter(Boolean);
const same=(a,b)=>a.toLowerCase()===b.toLowerCase();
function syncParts(value) {
  need.value=part.value=value;
  part.setCustomValidity("");
  const items=list();
  all(".point").forEach(btn=>btn.setAttribute("aria-pressed",items.some(x=>same(x,btn.dataset.name))));
}
need.oninput=()=>syncParts(need.value);
part.oninput=()=>syncParts(part.value);
need.onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing) $(".headline [data-ask]").click()};
all(".point").forEach(btn=>btn.onclick=()=>{
  const items=list(), name=btn.dataset.name;
  const i=items.findIndex(x=>same(x,name));
  if(i<0)items.push(name);
  else items.splice(i,1);
  const value=items.join(", ");
  if(value.length>need.maxLength){$(".headline [data-ask]").click();return}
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
all("[data-ask]").forEach(btn=>btn.onclick=()=>{
  if(btn.dataset.name){
    const photos=new DataTransfer();
    for(const file of photo.files)photos.items.add(file);
    draft={car:$("#car").value,parts:need.value,vin:$("#vin").value,vinHidden:$("#vin").hidden,photos:photos.files};
    photo.value="";
    reflectPhoto();
    syncParts(btn.dataset.name);
  }
  if(btn.dataset.car){
    if(btn.dataset.name||$("#car").value!==btn.dataset.car){
      $("#vin").value="";
      $("#vin").hidden=true;
      $("#show-vin").setAttribute("aria-expanded","false");
    }
    $("#car").value=btn.dataset.car;
  }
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
  if(!part.value.trim()&&!photo.files.length){
    part.setCustomValidity(tr("Вкажіть деталь або додайте фото","Укажите деталь или добавьте фото","Enter a part or attach a photo"));
  }
  const v=reply.value.trim();
  if((reply.type==="tel"&&!/^\+?\d{7,15}$/.test(v.replace(/[\s()-]/g,"")))||
     (channel===1&&!/^@?[a-zA-Z0-9_]{5,32}$/.test(v))){
    reply.setCustomValidity(channel===1?tr("Вкажіть @username","Укажите @username","Enter @username"):tr("Перевірте номер телефону","Проверьте номер телефона","Check the phone number"));
  }
  if(!form.reportValidity())return;
  $(".complete p").textContent=[$("#car").value,part.value||photo.files[0]?.name,via.value].join(" · ");
  form.hidden=true;
  $(".complete").hidden=false;
  $(".complete button").focus();
};
$(".complete button").onclick=()=>dialog.close();
dialog.onclose=()=>{
  if(form.hidden){
    form.reset();$("#vin").hidden=true;$("#show-vin").setAttribute("aria-expanded","false");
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
    draft=null;
  }
};
