import { parse } from 'node-html-parser';
import { fetchMarketPage } from './market-fetch.js';
import { supplierPhoto } from './lanheng-photos.js';

const home = 'https://www.carbody.com';
const kinds = {
  'bumper-beam': /^bumper\s+(?:reinforcement|beam)\b/i,
  'bumper-cover': /^bumper(?:\s+(?:cover|assembly))?(?=\s+(?:lh|rh)\b|\s*[,(/]|$)/i,
  'door-shell': /^door(?:\s+(?:shell|assembly))?(?=\s+(?:lh|rh)\b|\s*[,(/]|$)/i,
  fender: /^fender(?=\W*(?:(?:lh|rh)\b|,|$))/i,
  hood: /^(?:hood|bonnet)(?=\s*[,(/]|$)/i,
  grille: /^(?:grille|grill)(?=\s*[,(/]|$)/i,
};
const clean = value => value.replace(/\s+/g,' ').trim();
const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const pos = value => /передн|\bfront\b|前/iu.test(value) ? 'front' : /задн|\brear\b|后/iu.test(value) ? 'rear' : '';
const side = value => /(?:^|[^\p{L}])(?:лев|лів|left\b|lh\b)|左/iu.test(value) ? 'left' :
  /(?:^|[^\p{L}])(?:прав|right\b|rh\b)|右/iu.test(value) ? 'right' : '';
const compactCode = value => value.toUpperCase().replace(/[^A-Z0-9]/g,'');

function fromCatalog(path) {
  if (!path) return '';
  try { return new URL(path,home).href; } catch { return ''; }
}

export function parseCarbodyPhotos(html,input,preset,keywords='') {
  const kind = Object.hasOwn(kinds,preset.photo) ? kinds[preset.photo] : null;
  if (!kind) return [];
  const vehicle = `${input.brand} ${input.model[0]}`;
  const fitment = new RegExp(`\\bfor\\s+${vehicle.trim().split(/[\s-]+/).map(escape).join('[\\s-]*')}(?=\\s*[,(/]|$)`,'i');
  const wantedPosition = pos(keywords) || pos(input.label);
  const wantedSide = side(keywords) || side(input.label);
  const code = compactCode(partCode(keywords));
  const found = new Map();
  for (const card of parse(html).querySelectorAll('li.product_box')) {
    const link = card.querySelector('.product_name a');
    const photo = card.querySelector('a.img-box[href] img.product_img');
    const title = clean(link?.text || '');
    const sku = clean(card.querySelector('.product_tag')?.text || '').match(/^SKU:\s*([A-Z\d-]{3,30})$/i)?.[1];
    const category = title.replace(/^replacement\s+/i,'').replace(/^(?:front|rear|engine)\s+/i,'');
    if (!sku || !kind.test(category) || !fitment.test(title)) continue;
    if (wantedPosition && pos(title.split(',')[0]) !== wantedPosition) continue;
    if (wantedSide && side(title.split(',')[0]) !== wantedSide) continue;
    if (code && compactCode(sku) !== code && !title.toUpperCase().split(/[^A-Z0-9-]+/).some(word=>compactCode(word)===code)) continue;
    const year = /,\s*(\d{4})\s*(?:(-)\s*(\d{4})?)?\s*,/.exec(title);
    if (year && (input.year < Number(year[1]) || (year[3] && input.year > Number(year[3])) || (!year[2] && input.year !== Number(year[1])))) continue;
    if (photo?.closest('a')?.getAttribute('href') !== link.getAttribute('href')) continue;
    const media = supplierPhoto({provider:'carbody',source:fromCatalog(link.getAttribute('href')),image:fromCatalog(photo?.getAttribute('src'))});
    if (media) found.set(media.source,{...media,sku,kind:'supplier',title:`${sku} | ${title}`.slice(0,160)});
  }
  return [...found.values()];
}

function partCode(keywords) {
  return /^[a-z\d-]{6,30}$/i.test(keywords) && /\d/.test(keywords) ? keywords : '';
}

export async function carbodyPhotos(input,preset,round,keywords) {
  if (!Object.hasOwn(kinds,preset.photo)) return [];
  const url = new URL('/search/',home);
  url.searchParams.set('search',partCode(keywords) || `${input.brand} ${input.model[0]}`.toLowerCase());
  const {body} = await fetchMarketPage(url.href,{home},{requests:0,deadline:Date.now()+6500});
  return parseCarbodyPhotos(body,input,preset,keywords).slice(round*3,(round+1)*3);
}
