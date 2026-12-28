// Local preview: drafts and selected files stay in memory. No lead submission.
import {lookup} from "./lookup.mjs";
const one=(s,root=document)=>root.querySelector(s);
const all=(s,root=document)=>Array.from(root.querySelectorAll(s));
const language=one(".langs");
document.addEventListener("click",e=>{if(!language.contains(e.target)) language.open=false});
document.addEventListener("keydown",e=>{if(e.key==="Escape" && language.open){language.open=false;one("summary",language).focus()}});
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
 for(const btn of all(".switch button"))btn.setAttribute("aria-pressed",String(btn.dataset.mode===mode));
 for(const box of all(".fast .request"))box.hidden=box.id!=="request-"+mode;
}
for(const btn of all(".switch button"))btn.onclick=()=>switchMode(btn.dataset.mode);
const refNote={uk:"Номер для звірки. Потрібна перевірка за VIN.",ru:"Номер для сверки. Нужна проверка по VIN.",en:"Reference only. Check the VIN for fitment."};
for(const form of all("form")){
 const box=form.closest(".request"),done=one(".done",box),err=one(".error",form);
 const tel=one("[type=tel]",form),area=one("textarea",form),input=one("[type=file]",form);
 const fileError=one(".fileError",form),files=one(".files",form),match=one(".match",form);
 const items=all(".inventory .product");
 let pending=[],seed=area.value,lastBrand="";
 if(match&&items.length)area.addEventListener("input",()=>{
   match.replaceChildren();
   const rows=items.map(card=>({...card.dataset,card}));
   for(const {item,kind} of lookup(area.value,rows)){
     const copy=item.card.cloneNode(true);
     copy.hidden=false;copy.target="_blank";copy.rel="noopener noreferrer";
     if(kind!=="sku"){
       const hint=document.createElement("small");
       hint.textContent=refNote[document.documentElement.lang];
       one("div",copy).append(hint);
     }
     match.append(copy)
   }
 });
 function edit(){form.hidden=false;done.hidden=true}
 one("[data-edit]",box).onclick=()=>{edit();area.focus()};
 function paint(){
  files.replaceChildren();
  pending.forEach((file,j)=>{
   let b=document.createElement("button");b.type="button";b.textContent="×  "+file.name;
   b.onclick=()=>{pending.splice(j,1);paint();fileError.textContent="";one("[data-file]",form).focus()};files.append(b)
  });
 }
 one("[data-file]",form).onclick=()=>input.click();
 input.onchange=()=>{
   const next=[...pending,...input.files];input.value="";
   if(next.length>5||next.some(f=>f.size>10*1024*1024)){fileError.textContent=err.dataset.many;return}
   fileError.textContent="";pending=next;paint()
 };
 tel.oninput=()=>{err.textContent="";tel.removeAttribute("aria-invalid")};
 form.onsubmit=e=>{
  e.preventDefault();
  const digits=tel.value.replace(/[ ().-]/g,"");
  if(!/^(0\d{9}|380\d{9}|\+380\d{9}|\+(?!380)[1-9]\d{7,14})$/.test(digits)){
    err.textContent=err.dataset.phone;tel.setAttribute("aria-invalid","true");tel.focus();return
  }
  err.textContent="";form.hidden=true;done.hidden=false;done.focus()
 };
 if(form.dataset.mode==="parts"||!one(".fast")){
  for(const btn of all("[data-fill]"))btn.onclick=()=>{
   switchMode(form.dataset.mode);edit();
   let next=btn.dataset.fill;
   if(btn.closest(".strip")){
    if(lastBrand && area.value.trim()===lastBrand)area.value="";
    lastBrand=next;
   }
   if(next&&!area.value.toLowerCase().includes(next.toLowerCase())){
     const current=area.value.trimEnd();
     area.value=current+(current?(current===seed.trimEnd()&&current.endsWith("—")?" ":"\n"):"")+next+" ";
     area.dispatchEvent(new Event("input"));
   }
   box.scrollIntoView({block:"center"});area.focus({preventScroll:true});area.setSelectionRange(area.value.length,area.value.length)
  };
 }
}
if(new URLSearchParams(location.search).get("task")==="module") one('[data-task="1"]')?.click();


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
