import { vehicles, categories } from './fields.js?v=20261203';
import { icon } from '../documents/icons.js';
import { adminApiError } from '../../assets/js/admin-api-errors.js';

const $ = selector => document.querySelector(selector);
const partsSite = 'https://lanhengautoparts.cn';
const edit = $('[data-part-form]'), review = $('[data-review]'), history = $('[data-history]');
const lookup = $('[data-lookup]');
const result = $('[data-result]'), models = $('#lh-models');
let draft, suggestion, active = false, editingPhoto = null;
let requestId;
let choice, illustration, activeQuery='', round=-1, lastKeywords='', seen=new Set();
const photos=$('[data-photo-results]'), publish=$('[data-publish]');

function optionList(select, pairs) {
  while (select.options.length > 1) select.remove(1);
  for (const [value,text] of pairs) select.add(new Option(text,value));
}
optionList(edit.elements.brand,Object.keys(vehicles).map(name=>[name,name]));
optionList(review.elements.category,Object.entries(categories));
edit.elements.year.max = new Date().getFullYear()+2;
$('[data-search]').insertAdjacentHTML('afterbegin',icon('Search'));
$('[data-lookup-button]').insertAdjacentHTML('afterbegin',icon('Search'));

function notice(message = '', error = false) {
  result.replaceChildren(message);
  result.hidden = !message;
  result.classList.toggle('error',error);
}
async function api(action = '', payload, q = '') {
  const token = localStorage.getItem('evline_admin_token') || '';
  const params=new URLSearchParams(action?{action}:q?{q}:{});
  const response = await fetch('/api/admin/lanheng'+(params.size?'?'+params:''), {
    cache:'no-store', method:payload?'POST':'GET',
    headers:{ ...(token?{authorization:'Bearer '+token}:{}), ...(payload?{'content-type':'application/json'}:{}) },
    body:payload?JSON.stringify(payload):undefined,
  });
  if (!response.ok) throw Object.assign(new Error(await adminApiError(response)),{status:response.status});
  return response.json();
}

function busy(value) {
  active=value;
  for (const element of [...edit.elements,...review.elements,...lookup.elements]) element.disabled=value;
  for (const button of photos.querySelectorAll('button[data-unavailable]')) button.disabled=true;
  for(const button of history.querySelectorAll('button')) button.disabled=value;
  for(const name of ['nameEn','nameZh','category','source']) review.elements[name].disabled=value||Boolean(editingPhoto);
  syncPublish();
}
function detail(id) { return partsSite+'/part/?id='+encodeURIComponent(id); }
function list(parts) {
  const host = $('[data-items]');
  host.replaceChildren();
  for (const part of parts) {
    const row = document.createElement('div'), label=document.createElement('div');
    const a = document.createElement('a'), meta = document.createElement('small'), hide = document.createElement('button');
    const media=document.createElement('button'), tools=document.createElement('div');
    row.className='lh-item'; a.href=detail(part.id); a.textContent=part.name[0]; a.target='_blank'; a.rel='noopener noreferrer';
    meta.textContent=[`${part.brand} ${part.model[0]}`,part.oe || part.sku,part.year,
      typeof part.price==='number' ? `USD ${part.price.toFixed(2)}` : ''].filter(Boolean).join(' · ');
    label.append(a,meta);
    hide.className='admin-btn admin-btn--small'; hide.textContent='Сховати'; hide.type='button';
    media.className='admin-btn admin-btn--small'; media.textContent='Змінити фото'; media.type='button';
    media.onclick=()=>void changeExistingPhoto(part);
    tools.className='lh-item-tools'; tools.append(media);
    if(!part.static) tools.append(hide);
    hide.onclick=async()=> {
      if (active || !confirm('Прибрати цю картку з публічного каталогу?')) return;
      busy(true);
      try { await api('hide',{id:part.id}); row.remove(); notice('Картку приховано.'); }
      catch(error) { notice(error.message,true); }
      finally { busy(false); }
    };
    row.append(label,tools); host.append(row);
  }
  history.hidden=false;
}

async function loadHistory(q=activeQuery) {
  const records=await api('',undefined,q);
  activeQuery=q;
  list(records.parts);
  const status=$('[data-lookup-note]');
  status.textContent=records.staticUnavailable?'Старий каталог тимчасово недоступний.':
    records.parts.length?(q?'':'Останні публікації'):(q?'За цим запитом нічого не знайдено.':'Нових публікацій ще немає.');
  status.hidden=!status.textContent;
}
lookup.addEventListener('submit',async event=>{
  event.preventDefault();
  if(active) return;
  const q=lookup.elements.q.value.trim();
  busy(true);
  try { await loadHistory(q); } catch(error) { notice(error.message,true); } finally { busy(false); }
});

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
const needsApproval = item => item && !['none','illustration'].includes(item.kind);
function syncPublish() {
  publish.disabled=active||!choice||(needsApproval(choice)&&!review.elements.approve.checked);
}
function photoNote(message='') {
  const note=$('[data-photo-note]');
  note.textContent=message; note.hidden=!message;
}
function pickPhoto(next,card) {
  choice=next;
  for(const item of photos.children) {
    item.classList.toggle('is-picked',item===card);
    item.querySelector('button').setAttribute('aria-pressed',String(item===card));
  }
  const img=$('[data-selected-image]');
  const source=next.image || next.data;
  img.hidden=!source;
  if(source) img.src=source;
  else img.removeAttribute('src');
  $('[data-photo-selection]').hidden=false;
  $('[data-photo-caption]').textContent=next.kind==='none'?'Вибрано: без фото':`Вибрано: ${next.title}`;
  review.elements.approve.checked=false;
  $('[data-photo-approve]').hidden=!needsApproval(next);
  if(!editingPhoto&&next.source&&next.kind!=='commons') {
    if(!Array.from(review.elements.source.options).some(o=>o.value===next.source)) review.elements.source.add(new Option(next.title,next.source));
    review.elements.source.value=next.source;
    showReference();
  }
  syncPublish();
}
function offerIllustration() {
  if (!illustration || photos.querySelector('[data-illustration]') ||
    [...photos.querySelectorAll('button')].some(button=>!button.hasAttribute('data-unavailable'))) return false;
  const item=illustration;
  const card=document.createElement('article'), img=document.createElement('img'), button=document.createElement('button');
  card.className='lh-photo'; card.dataset.illustration='';
  img.src=item.image; img.alt='Ілюстрація запчастини';
  button.type='button'; button.className='admin-btn admin-btn--small'; button.textContent='Вибрати ілюстрацію';
  button.setAttribute('aria-pressed','false'); button.onclick=()=>pickPhoto(item,card);
  img.onerror=()=>{
    card.remove();
    if(choice===item) pickPhoto({kind:'none'});
  };
  card.append(img,button); photos.append(card);
  if(!editingPhoto&&!choice) pickPhoto(item,card);
  photoNote('Точного фото не знайдено. Ілюстрацію буде позначено в каталозі.');
  return true;
}
function renderPhotos(matches,template) {
  illustration=template ? {...template,title:'Умовна ілюстрація'} : null;
  let additions=0;
  for(const item of matches || []) {
    if(seen.has(item.image)) continue;
    seen.add(item.image); additions++;
    const card=document.createElement('article');
    const image=document.createElement('img'), title=document.createElement('p'), link=document.createElement('a'), button=document.createElement('button');
    card.className='lh-photo';
    image.src=item.image; image.alt=''; image.loading='lazy'; image.referrerPolicy='no-referrer';
    title.textContent=item.title;
    link.href=item.source; link.target='_blank'; link.rel='noopener noreferrer'; link.textContent=item.author;
    button.type='button'; button.className='admin-btn admin-btn--small'; button.textContent='Вибрати фото';
    button.setAttribute('aria-label','Вибрати фото: '+item.title); button.setAttribute('aria-pressed','false');
    button.onclick=()=>pickPhoto(item,card);
    image.onerror=()=>{
      image.hidden=true; button.dataset.unavailable=''; button.disabled=true; button.textContent='Фото недоступне';
      offerIllustration();
    };
    card.append(image,title,link,button); photos.append(card);
  }
  if(additions) {
    photos.querySelector('[data-illustration]')?.remove();
    if(choice?.kind==='illustration') { choice=null; $('[data-photo-selection]').hidden=true; syncPublish(); }
    photoNote('Звірте модель, рік і варіант деталі за джерелом.');
  } else if(!offerIllustration()) photoNote('Нових фото не знайдено. Уточніть пошук або завантажте свій знімок.');
}
function resetPhotos() {
  choice=null; illustration=null; round=-1; lastKeywords=''; seen=new Set(); photos.replaceChildren();
  review.elements.keywords.value=''; review.elements.photoFile.value=''; review.elements.approve.checked=false;
  $('[data-photo-selection]').hidden=true;
  $('[data-photo-approve]').hidden=true;
  photoNote(); syncPublish();
}
function reviewMode(part) {
  editingPhoto=part;
  for(const name of ['nameEn','nameZh','category','source']) review.elements[name].disabled=Boolean(part);
  edit.hidden=Boolean(part);
  $('[data-listing-details]').hidden=Boolean(part);
  $('[data-review-description]').hidden=Boolean(part);
  $('[data-photo-cancel]').hidden=!part;
  $('[data-find-photo]').hidden=Boolean(part?.static);
  $('[data-more-photos]').textContent=part?'Знайти фото':'Пошукати ще';
  $('[data-without-photo]').hidden=Boolean(part?.static);
  $('[data-review-title]').textContent=part?'Змінити фото':'Перед публікацією';
  publish.textContent=part?'Зберегти фото':'Опублікувати в Lanheng';
  resetPhotos();
}
function changeExistingPhoto(part) {
  if(active) return;
  reviewMode(part);
  draft={brand:part.brand,model:part.model[0],part:part.name[0],year:part.year,price:String(part.price)};
  requestId=crypto.randomUUID();
  $('[data-summary]').textContent=[`${part.brand} ${part.model[0]}`,part.name[0],part.oe || part.sku,part.year].filter(Boolean).join(' · ');
  review.hidden=false; review.scrollIntoView({block:'start'});
}
async function searchPhotos() {
  if(active||!draft) return;
  const keywords=review.elements.keywords.value.trim();
  if(keywords!==lastKeywords) {
    round=0; lastKeywords=keywords; seen=new Set(); photos.replaceChildren();
  }
  else round=Math.min(3,round+1);
  busy(true); photoNote('Шукаємо фото…');
  try { const found=await api('suggest',{...draft,round,keywords}); renderPhotos(found.photos,found.illustration); }
  catch(error) { photoNote(error.message); }
  finally { busy(false); }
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
  if(!editingPhoto) { showDescription(); showReference(); }
  syncPublish();
});
$('[data-more-photos]').onclick=()=>void searchPhotos();
review.elements.keywords.addEventListener('keydown',event=>{
  if(event.key==='Enter') { event.preventDefault(); void searchPhotos(); }
});
$('[data-without-photo]').onclick=()=>pickPhoto({kind:'none'});
$('[data-photo-cancel]').onclick=()=>{
  if(active) return;
  review.hidden=true; reviewMode(null); draft=null; requestId=null; notice();
};

async function encodePhoto(file) {
  if(!file || !/^image\/(?:jpeg|png|webp)$/.test(file.type) || file.size>15_000_000) throw Error('Оберіть фото JPG, PNG або WebP до 15 МБ.');
  const url=URL.createObjectURL(file);
  try {
    const img=new Image();
    img.src=url; await img.decode();
    const scale=Math.min(1,1400/Math.max(img.naturalWidth,img.naturalHeight));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
    canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
    const ctx=canvas.getContext('2d',{alpha:false});
    ctx.fillStyle='#fff'; ctx.fillRect(0,0,canvas.width,canvas.height); ctx.drawImage(img,0,0,canvas.width,canvas.height);
    const data=canvas.toDataURL('image/jpeg',.84);
    if(!data.startsWith('data:image/jpeg;base64,')||data.length>1_120_000) throw Error('Не вдалося стиснути фото. Оберіть менший файл.');
    return data;
  } finally { URL.revokeObjectURL(url); }
}
review.elements.photoFile.onchange=async event=>{
  if(active||!event.target.files?.[0]) return;
  busy(true);
  try { pickPhoto({kind:'upload',title:'Власне фото',data:await encodePhoto(event.target.files[0])}); }
  catch(error) { photoNote(error.message || 'Не вдалося відкрити фото.'); }
  finally { event.target.value=''; busy(false); }
};

edit.addEventListener('submit',async event=>{
  event.preventDefault();
  if (active) return;
  const values=Object.fromEntries(new FormData(edit));
  reviewMode(null);
  busy(true); review.hidden=true;
  notice('Підбираємо назву, фото та джерела…');
  try {
    suggestion=await api('suggest',values);
    draft=values; requestId=crypto.randomUUID(); round=0;
    const [en,zh]=suggestion.names;
    review.elements.nameEn.value=en; review.elements.nameZh.value=zh;
    review.elements.category.value=suggestion.category;
    optionList(review.elements.source,suggestion.refs.map(ref=>[ref.source,ref.title]));
    review.elements.source.value=suggestion.refs[0]?.source || '';
    $('[data-summary]').textContent=`${values.brand} ${simpleModel()} · ${values.year} · USD ${values.price.replace(',', '.')}`;
    showDescription(); showReference(); renderPhotos(suggestion.photos,suggestion.illustration);
    review.hidden=false;
    review.scrollIntoView({block:'nearest'});
    notice(suggestion.refs.length ? '' : 'Збігу у відкритих каталогах не знайдено. Перевірте назви.');
  } catch(error) { notice(error.message,true); }
  finally { busy(false); }
});

review.addEventListener('submit',async event=>{
  event.preventDefault();
  if (active || !draft || !choice || (needsApproval(choice)&&!review.elements.approve.checked)) return;
  const fields=review.elements;
  const replacing=editingPhoto;
  const photoChoice={...choice,approved:fields.approve.checked};
  const data={...draft,...Object.fromEntries(new FormData(review)),requestId,
    photoChoice};
  delete data.photoFile;
  busy(true); notice(replacing?'Зберігаємо фото…':'Публікуємо картку…');
  try {
    const {part}=await (replacing?api('photo',{id:replacing.id,requestId,photoChoice}):api('publish',data));
    review.hidden=true; draft=null; requestId=null;
    reviewMode(null);
    if(!replacing) { edit.elements.part.value=''; edit.elements.price.value=''; }
    notice(replacing?'Фото оновлено. ':'Картку опубліковано. ');
    const link=document.createElement('a');
    link.href=detail(part.id); link.target='_blank'; link.rel='noopener noreferrer'; link.textContent='Переглянути на Lanheng';
    result.append(link);
    await loadHistory().catch(()=>null);
    result.scrollIntoView({block:'nearest'});
  } catch(error) { notice(error.message,true); }
  finally { busy(false); }
});

loadHistory().then(()=>{ edit.hidden=false; }).catch(error=>{
  notice(error.status===401?'Увійдіть до CRM, щоб додати запчастину.':error.message,true);
});
