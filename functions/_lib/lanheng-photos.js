import { boundedBytes } from './supplier-documents-telegram.js';
import { checkedPhoto } from './lanheng-catalog.js';

const maxBytes=850000;
export const photoIdPattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}-[a-f0-9]{16}$/;
const fail=message=>Object.assign(new Error(message),{status:400});
const site='https://lanhengautoparts.cn';
const illustratedParts = new Set(['bumper-cover','bumper-trim','bumper-beam','tail-lamp','fog-lamp','headlamp','hood',
  'fender','grille','door-handle','door-shell','mirror','windshield','shock-absorber','control-arm','ball-joint','brake-pad',
  'brake-disc','caliper','alloy-wheel','hub','radiator','condenser','camera','oil-filter','air-filter','cabin-filter','wiper']);

export function partIllustration(key) {
  return illustratedParts.has(key) ? {kind:'illustration',illustration:key,image:`${site}/assets/catalog-photos/${key}.webp`} : null;
}

function url(value) {
  try {
    const u=new URL(value);
    if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&u.href.length<=640) return u;
  } catch { /* Invalid URL. */ }
  return null;
}

export function supplierPhoto({image, source, provider}={}) {
  const file=url(image), page=url(source);
  if (!file || !page) return null;
  const name= {
    evparto:'EVParto', imeri:'Imeri Motors', library:'Lanheng', carbody:'Carbody / Juncheng',
  }[provider];
  if(!name) return null;
  const raster=/\.(?:png|webp|jpe?g)$/i;
  const imeriId=/^\/en\/part\/(\d+)\/[a-z\d-]+$/.exec(page.pathname)?.[1];
  const valid=(provider==='evparto' && page.origin==='https://evparto.com' && /^\/products\/[\w-]+$/.test(page.pathname) &&
      ((file.origin==='https://cdn.shopify.com' && file.pathname.startsWith('/s/files/1/0755/6654/7135/files/')) ||
       (file.origin==='https://evparto.com' && file.pathname.startsWith('/cdn/shop/files/')))) ||
    (provider==='imeri' && page.origin==='https://imerimotors.ge' && imeriId && file.origin===page.origin &&
      new RegExp(`^/uploads/parts/${imeriId}/[0-9]+\\.(?:jpg|jpeg|png|webp)$`,'i').test(file.pathname)) ||
    (provider==='carbody' && page.origin==='https://www.carbody.com' && file.origin===page.origin && !page.search && !file.search &&
      /^\/product\/[a-z\d-]+\/[a-z\d-]+\.html$/i.test(page.pathname) &&
      /^\/carbody\/\d{4}\/\d{2}\/\d{2}\/[a-z\d_()-]+\.(?:png|webp|jpe?g)$/i.test(file.pathname)) ||
    (provider==='library' && page.origin===site && (page.pathname==='/part/' || /^\/parts\/[a-z\d-]+\/$/.test(page.pathname)) && file.origin===site &&
      /^\/assets\/catalog-photos\/exact\/[a-z0-9-]+\.webp$/.test(file.pathname));
  if(!valid || !raster.test(file.pathname)) return null;
  return {image:file.href,source:page.href,provider,author:name};
}

function imageType(bytes) {
  const chars=(from,to)=>String.fromCharCode(...bytes.slice(from,to));
  if (bytes.length<24) return '';
  if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255) return 'image/jpeg';
  if(bytes[0]===137&&chars(1,8)==='PNG\r\n\x1a\n') return 'image/png';
  if(chars(0,4)==='RIFF'&&chars(8,12)==='WEBP') return 'image/webp';
  return '';
}

export async function prepareListingPhoto(selection,requestId,fetcher=fetch) {
  if (!selection || selection.kind==='none') return null;
  if (selection.approved!==true) throw fail('Підтвердьте, що фото відповідає деталі й у вас є право його використовувати.');
  if (!['upload','commons','supplier'].includes(selection.kind)) throw fail('Некоректний спосіб додавання фото.');
  let bytes, meta;
  if(selection.kind==='upload') {
    const match=/^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(selection.data || '');
    if(!match||match[1].length>Math.ceil(maxBytes/3)*4) throw fail('Завантажте фото JPG, PNG або WebP до 850 КБ після стиснення.');
    try { bytes=Uint8Array.from(atob(match[1]),letter=>letter.charCodeAt(0)); }
    catch { throw fail('Не вдалося прочитати фото.'); }
    meta={type:'photo',author:'Lanheng'};
  } else {
    const candidate=selection.kind==='commons' ? checkedPhoto(selection) : supplierPhoto(selection);
    if(!candidate) throw fail('Оберіть фото з результатів пошуку або завантажте своє.');
    const res=await fetcher(candidate.image || candidate.url,{redirect:'manual',signal:AbortSignal.timeout(6000),
      headers:{accept:'image/webp,image/jpeg,image/png','User-Agent':'EVLineCatalogEditor/1.0 (https://evline.com.ua/)'}});
    if(!res.ok || !/^image\/(?:webp|jpeg|png)\b/i.test(res.headers.get('content-type')||'')) {
      await res.body?.cancel();
      throw fail('Джерело не віддало фото. Виберіть інше або завантажте файл.');
    }
    bytes=await boundedBytes(res,maxBytes);
    meta={type:'reference',author:candidate.author,source:candidate.source};
    if(candidate.license) Object.assign(meta,{license:candidate.license,licenseUrl:candidate.licenseUrl});
  }
  const mime=imageType(bytes);
  if(!mime||bytes.length>maxBytes) throw fail('Файл не є підтримуваним фото.');
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  const suffix=[...new Uint8Array(hash).slice(0,8)].map(b=>b.toString(16).padStart(2,'0')).join('');
  return {media:{...meta,asset:`${requestId}-${suffix}`},mime,bytes};
}

export const photoSchema=`CREATE TABLE IF NOT EXISTS lanheng_catalog_photos (
  id TEXT PRIMARY KEY, part_id TEXT NOT NULL, mime TEXT NOT NULL, body BLOB NOT NULL
)`;

export function storePhoto(db,partId,value,photo) {
  return db.prepare(`INSERT OR IGNORE INTO lanheng_catalog_photos(id,part_id,mime,body)
    SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM lanheng_catalog_entries WHERE id=? AND payload=? AND hidden=0)`)
    .bind(photo.media.asset,partId,photo.mime,photo.bytes.buffer,partId,value);
}
