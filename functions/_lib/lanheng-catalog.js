import { vehicles, categories } from '../../admin/lanheng/fields.js';
import { suggestInvoicePart } from '../../admin/supplier-invoice-terms.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const norm = value => String(value ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const field = (value, label, max) => {
  if (typeof value !== 'string' || /[\x00-\x1f\x7f<>]/.test(value)) throw fail(`Перевірте поле «${label}».`);
  const clean = value.normalize('NFKC').trim().replace(/\s+/gu, ' ');
  if (!clean || clean.length > max) throw fail(`Перевірте поле «${label}».`);
  return clean;
};

export function catalogInput(input = {}) {
  const brand = input.brand;
  if (!Object.hasOwn(vehicles, brand)) throw fail('Оберіть марку автомобіля.');
  const rawModel = field(input.model, 'Модель', 48);
  const bareModel = rawModel.toLowerCase().startsWith(brand.toLowerCase() + ' ') ? rawModel.slice(brand.length).trim() : rawModel;
  const model = vehicles[brand].find(([en, zh]) => [en, zh].some(v => norm(v) === norm(bareModel))) || [bareModel, bareModel];
  if (!norm(bareModel)) throw fail('Вкажіть модель автомобіля.');
  const label = field(input.part, 'Запчастина', 100);
  const currentYear = new Date().getUTCFullYear();
  const year = Number(input.year);
  if (!/^\d{4}$/.test(String(input.year)) || year < 1980 || year > currentYear + 2) throw fail('Вкажіть рік випуску.');
  const decimal = String(input.price ?? '').trim().replace(',', '.');
  if (!/^\d{1,6}(?:\.\d{1,2})?$/.test(decimal) || Number(decimal) <= 0) throw fail('Вкажіть ціну в USD (до двох знаків після коми).');
  return { brand, model, label, year, price: Math.round(Number(decimal) * 100) / 100 };
}

const partTypes = [
  ['bumper-beam','body','Bumper reinforcement','保险杠加强梁',/підсилювач|усилитель|reinforcement|bumper beam|防撞梁/iu],
  ['bumper-trim','body','Bumper trim','保险杠饰条',/накладк.*бампер|bumper trim|保险杠饰条/iu],
  ['bumper-cover','body','Bumper','保险杠',/бампер|bumper|保险杠/iu],
  ['tail-lamp','lighting','Tail light','尾灯',/фонар|ліхтар|tail.?light|tail.?lamp|尾灯/iu],
  ['fog-lamp','lighting','Fog light','雾灯',/протитуман|противотуман|fog.?light|fog.?lamp|雾灯/iu],
  ['headlamp','lighting','Headlight','大灯',/фар[аыуиі]|head.?light|head.?lamp|大灯/iu],
  ['hood','body','Hood','引擎盖',/капот|hood|bonnet|引擎盖/iu],
  ['fender','body','Fender','翼子板',/крил|крыл|fender|翼子板/iu],
  ['grille','body','Grille','格栅',/реш[іеё]тк|grille|格栅/iu],
  ['door-handle','body','Door handle','门把手',/ручк|door handle|门把手/iu],
  ['door-shell','body','Door','车门',/двер|\bdoor\b|车门/iu],
  ['mirror','body','Side mirror','后视镜',/дзеркал|зеркал|mirror|后视镜/iu],
  ['windshield','body','Windshield','挡风玻璃',/лобов|windshield|挡风玻璃/iu],
  ['shock-absorber','suspension','Shock absorber','减震器',/амортизатор|shock absorber|减震器/iu],
  ['control-arm','suspension','Control arm','控制臂',/важіль|рычаг|control arm|控制臂|摆臂/iu],
  ['ball-joint','suspension','Ball joint','球头',/кульов|шаров|ball joint|球头/iu],
  ['brake-pad','brakes','Brake pads','刹车片',/колодк|brake pad|刹车片/iu],
  ['brake-disc','brakes','Brake disc','制动盘',/гальмівн.*диск|тормоз.*диск|brake disc|brake rotor|制动盘/iu],
  ['caliper','brakes','Brake caliper','卡钳',/супорт|суппорт|caliper|卡钳/iu],
  ['alloy-wheel','drivetrain','Wheel','轮圈',/колісн.*диск|кол[её]сн.*диск|\bwheel\b|轮圈/iu],
  ['hub','drivetrain','Wheel hub','轮毂',/маточин|ступиц|hub|轮毂/iu],
  ['radiator','cooling','Radiator','散热器',/радіатор|радиатор|radiator|散热器/iu],
  ['condenser','cooling','AC condenser','空调冷凝器',/конденсор|condenser|冷凝器/iu],
  ['camera','electrical','Camera','摄像头',/камера|camera|摄像头/iu],
  ['oil-filter','service','Oil filter','机油滤清器',/масля.*ф[иі]льтр|oil filter|机油滤/iu],
  ['air-filter','service','Air filter','空气滤清器',/воздуш.*фильтр|повітр.*фільтр|air filter|空气滤/iu],
  ['cabin-filter','service','Cabin filter','空调滤芯',/салон.*ф[иі]льтр|cabin filter|空调滤/iu],
  ['wiper','service','Wiper blade','雨刮片',/двірник|дворник|wiper|雨刮/iu],
];

export function describePart(input) {
  let label = input.label;
  for (const token of [input.brand, input.model[0], String(input.year)]) {
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    label = label.replace(new RegExp(`(^|\\s)${escaped}(?=$|\\s)`, 'giu'), ' ');
  }
  label = label.trim().replace(/\s+/g,' ');
  const type = partTypes.find(([, , , , pattern]) => pattern.test(label));
  const translated = suggestInvoicePart(label);
  if (!type) return { photo: '', category: '', names: [translated.partEn, translated.partZh] };
  const [photo, category, en, zh] = type;
  const position = /передн|\bfront\b|前/u.test(label.toLowerCase()) ? ['Front','前'] :
    /задн|\brear\b|后/u.test(label.toLowerCase()) ? ['Rear','后'] : ['',''];
  return { photo, category, names: [
    translated.partZh && translated.partEn ? translated.partEn.replace(/^./, c => c.toUpperCase()) : [position[0], en].filter(Boolean).join(' '),
    translated.partZh || position[1] + zh,
  ] };
}

const platforms = new Set(['imerimotors.ge','mahina.in.ua','ncars.com.ua','evparts.kiev.ua','kitaec.ua','evparto.com','lanhengautoparts.cn','www.carbody.com']);
export function referenceUrl(value) {
  if (!value) return '';
  try {
    const u = new URL(value);
    if (u.protocol === 'https:' && !u.port && !u.username && !u.password && platforms.has(u.hostname) && u.href.length <= 420) return u.href;
  } catch { /* Invalid URL. */ }
  throw fail('Некоректне посилання на джерело.');
}

const licenses = {
  'CC BY 4.0':'https://creativecommons.org/licenses/by/4.0/',
  'CC BY-SA 4.0':'https://creativecommons.org/licenses/by-sa/4.0/',
  'CC0':'https://creativecommons.org/publicdomain/zero/1.0/',
};
export const photoLicense = name => Object.hasOwn(licenses,name) ? licenses[name] : '';

export function checkedPhoto(photo) {
  if (!photo) return null;
  const { url, source, author, license } = photo;
  let image, origin;
  try { image = new URL(url); origin = new URL(source); } catch { throw fail('Некоректне фото.'); }
  if (image.origin !== 'https://upload.wikimedia.org' || !image.pathname.startsWith('/wikipedia/commons/') ||
      !/\.(?:png|webp|jpe?g)$/i.test(image.pathname) || image.href.length > 560 ||
      origin.origin !== 'https://commons.wikimedia.org' || !origin.pathname.startsWith('/wiki/File:') ||
      origin.href.length > 560 || !photoLicense(license)) throw fail('Це фото не можна додати автоматично.');
  return { url: image.href, source: origin.href, author: field(author,'Автор фото',120), license, licenseUrl: photoLicense(license) };
}

export function publication(input, id, media = null) {
  const item = catalogInput(input);
  const category = input.category;
  if (!Object.hasOwn(categories, category)) throw fail('Оберіть категорію запчастини.');
  const en = field(input.nameEn,'Назва англійською',105);
  const zh = field(input.nameZh,'Назва китайською',105);
  if (!/[a-z]/i.test(en) || /[\p{Script=Cyrillic}\p{Script=Han}]/u.test(en) ||
      !/\p{Script=Han}/u.test(zh) || /\p{Script=Cyrillic}/u.test(zh)) throw fail('Перевірте назви англійською та китайською.');
  const vehicleEn = `${item.brand} ${item.model[0]}`;
  return {
    id, sku: 'LH-'+id.slice(-12).toUpperCase(), dynamic: true, brand:item.brand, model:item.model, year:item.year, price:item.price,
    category, name:[en,zh], source:referenceUrl(input.source), media,
    description:[
      `${en} for ${vehicleEn}, listed for model year ${item.year}. Exact fitment and configuration are confirmed with the quotation.`,
      `${zh}，适用于 ${vehicleEn} ${item.year} 年款。具体适配和配置以报价确认为准。`,
    ],
  };
}

export const catalogSchema = `CREATE TABLE IF NOT EXISTS lanheng_catalog_entries (
  sequence INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE,
  payload TEXT NOT NULL, actor TEXT NOT NULL, hidden INTEGER NOT NULL DEFAULT 0
)`;

async function catalogPayloads(db, dynamic) {
  try {
    const operator = dynamic ? 'LIKE' : 'NOT LIKE';
    const { results } = await db.prepare(`SELECT payload FROM lanheng_catalog_entries WHERE hidden=0 AND id ${operator} 'lh-crm-%' ORDER BY sequence`).all();
    return results.map(row => JSON.parse(row.payload));
  } catch (error) {
    if (/no such table: lanheng_catalog_entries/i.test(error.message)) return [];
    throw error;
  }
}

export const publishedParts = db => catalogPayloads(db,true);
export const photoOverrides = async db => (await catalogPayloads(db,false)).filter(p=>p.media?.asset);

const catalogKey = value => String(value || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
export function findPublishedParts(parts,query) {
  const words=query.trim().split(/\s+/).map(catalogKey).filter(Boolean);
  if (!words.length) return [];
  return parts.filter(p=>{
    const fields=[p.sku,p.oe,p.id,p.brand,...p.model,...p.name].map(catalogKey).join(' ');
    return words.every(word=>fields.includes(word));
  });
}

export async function findStaticParts(fields) {
  const url = 'https://lanhengautoparts.cn/api/static-catalog?' + new URLSearchParams(fields);
  const response = await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(4000)});
  if (!response.ok) { await response.body?.cancel(); throw Error('Static catalog unavailable'); }
  const {parts} = await response.json();
  if (!Array.isArray(parts)) throw Error('Static catalog unavailable');
  return parts;
}
