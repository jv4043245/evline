// Static experiment. The original form owns the text, files and local preview.
function attach(){
 const dialog=document.querySelector('#impact');
 if(!dialog||dialog.dataset.bound)return;
 dialog.dataset.bound="1";
 const open=document.querySelector('[data-map]'),area=document.querySelector('form[data-mode="parts"] textarea');
 const get=s=>dialog.querySelector(s), all=s=>Array.from(dialog.querySelectorAll(s));
 const save=get('#saveParts'),warning=get('[role=alert]'),inputs=all('input');
 const key=s=>s.toLowerCase().trim().replace(/ё/g,'е').replace(/\s+/g,' ');
 const lines=()=>area.value.split('\n');
 let prior=new Set(),active=0;
 function zone(n){
   active=n;
   all('[data-zone]').forEach((btn,i)=>btn.setAttribute('aria-pressed',i===n));
   all('[data-group]').forEach((panel,i)=>panel.hidden=i!==n);
   all('[data-glow]').forEach((g,i)=>g.classList.toggle('on',i===n));
   get('.damage').scrollTop=0;
 }
 function sync(){
   const count=inputs.filter(i=>i.checked).length;
   save.disabled=!count&&!prior.size;
   save.textContent=(prior.size?'Обновить запрос':'Добавить в запрос')+(count?' · '+count:'');
   all('[data-group]').forEach((p,i)=>all('[data-zone]')[i].toggleAttribute('data-picked',!!p.querySelector(':checked')));
   warning.textContent='';
 }
 open.onclick=()=>{
   const known=new Set(lines().map(key));
   prior=new Set(inputs.filter(i=>known.has(key(i.value))));
   inputs.forEach(i=>i.checked=prior.has(i));
   sync();zone(active);dialog.showModal();
 };
 all('[data-zone]').forEach((btn,i)=>btn.onclick=()=>zone(i));
 dialog.onchange=sync;
 function apply(type){
   const removed=new Set([...prior].filter(i=>!i.checked).map(i=>key(i.value)));
   const next=lines().filter(s=>!removed.has(key(s))).join('\n').trimEnd();
   const extra=inputs.filter(i=>i.checked&&!prior.has(i)).map(i=>i.value);
   const result=[next,...extra].filter(Boolean).join('\n');
   if(result.length>area.maxLength){warning.textContent='Список не помещается. Сократите текст или приложите файл.';return}
   area.value=result+(result&&type&&result.length<area.maxLength?'\n':'');
   dialog.close();area.dispatchEvent(new Event('input',{bubbles:true}));
   area.setSelectionRange(area.value.length,area.value.length);
   if(type)area.focus();
   else area.scrollIntoView({block:'center'});
 }
 save.onclick=()=>apply(false);
 get('#typePart').onclick=()=>apply(true);
}
new MutationObserver(attach).observe(document.documentElement,{childList:true});
attach();
window.addEventListener('load',()=>{if(location.hash==='#map')document.querySelector('[data-map]')?.click()},{once:true});
