(()=>{
  const box=document.querySelector('#gallery');
  const thumbs=[...document.querySelectorAll('#proof [data-photo]')];
  if(!box||!thumbs.length)return;
  const img=box.querySelector('img'),caption=box.querySelector('[aria-live]');
  let current=0,start;
  function show(n){
    current=(n+thumbs.length)%thumbs.length;
    const thumb=thumbs[current].querySelector('img');
    img.src=thumb.src.replace('/thumbs/','/');
    img.alt=thumb.alt;
    caption.textContent=(current+1)+' / '+thumbs.length+' · '+thumb.alt;
  }
  thumbs.forEach((b,i)=>b.onclick=()=>{show(i);box.showModal()});
  box.querySelector('.close').onclick=()=>box.close();
  box.querySelector('#prev').onclick=()=>show(current-1);
  box.querySelector('#next').onclick=()=>show(current+1);
  box.onclick=e=>{if(e.target===box)box.close()};
  box.onkeydown=e=>{
    if(e.key==='ArrowRight')show(current+1);
    if(e.key==='ArrowLeft')show(current-1);
  };
  box.ontouchstart=e=>{start=e.touches.length===1?e.touches[0]:null};
  box.ontouchcancel=()=>{start=null};
  box.ontouchend=e=>{
    if(!start||window.visualViewport?.scale>1)return;
    const p=e.changedTouches[0],dx=p.clientX-start.clientX;
    if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(p.clientY-start.clientY))show(current+(dx<0?1:-1));
    start=null;
  };
  const quote=document.querySelector('.closing a[href="#ask"]');
  if(quote)document.querySelectorAll('#orderPhoto,#proof a[href="#ask"]').forEach(b=>b.onclick=e=>{
    e.preventDefault();
    if(box.open)box.close();
    quote.click();
  });
  else box.querySelector('#orderPhoto').onclick=()=>{box.close();location.hash='ask'};
})();
