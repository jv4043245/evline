import { icon } from './documents/icons.js';

const categories={body:'Кузов',light:'Оптика',glass:'Скло',chassis:'Ходова та гальма',other:'Інше'};
const money=amount=>amount.toLocaleString('uk-UA',{minimumFractionDigits:amount%1?2:0,maximumFractionDigits:2});
const blank={title:'',price:'',category:'other',published:false,ru:'',en:''};

export async function openCatalog(order,api) {
  if(document.querySelector('.order-catalog'))return;
  const url='/api/admin/orders/'+encodeURIComponent(order.id)+'/catalog';
  const dialog=document.createElement('dialog');
  dialog.className='order-catalog';
  dialog.setAttribute('aria-labelledby','catalog-heading');
  dialog.innerHTML=`<form method="dialog">
    <header><div><h2 id="catalog-heading">Каталог EVLine</h2><p></p></div>
      <button class="admin-btn" type="button" data-back>${icon('ArrowLeft')}Назад</button></header>
    <div class="oc-body">
      <div class="oc-vehicle" hidden>
        <label>Марка<input name="brand" maxlength="36" placeholder="BYD"></label>
        <label>Модель<input name="model" maxlength="55" placeholder="Song Plus"></label>
      </div>
      <div class="oc-list"></div>
      <button class="admin-btn" type="button" data-add hidden>${icon('Plus')}Додати позицію</button>
      <div class="oc-preview" hidden><strong>На сайті · EVLine 2.0</strong><div></div></div>
    </div>
    <footer><div><p role="status">Завантаження…</p><p role="alert"></p></div>
      <button class="admin-btn admin-btn--primary" type="submit" disabled>${icon('Save')}Зберегти</button>
    </footer>
  </form>`;
  const find=s=>dialog.querySelector(s);
  const form=find('form'), list=find('.oc-list'), preview=find('.oc-preview');
  const status=find('[role=status]'), error=find('[role=alert]'), save=find('[type=submit]');
  const brand=form.elements.brand, model=form.elements.model;
  find('header p').textContent=[order.order_number,order.car].filter(Boolean).join(' · ');
  let revision,dirty=false,busy=false;
  const guard=e=>{if(dirty||busy){e.preventDefault();e.returnValue=''}};
  window.addEventListener('beforeunload',guard);
  dialog.onclose=()=>{window.removeEventListener('beforeunload',guard);dialog.remove()};
  const canClose=()=>!busy&&(!dirty||confirm('Вийти без збереження змін каталогу?'));
  dialog.onkeydown=e=>{if(e.key==='Escape')e.stopPropagation()};
  dialog.oncancel=e=>{if(!canClose())e.preventDefault()};
  find('[data-back]').onclick=()=>{if(canClose())dialog.close()};
  document.body.append(dialog);
  dialog.showModal();

  function values(){
    return {revision,brand:brand.value.trim(),model:model.value.trim(),
      items:[...list.children].map(el=>{
        const item={};
        for(const input of el.querySelectorAll('input,select')){
          item[input.name]=input.type==='checkbox'?input.checked:input.value.trim();
        }
        return item;
      })};
  }
  function update(){
    const data=values(),visible=data.items.filter(item=>item.published);
    brand.required=model.required=visible.length>0;
    preview.hidden=!visible.length;
    const output=preview.querySelector('div');
    output.replaceChildren();
    for(const item of visible){
      const line=document.createElement('p');
      const price=Number(item.price.replace(',','.'));
      line.textContent=[data.brand,data.model,item.title,'·',price>0?money(price)+' грн':'Вкажіть ціну'].join(' ');
      output.append(line);
    }
    status.textContent='На сайті: '+visible.length+' з '+data.items.length;
    error.textContent='';
    save.disabled=busy||!dirty;
  }
  function changed(){dirty=true;update()}
  function add(item){
    const el=document.createElement('div');
    el.className='oc-item';
    el.innerHTML=`<label class="oc-title">Назва запчастини<input name="title" required maxlength="140" placeholder="Передня фара"></label>
      <label>Категорія<select name="category">${Object.entries(categories).map(([key,name])=>`<option value="${key}">${name}</option>`).join('')}</select></label>
      <label>Ціна за од., грн<input name="price" inputmode="decimal" maxlength="11" placeholder="0,00"></label>
      <label class="oc-toggle"><input type="checkbox" name="published">На сайт</label>
      <button type="button" class="admin-btn" title="Прибрати з переліку каталогу" aria-label="Прибрати з переліку каталогу">${icon('Trash2')}</button>
      <details><summary>Переклади</summary><div class="oc-vehicle">
        <label>Назва російською<input name="ru" maxlength="140"></label>
        <label>Назва англійською<input name="en" maxlength="140"></label>
      </div></details>`;
    for(const field of el.querySelectorAll('input,select')){
      if(field.type==='checkbox')field.checked=item.published;
      else field.value=item[field.name]||'';
    }
    el.querySelector('button').onclick=()=>{
      if(el.querySelector('[name=title]').value&&!confirm('Прибрати позицію з каталогу? Замовлення та рахунок не зміняться.'))return;
      el.remove();changed();
    };
    list.append(el);
    return el;
  }
  find('[data-add]').onclick=()=>{add(blank).querySelector('input').focus();changed()};
  form.oninput=changed;
  form.onchange=changed;
  form.onsubmit=async event=>{
    event.preventDefault();
    if(!dirty||busy||revision==null)return;
    const data=values();
    const selected=data.items.filter(item=>item.published);
    const summary=selected.map(item=>[item.title,item.ru,item.en].filter(Boolean).join(' / ')+' · '+item.price+' грн');
    if(selected.length&&!confirm('На сайт: '+data.brand+' '+data.model+'\n'+summary.join('\n')+'\n\nПеревірте ціни та відсутність особистих даних. Опублікувати?'))return;
    busy=true;save.disabled=true;
    find('.oc-body').inert=true;
    status.textContent='Збереження…';error.textContent='';
    try{
      const result=await api(url,{method:'PUT',body:JSON.stringify(data)});
      if(result.revision!==revision+1)throw Error('Не вдалося підтвердити збереження.');
      revision=result.revision;
      dirty=false;
      status.textContent='Збережено · На сайті: '+selected.length;
    }catch(e){status.textContent='';error.textContent=e.message}
    finally{busy=false;find('.oc-body').inert=false;save.disabled=!dirty}
  };
  try{
    const data=await api(url);
    if(!dialog.isConnected)return;
    revision=data.revision;
    brand.value=data.brand;model.value=data.model;
    find('.oc-vehicle').hidden=find('[data-add]').hidden=false;
    data.items.forEach(add);
    if(!data.items.length&&!revision)add(blank);
    update();
  }catch(e){status.textContent='';error.textContent=e.message}
}
