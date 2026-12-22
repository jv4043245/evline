// One versioned set per order: prices and publication switches change atomically.
const schema = `CREATE TABLE IF NOT EXISTS order_catalog (
  order_id TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL,
  updated_at TEXT NOT NULL,
  actor TEXT NOT NULL,
  data_json TEXT NOT NULL
)`;
const fail = (message,status=400) => Object.assign(new Error(message),{status});
const categories = new Set(['body','light','glass','chassis','other']);
const clean = value => typeof value==='string' ? value.trim().replace(/\s+/g,' ') : '';

function field(value,max,required=false) {
  const s=clean(value);
  if ((required && !s) || s.length>max) throw fail('Перевірте марку, модель та назву деталі.');
  if (/[<>@]|https?:|www\.|(?:^|\W)[a-z0-9]{17}(?![a-z0-9])|(?:\+?38[\s()-]*)?0(?:[\s()-]*\d){9}|\+\d(?:[\s()-]*\d){7,}|(?:телефон|клієнт|клиент|адрес|менеджер|viber|telegram|whatsapp|vin\b)/iu.test(s))
    throw fail('Приберіть контакти, VIN, адреси та службові дані з назви.');
  return s;
}

export function catalogData(input) {
  if (!input || !Array.isArray(input.items) || input.items.length>80)
    throw fail('Можна зберегти до 80 позицій.');
  const visible=input.items.some(row=>row?.published===true);
  const brand=field(input.brand,36,visible), model=field(input.model,55,visible);
  const names=new Set();
  const items=input.items.map(row=>{
    if (!row || typeof row.published!=='boolean' || !categories.has(row.category))
      throw fail('Перевірте категорію та видимість деталі.');
    const title=field(row.title,140,true), ru=field(row.ru,140), en=field(row.en,140);
    const price=String(row.price??'').trim().replace(',','.');
    if ((price || row.published) && (!/^\d{1,8}(?:\.\d{1,2})?$/.test(price) || Number(price)<=0))
      throw fail('Для публікації потрібна ціна за одиницю у грн, більша за нуль.');
    const key=title.toLowerCase();
    if(row.published && names.has(key)) throw fail('Дві однакові назви для сайту. Уточніть назви або залиште одну.');
    if(row.published) names.add(key);
    return {title,ru,en,category:row.category,price:price?Number(price).toFixed(2):'',published:row.published};
  });
  return {brand,model,items};
}

async function order(db,id) {
  const found=await db.prepare("SELECT car,item_name FROM orders WHERE id=? AND type='parts'").bind(id).first();
  if (!found) throw fail('Замовлення запчастин не знайдено.',404);
  return found;
}

const suggested = value => {
  try { return field(value,140); } catch { return ''; }
};
function suggestCategory(title) {
  if (/фар[аиу]|ліхтар|фонар|light/i.test(title)) return 'light';
  if (/скл[оа]|стекл|glass/i.test(title)) return 'glass';
  if (/аморт|рычаг|важіл|диск|колод|гальм|тормоз|суп+орт/i.test(title)) return 'chassis';
  if (/бампер|капот|крыл|крил|двер|кузов|наклад/i.test(title)) return 'body';
  return 'other';
}

export async function loadCatalog(db,id) {
  const source=await order(db,id);
  await db.prepare(schema).run();
  const existing=await db.prepare('SELECT revision,data_json FROM order_catalog WHERE order_id=?').bind(id).first();
  if (existing) return {...JSON.parse(existing.data_json),revision:existing.revision};
  const vehicle=suggested(source.car);
  const car=vehicle.match(/^(Li Auto|Lynk\s*&\s*Co|\S+)\s+(.+)$/i);
  const brand=(car?.[1]||vehicle).slice(0,36), model=car?.[2]?.slice(0,55)||'';
  // Never fall back to an order total, payment, supplier cost or CRM notes.
  const lines=(await db.prepare('SELECT title,unit_price_uah FROM order_items WHERE order_id=? ORDER BY created_at,id').bind(id).all()).results;
  let parts=lines.map(r=>({title:r.title,price:r.unit_price_uah}));
  if (!parts.length) {
    const documents=await db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='order_documents'").first();
    const ready=documents && await db.prepare("SELECT data_json FROM order_documents WHERE order_id=? AND status='ready' ORDER BY revision DESC LIMIT 1").bind(id).first();
    parts=ready?JSON.parse(ready.data_json).items||[]:[];
  }
  if (!parts.length) parts=String(source.item_name||'').split(/[\n;]+|,\s+|\s+\+\s+/).filter(Boolean).map(title=>({title}));
  const items=parts.slice(0,80).map(row=>{
    const title=suggested(row.title);
    return {title,category:suggestCategory(title),ru:'',en:'',price:Number(row.price)>0?Number(row.price).toFixed(2):'',published:false};
  });
  return {revision:0,brand,model,items};
}

export async function saveCatalog(db,id,user,input) {
  await order(db,id);
  const data=catalogData(input);
  const rev=input.revision;
  if(!Number.isSafeInteger(rev)||rev<0)throw fail('Оновіть дані замовлення.');
  await db.prepare(schema).run();
  const args=[JSON.stringify(data),new Date().toISOString(),user,id];
  const result=rev===0
    ?await db.prepare('INSERT INTO order_catalog(data_json,updated_at,actor,order_id,revision) VALUES (?,?,?,?,1) ON CONFLICT(order_id) DO NOTHING').bind(...args).run()
    :await db.prepare('UPDATE order_catalog SET data_json=?, updated_at=?, actor=?, revision=revision+1 WHERE order_id=? AND revision=?').bind(...args,rev).run();
  if(!result.meta.changes)throw fail('Каталог уже змінили. Закрийте та відкрийте його знову.',409);
  return {...data,revision:rev+1};
}

export async function publishedCatalog(db) {
  let rows;
  try {
    rows=(await db.prepare(`SELECT c.data_json FROM order_catalog c JOIN orders o ON c.order_id=o.id
      WHERE o.type='parts' ORDER BY c.updated_at DESC,c.order_id`).all()).results;
  } catch(e) {
    if(/no such table: (?:main\.)?order_catalog\b/i.test(e.message))return [];
    throw e;
  }
  // Only explicitly published fields. Newest match wins for repeat orders.
  const seen=new Set(),result=[];
  for(const row of rows){
    const {brand,model,items}=JSON.parse(row.data_json);
    for(const item of items){
      if(item.published!==true||!(Number(item.price)>0))continue;
      const key=JSON.stringify([brand,model,item.title]).toLowerCase();
      if(seen.has(key))continue;
      seen.add(key);
      result.push({brand,model,category:item.category,names:[item.title,item.ru||item.title,item.en||item.title],uah:Number(item.price)});
    }
  }
  return result;
}
