(()=>{
 const header=document.getElementById('ev3-header');
 if(!header)return;
 const drawers=[...header.querySelectorAll('details')];
 document.addEventListener('click',e=>{
  for(const el of drawers)if(!el.contains(e.target)||e.target.closest('a'))el.open=false;
 });
 document.addEventListener('keydown',e=>{
  if(e.key!=='Escape')return;
  for(const el of drawers)if(el.open){el.open=false;el.querySelector('summary').focus()}
 });
})();
