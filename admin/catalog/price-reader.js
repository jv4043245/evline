import {inflateSync} from './price-inflate.js';
const decode=b=>new TextDecoder().decode(b);
function archive(data){
 const view=new DataView(data.buffer,data.byteOffset,data.byteLength);
 const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true);
 const fail=()=>{throw Error('Перевірте формат ZIP або розмір документа')};
 let i=data.length-22;
 while(i>=0&&i>=data.length-65557&&u32(i)!==0x06054b50)i--;
 if(i<0||u32(i)!==0x06054b50||u16(i+10)>10000)fail();
 let pos=u32(i+16),total=0;
 const entries=new Map();
 for(let n=0;n<u16(i+10);n++){
  if(u32(pos)!==0x02014b50)fail();
  const name=decode(data.subarray(pos+46,pos+46+u16(pos+28)));
  const start=u32(pos+42),len=u32(pos+24),packed=u32(pos+20),method=u16(pos+10);
  total+=len;
  if(u16(pos+8)&1||len>20000000||total>220000000||entries.has(name)||u32(start)!==0x04034b50)fail();
  const offset=start+30+u16(start+26)+u16(start+28);
  if(offset+packed>data.length||![0,8].includes(method))fail();
  let result;
  entries.set(name,()=>{
   if(!result){
    const bytes=data.subarray(offset,offset+packed);
    result=method===8?inflateSync(bytes,{out:new Uint8Array(len)}):bytes;
    if(result.length!==len)fail();
   }
   return result;
  });
  pos+=46+u16(pos+28)+u16(pos+30)+u16(pos+32);
 }
 return entries;
}
const all=(el,tag)=>Array.from(el?.getElementsByTagNameNS('*',tag)||[]);
const first=(el,tag)=>el?.getElementsByTagNameNS('*',tag)[0];
const txt=(el,tag)=>first(el,tag)?.textContent||'';
const attr=(el,key)=>el?.getAttribute(key)||'';
const ref=(el,key)=>el?.getAttribute('r:'+key)||el?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships',key)||'';
function xreader(data){
 const z=archive(data);
 const xml=key=>{
  if(!z.has(key))return null;
  const s=decode(z.get(key)());
  if(/<!DOCTYPE|<!ENTITY/i.test(s))throw Error('Некоректний XML');
  const el=new DOMParser().parseFromString(s,'application/xml');
  if(first(el,'parsererror'))throw Error('Пошкоджений документ');
  return el;
 };
 function rel(path){
  const dir=path.substring(0,path.lastIndexOf('/')+1);
  const doc=xml(dir+'_rels/'+path.slice(dir.length)+'.rels');
  const result=new Map();
  for(const e of all(doc,'Relationship')){
   const t=attr(e,'Target');
   if(attr(e,'TargetMode')==='External'||/[:\\?#]/.test(t))continue;
   const name=new URL(t,'https://local.invalid/'+dir).pathname.slice(1);
   result.set(attr(e,'Id'),name);
  }
  return result;
 }
 const media=new Map();
 function photo(path){
  if(!path||!z.has(path)||! /^(word|xl)\/media\/.*\.(jpe?g|png)$/i.test(path))return null;
  if(!media.has(path))media.set(path,new Blob([z.get(path)()],{type:/png$/i.test(path)?'image/png':'image/jpeg'}));
  return media.get(path);
 }
 const items=[];
 if(z.has('word/document.xml')){
  const key='word/document.xml',doc=xml(key),links=rel(key);
  const ti3=/Leopard\s*3|钛3/i.test(doc.documentElement.textContent);
  for(const [n,tr] of all(doc,'tr').entries()){
   const cells=all(tr,'tc').map(c=>all(c,'t').map(t=>t.textContent).join(' ').trim());
   cells[0]=cells[0]?.replace(/\s/g,'');
   const match=cells[2]?.match(/^(\d+(?:\.\d+)?)\s*(原厂|正厂|品牌)\s*(.+)$/u);
   if(!match||!/^\d{8}-\d\d$/.test(cells[0]))continue;
   items.push({sku:cells[0],brand:ti3?'Fang Cheng Bao':'',model:ti3?'Ti 3':'',name:match[3],price:match[1],quality:match[2],photo:photo(links.get(ref(first(tr,'blip'),'embed'))),source:'DOCX · '+(n+1)});
  }
  return items;
 }
 const shared=all(xml('xl/sharedStrings.xml'),'si').map(si=>all(si,'t').map(t=>t.textContent).join(''));
 const book=xml('xl/workbook.xml'),sheets=rel('xl/workbook.xml');
 for(const [si,e] of all(book,'sheet').entries()){
  const path=sheets.get(ref(e,'id'));
  if(!path||si>=30)continue;
  const doc=xml(path),rels=rel(path);
  const pics=new Map(),rows=new Map();
  for(const d of all(doc,'drawing')){
   const drawing=rels.get(ref(d,'id'));if(!drawing)continue;
   const links=rel(drawing);
   for(const a of xml(drawing)?.documentElement.children||[]){
    const from=first(a,'from'),blip=first(a,'blip');if(!from||!blip)continue;
    const n=Number(txt(from,'row'))+1,col=Number(txt(from,'col'))+1;
    const target=links.get(ref(blip,'embed'));
    if(!pics.has(n))pics.set(n,[]);
    pics.get(n).push({col,target});
   }
  }
  for(const row of all(doc,'row')){
   const n=Number(attr(row,'r')),r={};
   for(const c of all(row,'c')){
    const key=attr(c,'r').replace(/\d/g,''),type=attr(c,'t'),v=txt(c,'v');
    if(first(c,'f'))continue;
    r[key]=(type==='s'?shared[Number(v)]:type==='inlineStr'?all(c,'t').map(t=>t.textContent).join(''):v)?.trim()||'';
   }
   if(Object.values(r).some(Boolean))rows.set(n,r);
  }
  const header=Array.from(rows.values()).slice(0,3).flatMap(r=>Object.values(r)).join(' ');
  const li=liAutoLayout({row:3,cells:new Map(Object.entries(rows.get(3)||{}))});
  for(const [n,r] of rows){
   const item=li ? (n>=li.firstDataRow && li.build(n,new Map(Object.entries(r)),null,'')) : mapRow(r,n,rows,header,attr(e,'name'));
   if(li&&item){
    if(item.sku.includes('/'))item.warning='Кілька кодів в одному рядку';
    if(/1:1|б\/у|拆车/i.test(item.price))item.warning='Звірити стан та варіант';
    if(!/\d/.test(item.sku))item.warning='Звірити буквений код';
   }
   if(!item)continue;
   if(items.length>=5000)throw Error('Розділіть прайс на частини до 5000 рядків');
   const possible=(pics.get(n)||[]).filter(p=>!item.col||item.col===p.col);
   item.source='XLSX · '+(si+1)+' / '+n;
   if(possible.length===1)item.photo=photo(possible[0].target);
   if(possible.length>1)item.warning='Кілька зображень у рядку';
   if(item.brand==='Li Auto' && item.sku.includes('/')){
    for(const sku of item.sku.split('/'))items.push({...item,sku:sku.trim()});
   }else items.push(item);
  }
 }
 // Same BYD quote sometimes appears on a second sheet with a better photo.
 const unique=new Map(),result=[];
 for(const row of items){
  const k=JSON.stringify([row.sku,row.alt,row.cn,row.model,row.price]);
  if(row.alt && unique.has(k)){
   const prior=unique.get(k);
   if(prior.source.split('/')[0]!==row.source.split('/')[0]&&(!prior.quality||!row.quality||prior.quality===row.quality)){
    prior.quality ||= row.quality;
    prior.photo ||= row.photo;continue;
   }
  }
  unique.set(k,row);result.push(row);
 }
 return result;
}
function mapRow(r,n,rows,header,sheet){
 const valid=v=>/^\d{8}-\d\d$/.test(v);
 const amount=v=>/^\d+(\.\d+)?$/.test(v)&&Number(v)>0?v:'';
 if(n<2||/箱号|销售单号|ЗАМОВЛЕННЯ ЗАПЧАСТИН|图片明细/i.test(header))return;
 if(sheet==='物料价格与图片'&&valid(r.C)&&r.D&&amount(r.F)&&/价格/.test(rows.get(2)?.F||'')){
  const [code,...cn]=r.D.split(/[_\s]+/);
  return {sku:r.C,alt:code===r.C?'':code,cn:cn.join(' ')||code,name:r.G,price:r.F,brand:'BYD',model:/海狮06/.test(header)?'Sealion 06 EV':'',col:5};
 }
 if(/重量/.test(header))return;
 if(/^code$/i.test(rows.get(1)?.A)&&/^desc$/i.test(rows.get(1)?.B)&&/^price$/i.test(rows.get(1)?.C)&&r.A&&amount(r.C))return {sku:r.A,name:r.B,price:r.C,warning:'Уточнити модель'};
 if(/^\d[A-Z\d]{1,2}[\dA-Z]{6,15}$/.test(r.F)&&/Каталожный/.test(header)&&r.G&&amount(r.J))return {sku:r.F,name:r.G,price:r.J,quality:r.K,warning:'Уточнити марку і модель'};
 if(/朗逸纯电/.test(header)&&/^[A-Z\d]{7,16}$/.test(r.B)&&(r.D||r.A))return {sku:r.B,brand:'Volkswagen',model:'e-Lavida',cn:r.D||r.A,col:3,price:[amount(r.E)&&'原厂 '+r.E,amount(r.F)&&'OEM '+r.F].filter(Boolean).join(' · ')};
 if(/^AP\d{11}$/.test(r.A)&&amount(r.E)&&r.F&&/[\u4e00-\u9fff]/.test(r.B))return {sku:r.A,cn:r.B,col:3,price:r.E,quality:r.F,warning:'Переставлені код і назва. Звірити модель'};
 if(/^A?P\d{11,13}$/.test(r.B)&&amount(r.E)&&r.F&&/[\u4e00-\u9fff]/.test(r.A))return {sku:r.B,cn:r.A,col:3,price:r.E,quality:r.F,warning:'Уточнити модель та схему'};
 const found=[['C','D','F',5],['E','F','G',4],['F','G','H',5],['D','E','F',3],['B','C','D',5],['B','C','E',4],['A','B','C',4]];
 for(const [s,d,p,col] of found){
  if(!valid(r[s])||!r[d]?.includes('_')||!amount(r[p]))continue;
  if(s==='A'&&!/原厂/.test(header))continue;
  if(!/海狮|宋|元PLUS|唐DM|腾势N9|钛3|Song L|物料编码|Original|原厂/i.test(header))continue;
  const model=[['海狮06','Sealion 06 EV'],['海狮07DM','Sealion 07 DM-i'],['海狮07','Sealion 07 EV'],['元PLUS','Yuan Plus'],['唐DM','Tang DM-p'],['腾势N9','N9'],['钛3','Ti 3'],['Song L','Song L DM-i']].find(([a])=>header.includes(a))?.[1]||'';
  const [alt,...rest]=r[d].split('_');
  const name=sheet==='物料价格与图片'?r.G:[r.A,r.B].find(v=>v&&/[а-яіїє]/i.test(v)&&!/[0-9A-Z]{17}/.test(v)&&v.length<130);
  return {sku:r[s],cn:rest.join('_'),name,alt,price:r[p],quality:/Original|原厂/i.test(header)?'Original / 原厂':'',col,brand:model==='N9'?'Denza':model==='Ti 3'?'Fang Cheng Bao':model?'BYD':'',model,warning:model?'':'Уточнити модель'};
 }
 if(valid(r.C)&&r.B&&amount(r.D)&&/Позначення|ЗАПЧАСТИНИ/i.test(header))return {sku:r.C,name:r.B,price:r.D,warning:'Уточнити модель і призначення суми'};
}
function decodeBytes(bytes){
 if(bytes[0]===0xEF&&bytes[1]===0xBB&&bytes[2]===0xBF)return new TextDecoder('utf-8').decode(bytes.subarray(3));
 if(bytes[0]===0xFF&&bytes[1]===0xFE)return new TextDecoder('utf-16le').decode(bytes.subarray(2));
 if(bytes[0]===0xFE&&bytes[1]===0xFF)return new TextDecoder('utf-16be').decode(bytes.subarray(2));
 return new TextDecoder('utf-8').decode(bytes);
}
function normalizeRow(x){
 const s=v=>typeof v==='string'?v:v==null?'':String(v);
 return {
  sku:s(x.sku).trim(),
  brand:s(x.brand).trim(),
  model:s(x.model).trim(),
  name:s(x.name).trim(),
  cn:s(x.cn).trim(),
  alt:s(x.alt).trim(),
  price:s(x.price).trim(),
  quality:s(x.quality).trim(),
  source:s(x.source).trim(),
  photo:x.photo instanceof Blob?x.photo:null,
  warning:s(x.warning).trim(),
  size:s(x.size).trim()
 };
}

function liAutoLayout(header){
 const cols={};
 for(const [col,text] of header.cells){
  const t=String(text);
  if(/零件号码|part\s*number/i.test(t))cols.sku=col;
  else if(/车型|車型|vehicle/i.test(t))cols.model=col;
  else if(/[Рр]усск|[Нн]азв|[Ии]мя|[Нн]аимен/.test(t))cols.ru=col;
  else if(/chinese|中文名|中文/i.test(t))cols.cn=col;
  else if(/配件图片|图片|照片|photo|picture/i.test(t))cols.photo=col;
  else if(/meas|尺寸|size|dimension/i.test(t))cols.size=col;
  else if(/原件|original/i.test(t))cols.orig=col;
  else if(/品牌|copy/i.test(t))cols.copy=col;
  else if(/\boem\b/i.test(t))cols.oem=col;
 }
 if(!cols.sku||!cols.model||!cols.ru||!cols.cn||!cols.copy||!cols.orig||!cols.oem)return null;
 return {
  firstDataRow:header.row+1,
  build(r,cells,images,sheetName){
   const sku=cells.get(cols.sku);
   if(!sku||!cells.get(cols.ru))return null;
   const rawModel=cells.get(cols.model)||'';
   const model=rawModel.replace(/^(Li\s*Auto|LI\s*AUTO|理想|LIXIANG|Lixiang)\s*/i,'').trim();
   const variants=[];
   if(cols.orig!=null&&cells.get(cols.orig))variants.push('原件: '+cells.get(cols.orig));
   if(cols.copy!=null&&cells.get(cols.copy))variants.push('Copy: '+cells.get(cols.copy));
   if(cols.oem!=null&&cells.get(cols.oem))variants.push('OEM '+cells.get(cols.oem));
   const item=normalizeRow({
    sku,
    brand:'Li Auto',
    model,
    name:cells.get(cols.ru),
    cn:cells.get(cols.cn),
    alt:'',
    price:variants.join('; '),
    quality:'За колонками прайсу',
    source:sheetName+' r'+r,
    photo:null,
    warning:'',
    size:cells.get(cols.size)
   });
   item.col=cols.photo?cols.photo.charCodeAt(0)-64:5;
   return item;
  }
 };
}

function readCsv(text){
 const lines=splitCsvLines(text);
 if(!lines.length)return [];
 const delim=detectDelim(lines[0]);
 const header=parseCsvRow(lines[0],delim).map(x=>String(x).trim().toLowerCase());
 const map=mapCsvHeader(header);
 if(map.sku==null||(map.name==null&&map.cn==null))throw Error('CSV: потрібні SKU і назва');
 const rows=[];
 for(let i=1;i<lines.length;i++){
  const line=lines[i];
  if(!line.trim())continue;
  const cells=parseCsvRow(line,delim);
  if(cells.every(c=>!String(c).trim()))continue;
  const row=buildCsvRow(cells,map,i+1);
  if(row)rows.push(row);
 }
 return rows;
}
function detectDelim(firstLine){
 const semi=(firstLine.match(/;/g)||[]).length;
 const comma=(firstLine.match(/,/g)||[]).length;
 const tab=(firstLine.match(/\t/g)||[]).length;
 if(tab>=semi&&tab>=comma&&tab>0)return '\t';
 return semi>comma?';':',';
}
function splitCsvLines(text){
 const lines=[];
 let cur='',inQ=false;
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(c==='"'){
   if(inQ&&text[i+1]==='"'){cur+='""';i++}
   else{inQ=!inQ;cur+=c}
  }else if((c==='\n'||c==='\r')&&!inQ){
   if(c==='\r'&&text[i+1]==='\n')i++;
   lines.push(cur);cur='';
  }else cur+=c;
 }
 if(inQ)throw Error('Незакриті лапки в CSV');
 if(cur!=='')lines.push(cur);
 return lines;
}
function parseCsvRow(line,delim){
 const cells=[];
 let cur='',inQ=false;
 for(let i=0;i<line.length;i++){
  const c=line[i];
  if(inQ){
   if(c==='"'&&line[i+1]==='"'){cur+='"';i++}
   else if(c==='"')inQ=false;
   else cur+=c;
  }else{
   if(c==='"')inQ=true;
   else if(c===delim){cells.push(cur);cur=''}
   else cur+=c;
  }
 }
 cells.push(cur);
 return cells;
}
function mapCsvHeader(header){
 const aliases={
  sku:['sku','артикул','артікул','код','номер','part','partnumber','part number','номер детали','номер деталі','零件号码','零件号','编码','编号'],
  brand:['brand','бренд','марка','производитель','виробник','make'],
  model:['model','модель','car','авто','vehicle','авто модель','автомобиль','автомобіль','车型'],
  name:['name','название','назва','наименование','наименований','найменування','описание','опис','description','part name','назва деталі','название детали','название запчасти'],
  price:['price','цена','ціна','стоимость','вартість','价格','单价','cost','amount'],
  quality:['quality','качество','якість','grade','sort','copy','оригинал','оригінал','копия','копія'],
  cn:['cn','chinese','chinese name','китайское','китайська','китайське','中文','中文名','原文'],
  alt:['alt','альт','альтернативный','альтернативний','альтернативное','альтернативне','второй номер','другой номер','oem','oem number','additional','доп номер','доп. номер']
 };
 const map={};
 for(let i=0;i<header.length;i++){
  const h=header[i];
  if(!h)continue;
  for(const [key,list] of Object.entries(aliases)){
   if(map[key]!=null)continue;
   if(list.includes(h)){map[key]=i;break}
  }
 }
 return map;
}
function buildCsvRow(cells,map,rowNum){
 const get=key=>map[key]!=null?String(cells[map[key]]||'').trim():'';
 const sku=get('sku');
 if(!sku)return null;
 return normalizeRow({
  sku,
  brand:get('brand'),
  model:get('model'),
  name:get('name'),
  cn:get('cn'),
  alt:get('alt'),
  price:get('price'),
  quality:get('quality'),
  source:'CSV r'+rowNum,
  photo:null,
  warning:'',
  size:''
 });
}

export async function readPriceFile(file){
 if(!file||typeof file.arrayBuffer!=='function')throw Error('Файл не вибрано');
 if(file.size>90000000||(/\.csv$/i.test(file.name)&&file.size>8000000))throw Error('Завеликий файл (XLSX і DOCX до 85 МБ, CSV до 7 МБ)');
 if(/\.csv$/i.test(file.name))return readCsv(decodeBytes(new Uint8Array(await file.arrayBuffer())));
 if(!/\.(xlsx|docx)$/i.test(file.name))throw Error('Потрібен XLSX, DOCX або CSV');
 return xreader(new Uint8Array(await file.arrayBuffer()));
}
