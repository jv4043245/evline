import { vehicles, categories } from './fields.js?v=20261203';
import { icon } from '../documents/icons.js';
import { adminApiError } from '../../assets/js/admin-api-errors.js';

const $ = selector => document.querySelector(selector);
const partsSite = 'https://lanhengautoparts.cn';
const edit = $('[data-part-form]'), review = $('[data-review]'), history = $('[data-history]');
const result = $('[data-result]'), models = $('#lh-models');
let draft, suggestion, active = false;
let requestId;

function optionList(select, pairs) {
  while (select.options.length > 1) select.remove(1);
  for (const [value,text] of pairs) select.add(new Option(text,value));
}
optionList(edit.elements.brand,Object.keys(vehicles).map(name=>[name,name]));
optionList(review.elements.category,Object.entries(categories));
edit.elements.year.max = new Date().getFullYear()+2;
$('[data-search]').insertAdjacentHTML('afterbegin',icon('Search'));

function notice(message = '', error = false) {
  result.replaceChildren(message);
  result.hidden = !message;
  result.classList.toggle('error',error);
}
async function api(action = '', payload) {
  const token = localStorage.getItem('evline_admin_token') || '';
  const response = await fetch('/api/admin/lanheng'+(action?'?action='+action:''), {
    cache:'no-store', method:payload?'POST':'GET',
    headers:{ ...(token?{authorization:'Bearer '+token}:{}), ...(payload?{'content-type':'application/json'}:{}) },
    body:payload?JSON.stringify(payload):undefined,
  });
  if (!response.ok) throw Object.assign(new Error(await adminApiError(response)),{status:response.status});
  return response.json();
}

function busy(value) {
  active=value;
  for (const element of [...edit.elements,...review.elements]) element.disabled=value;
  for(const button of history.querySelectorAll('button')) button.disabled=value;
}
function detail(id) { return partsSite+'/part/?id='+encodeURIComponent(id); }
function list(parts) {
  const host = $('[data-items]');
  host.replaceChildren();
  for (const part of parts) {
    const row = document.createElement('div'), label=document.createElement('div');
    const a = document.createElement('a'), meta = document.createElement('small'), hide = document.createElement('button');
    row.className='lh-item'; a.href=detail(part.id); a.textContent=part.name[0]; a.target='_blank'; a.rel='noopener noreferrer';
    meta.textContent=`${part.brand} ${part.model[0]} · ${part.year} · USD ${part.price.toFixed(2)}`;
    label.append(a,meta);
    hide.className='admin-btn admin-btn--small'; hide.textContent='Сховати'; hide.type='button';
    hide.onclick=async()=> {
      if (active || !confirm('Прибрати цю картку з публічного каталогу?')) return;
      busy(true);
      try { await api('hide',{id:part.id}); row.remove(); history.hidden=!host.childElementCount; notice('Картку приховано.'); }
      catch(error) { notice(error.message,true); }
      finally { busy(false); }
    };
    row.append(label,hide); host.append(row);
  }
  history.hidden=!parts.length;
}

edit.elements.brand.addEventListener('change',()=>{
  const values=vehicles[edit.elements.brand.value] || [];
  edit.elements.model.value='';
  models.replaceChildren(...values.map(([value]) => new Option(value,value)));
});
edit.addEventListener('input',()=>{
  review.hidden=true; draft=null; requestId=null;
});

function simpleModel() {
  return draft.model.toLowerCase().startsWith(draft.brand.toLowerCase()+' ') ? draft.model.slice(draft.brand.length).trim() : draft.model;
}
function showDescription() {
  const en = review.elements.nameEn.value.trim(), zh = review.elements.nameZh.value.trim();
  const model = `${draft.brand} ${simpleModel()}`;
  $('[data-description]').textContent = en ? `${en} for ${model}, listed for model year ${draft.year}. Exact fitment and configuration are confirmed with the quotation.` : '';
  $('[data-description-cn]').textContent = zh ? `${zh}，适用于 ${model} ${draft.year} 年款。具体适配和配置以报价确认为准。` : '';
}
function showPhoto() {
  const photo=$('[data-photo]'), caption=$('[data-photo-caption]');
  const media=suggestion.media && review.elements.useMedia.checked ? suggestion.media : null;
  const selectedCategory = review.elements.category.value;
  const local = selectedCategory && suggestion.photo && selectedCategory===suggestion.category ?
    '/assets/catalog-photos/'+suggestion.photo+'.webp' :
    ['body','brakes','cooling','drivetrain','lighting','suspension'].includes(selectedCategory)?'/assets/'+selectedCategory+'.webp':'';
  photo.hidden=!(media||local);
  if (!photo.hidden) photo.src=media?.url || partsSite+local;
  else photo.removeAttribute('src');
  caption.textContent=media?`Wikimedia Commons · ${media.author} · ${media.license}`:local?'Ілюстрація подібної деталі':'Фото не підібрано';
  photo.onerror=()=>{
    photo.hidden=true;
    caption.textContent='Фото не завантажилося.';
    if(media) { review.elements.useMedia.checked=false; showPhoto(); }
  };
}
function showReference() {
  const ref = review.elements.source.value;
  $('[data-reference-note]').hidden=!ref;
  const link=$('[data-reference]');
  if (ref) {
    link.href=ref;
    link.textContent=suggestion.refs.find(item=>item.source===ref)?.title || 'Переглянути джерело';
  } else link.removeAttribute('href');
}
review.addEventListener('input',()=>{
  if (!draft) return;
  showDescription(); showReference(); showPhoto();
});

edit.addEventListener('submit',async event=>{
  event.preventDefault();
  if (active) return;
  const values=Object.fromEntries(new FormData(edit));
  busy(true); review.hidden=true;
  notice('Підбираємо назву, фото та джерела…');
  try {
    suggestion=await api('suggest',values);
    draft=values; requestId=crypto.randomUUID();
    const [en,zh]=suggestion.names;
    review.elements.nameEn.value=en; review.elements.nameZh.value=zh;
    review.elements.category.value=suggestion.category;
    optionList(review.elements.source,suggestion.refs.map(ref=>[ref.source,ref.title]));
    review.elements.source.value=suggestion.refs[0]?.source || '';
    review.elements.useMedia.checked=Boolean(suggestion.media);
    $('[data-media-choice]').hidden=!suggestion.media;
    $('[data-summary]').textContent=`${values.brand} ${simpleModel()} · ${values.year} · USD ${values.price.replace(',', '.')}`;
    showDescription(); showReference(); showPhoto();
    review.hidden=false;
    review.scrollIntoView({block:'nearest'});
    notice(suggestion.refs.length ? '' : 'Збігу у відкритих каталогах не знайдено. Перевірте назви та ілюстрацію.');
  } catch(error) { notice(error.message,true); }
  finally { busy(false); }
});

review.addEventListener('submit',async event=>{
  event.preventDefault();
  if (active || !draft) return;
  const data={...draft,...Object.fromEntries(new FormData(review)),requestId,
    media:review.elements.useMedia.checked?suggestion.media:null};
  busy(true); notice('Публікуємо картку…');
  try {
    const {part}=await api('publish',data);
    review.hidden=true; draft=null; requestId=null;
    edit.elements.part.value=''; edit.elements.price.value='';
    notice('Картку опубліковано. ');
    const link=document.createElement('a');
    link.href=detail(part.id); link.target='_blank'; link.rel='noopener noreferrer'; link.textContent='Переглянути на Lanheng';
    result.append(link);
    const records=await api().catch(()=>null);
    if(records) list(records.parts);
    result.scrollIntoView({block:'nearest'});
  } catch(error) { notice(error.message,true); }
  finally { busy(false); }
});

api().then(records=>{ list(records.parts); edit.hidden=false; }).catch(error=>{
  notice(error.status===401?'Увійдіть до CRM, щоб додати запчастину.':error.message,true);
});
