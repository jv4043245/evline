const $=id=>document.getElementById(id);
const labels={all:'Усі',mentioned:'Є в листуванні',listed:'На сайті · з історії',duplicate:'Повтор',review:'Перевірити',visible:'На сайті',waiting:'Очікуємо',draft:'Чернетка',refresh:'Оновити ціну',hidden:'Приховано'};
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
let rows=[];
async function api(body){
 const res=await fetch('/api/admin/order-catalog',{method:body?'POST':'GET',headers:{authorization:'Bearer '+localStorage.getItem('evline_admin_token'),'content-type':'application/json'},body:body?JSON.stringify(body):undefined});
 if(!res.ok)throw Error(res.status===401?'Увійдіть в адмінку':(await res.json()).error||'Спробуйте ще раз');
 return res.json();
}
async function load(){
 try{
 const data=await api();rows=data.rows;
 $('status').textContent=data.fx?'Продаж USD · '+data.fx.usd+' грн · '+data.fx.date+' · '+data.fx.source:'Курс недоступний. Ціни призупинено.';
 const f=$('filter'),v=f.value;
 f.innerHTML=Object.entries(labels).map(([k,l])=>`<option value="${k}">${l} · ${rows.filter(x=>k==='all'||x.state===k||(k==='mentioned'&&x.mentioned)).length}</option>`).join('');
 f.value=v||'all';render();
 }catch(e){$('status').textContent=e.message}
}
function render(){
 $('cards').innerHTML=rows.filter(x=>($('filter').value==='all'||x.state===$('filter').value||($('filter').value==='mentioned'&&x.mentioned))&&[x.car,x.number,x.title,x.sku].join(' ').toLowerCase().includes($('search').value.toLowerCase())).map(x=>`<article>
 ${x.mentioned?'<b>Артикул є у відповіді постачальника</b>':''}
 <small>${esc(x.number)} · ${labels[x.state]} · ${esc(x.quoted.slice(0,10))}</small>
 <b>${esc(x.car)} · ${esc(x.title)}</b>${esc(x.sku||'Без артикула')} ${esc(x.variant)}
 <p>${x.reviewed?'Звірено за артикулом · ':''}${x.cost?esc(x.qty)+' × '+esc(x.cost)+' '+esc(x.currency):'Потрібна ціна за одиницю'} · ${x.source==='double'?'×2':x.source==='order'?'Ціна замовлення':'Ціна менеджера'}</p>
 ${x.state==='listed'&&!x.priceChecked?'<b>На сайті · ціна за запитом</b>':''}
 <strong>${x.pair?'$'+x.pair.usd+' / '+x.pair.uah+' грн + доставка':'Ціну уточнити'}</strong>
 <details><summary>Ціна та показ на сайті</summary>
 <form data-id="${esc(x.id)}">${['car','title','sku'].map((k,i)=>`<label>${['Авто','Назва для сайту','Артикул'][i]}<input name="${k}" maxlength="100" value="${esc(x.edit[k]||'')}" placeholder="${esc(x[k])}"></label>`).join('')}
 <label>Ціна клієнту за одиницю без доставки<input type="number" placeholder="Авто" name="price" value="${x.edit.price||''}" step=".01" min="0"></label>
 <select name="cc" aria-label="Валюта"><option>USD</option><option ${x.edit.cc==='UAH'?'selected':''}>UAH</option></select>
 <label><input type="checkbox" name="checked" ${x.edit.checked?'checked':''}> Перевірив назву, стан, ціну постачальника та відсутність контактів</label>
 <label><input type="checkbox" name="hide" ${x.edit.hide?'checked':''}> Приховати з сайту</label>
 <label><input type="checkbox" name="confirmed"> Ціну перевірено сьогодні</label><label><input type="checkbox" name="contact"> Клієнт на зв’язку</label>
 <button>Зберегти</button><output></output></form></details></article>`).join('')||'Немає позицій';
}
$('search').oninput=render;$('filter').onchange=render;
$('cards').onsubmit=async e=>{
 e.preventDefault();const f=e.target,p=Object.fromEntries(new FormData(f));
 try{await api({...p,id:f.dataset.id,price:Number(p.price)});await load()}catch(err){f.querySelector('output').textContent=err.message}
};
load();

const upload=$('vocabulary');
upload.onchange=async()=>{
 const file=upload.files[0],apply=$('apply-products');
 apply.disabled=true;
 if(!file)return;
 if(file.size>60000){$('checks').textContent='Файл завеликий';return}
 try{
  const text=await file.text();
  const preview=await api({checkParts:text});
  if(upload.files[0]!==file)return;
  $('checks').textContent='Рядків у файлі — '+preview.count+'. Знайдено у замовленнях — '+preview.matched+'.';
  apply.disabled=!preview.matched;
  apply.onclick=async()=>{
    apply.disabled=true;
    try{
      const result=await api({addParts:text});
      $('checks').textContent='Збережено артикулів — '+result.count;
      await load();
    }catch(err){$('checks').textContent=err.message}
  };
 }catch(err){$('checks').textContent=err.message}
};
