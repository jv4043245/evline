import {panel,escapeText as esc} from '../client-reply.js?v=1';

export function newRequest({api,suppliers,order,done}){
  const d=panel(order?'Добавить деталь к заказу '+(order.order_number||order.public_number):'Новая заявка');
  const q=s=>d.querySelector(s);
  q('.pt-body').innerHTML=`<form data-new-part>
    <div data-fields>
      <label>Поставщик<select required name="supplier_name">
      ${suppliers.length>1?'<option value="">Выберите поставщика</option>':''}
      ${suppliers.map(s=>`<option value="${esc(s.display_name)}">${esc(s.display_name)}</option>`).join('')}</select></label>
      <label>Деталь<input required name="item_name" maxlength="180" placeholder="Правая передняя фара"></label>
      <div class="pt-row"><label>Автомобиль<input name="car" maxlength="80" placeholder="BYD Yuan UP" value="${esc(order?.car)}"></label>
      <label>Кол-во<input type="number" name="quantity" required min="1" max="999" value="1" inputmode="numeric"></label></div>
      <details ${order?.vin||order?.car_year?'open':''}><summary>Год и VIN</summary>
      <label>Год<input name="car_year" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" value="${esc(order?.car_year)}"></label>
      <label>VIN<input name="vin" maxlength="17" pattern="[A-HJ-NPR-Za-hj-npr-z0-9]{17}" value="${esc(order?.vin)}"></label></details>
      <label>Уточнение для поставщика<textarea name="request_text" rows="2" placeholder="Например, нужны оригинал и аналог"></textarea></label>
      <small>Без контактов и цен клиента. Фотографии можно добавить в чат детали после отправки.</small>
    </div>
    <div data-review hidden></div>
    <small role="alert"></small>
    <button type="submit" class="pt-main">Проверить перевод</button>
  </form>`;
  const form=q('form'),fields=q('[data-fields]'),review=q('[data-review]'),submit=q('[type=submit]'),error=q('[role=alert]');
  let payload,orderId=order?.order_id,locked=false;
  d.oncancel=e=>{if(locked)e.preventDefault()};
  form.onsubmit=async e=>{
    e.preventDefault();
    if(locked)return;
    locked=true;submit.disabled=q('[data-dismiss]').disabled=true;
    error.textContent='';
    const setBusy=value=>{for(const el of form.querySelectorAll('input,select,textarea,button'))el.disabled=value};
    const values=Object.fromEntries(new FormData(form));
    setBusy(true);
    try{
      if(review.hidden){
        submit.textContent='Переводим…';
        payload=Object.fromEntries(Object.entries(values).map(([k,v])=>[k,v.trim()]));
        if(!payload.item_name)throw Error('Укажите название детали');
        payload.vin=payload.vin.toUpperCase();
        const cn=await api('/api/admin/supplier-hub',{...payload,action:'preview'});
        review.innerHTML=`<b>${esc(payload.supplier_name)} · ${esc(payload.quantity)} шт.</b>
          <p>${esc([payload.car,payload.car_year,payload.vin].filter(Boolean).join(' · '))}</p>
          ${['item_name','request_text'].filter(k=>payload[k]).map(k=>`<label>${esc(payload[k])}<textarea required rows="2" name="${k}_cn">${esc(cn[k+'_cn'])}</textarea></label>`).join('')}
          <small>Проверьте сторону, артикул и перевод. Это запрос цены, без оплаты.</small>
          <button type="button" data-revise>‹ Изменить</button>`;
        fields.hidden=true;review.hidden=false;
        q('[data-revise]').onclick=()=>{review.replaceChildren();review.hidden=true;fields.hidden=false;submit.textContent='Проверить перевод';error.textContent=''};
        return;
      }
      for(const key of ['item_name_cn','request_text_cn']){
        if(key in values&&(!values[key].trim()||/[а-яёіїєґ]/iu.test(values[key])))throw Error('Проверьте китайский перевод');
        payload[key]=(values[key]||'').trim();
      }
      submit.textContent='Передаём поставщику…';
      if(!orderId){
        const created=await api('/api/admin/orders',{type:'parts',status:'new',source:'manual',medium:'china-preorder',
          campaign:'manual-china-preorder',car:payload.car,vin:payload.vin,item_name:payload.item_name,
          request_text:payload.request_text,manager_notes:'Мобильная CRM поставщиков'});
        orderId=created.order?.id;
        if(!orderId)throw Error('Проверьте, создан ли заказ в CRM');
      }
      const result=await api('/api/admin/orders/'+encodeURIComponent(orderId)+'/supplier-requests',payload);
      const id=result.supplier_request?.request?.id;
      if(!id)throw Error('Проверьте список заявок перед повторной отправкой');
      d.close();done(suppliers.find(s=>s.display_name===payload.supplier_name).id,id);
    }catch(err){error.textContent=err.message}
    finally{
      locked=false;q('[data-dismiss]').disabled=false;setBusy(false);
      submit.textContent=review.hidden?'Проверить перевод':'Передать в кабинет';
    }
  };
}
