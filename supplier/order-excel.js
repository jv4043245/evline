// Loaded only when the supplier chooses Excel. Files never leave the browser.
import {fixed} from './prices.js?v=1';
import './vendor/fflate-0.8.2.js';
const {strToU8,strFromU8,zipSync,unzipSync}=self.fflate;
const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const relationships=(type,path)=>`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/${type}" Target="${path}"/></Relationships>`;
const clean=value=>String(value).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function workbook(items,rate=0,date=""){
  const usd=Number.isFinite(rate)&&rate>0;
  const table=[['询价单 / ID','配件 / Part','数量 / Qty','单价 / CNY'],...items.map(i=>[i.id,i.name,i.qty,i.unit])];
  if(usd)table.forEach((row,i)=>row.push(i?'':'参考 USD ≈ · '+date));
  const rows=table.map((row,i)=>`<row r="${i+1}">${row.map((value,col)=>{
    const ref=String.fromCharCode(col+65)+(i+1);
    if(i&&col===4){
      const unit=row[3],cell='D'+(i+1);
      const cached=unit===''?'':fixed(Number(unit)*rate);
      return `<c r="${ref}"${unit===''?' t="str"':''}><f>IF(${cell}="","",ROUND(${cell}*${rate},2))</f><v>${cached}</v></c>`;
    }
    if(i&&col>1)return value===''?`<c r="${ref}"/>`:`<c r="${ref}"><v>${Number(value)}</v></c>`;
    return `<c r="${ref}" t="inlineStr"><is><t>${clean(value)}</t></is></c>`;
  }).join('')}</row>`).join('');
  return zipSync({
    '[Content_Types].xml':strToU8(`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`),
    '_rels/.rels':strToU8(relationships('officeDocument','xl/workbook.xml')),
    'xl/workbook.xml':strToU8(`<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets><sheet name="EVLine" sheetId="1" r:id="rId1"/></sheets></workbook>`),
    'xl/_rels/workbook.xml.rels':strToU8(relationships('worksheet','worksheets/sheet1.xml')),
    'xl/worksheets/sheet1.xml':strToU8(`<worksheet xmlns="${ns}"><cols><col min="1" max="1" width="20" customWidth="1"/><col min="2" max="2" width="54" customWidth="1"/><col min="3" max="4" width="18" customWidth="1"/><col min="5" max="5" width="30" customWidth="1"/></cols><sheetData>${rows}</sheetData></worksheet>`)
  });
}
function check(condition){if(!condition)throw Error('Invalid workbook')}
const nodes=(el,name)=>Array.from(el.getElementsByTagNameNS('*',name));
function parse(data){
  const xml=strFromU8(data);
  check(!/<!DOCTYPE|<!ENTITY/i.test(xml));
  const doc=new DOMParser().parseFromString(xml,'application/xml');
  check(!doc.querySelector('parsererror'));return doc;
}
export function readPrices(bytes,items){
  check(bytes.length<=2e6);
  let budget=4e6;
  const sheet='xl/worksheets/sheet1.xml',shared='xl/sharedStrings.xml';
  const parts=unzipSync(bytes,{filter:file=>{
    if(![sheet,shared].includes(file.name))return false;
    budget-=file.originalSize;check(budget>=0&&file.originalSize>0);
    return true;
  }});
  const strings=parts[shared]?nodes(parse(parts[shared]),'si').map(x=>x.textContent):[];
  const doc=parse(parts[sheet]);
  // E is an estimate only. Never read its formula or cached value as a bid.
  const expected=new Map(items.map(i=>[i.id,i])),prices=new Map();
  for(const row of nodes(doc,'row').slice(1)){
    const values={};
    for(const cell of nodes(row,'c')){
      if(/^E\d+$/.test(cell.getAttribute('r')))continue;
      check(!nodes(cell,'f').length);
      const value=nodes(cell,'v')[0]?.textContent||'',type=cell.getAttribute('t');
      values[cell.getAttribute('r').replace(/\d/g,'')]=type==='inlineStr'?cell.textContent:type==='s'?strings[Number(value)]:value;
    }
    const id=values.A,unit=String(values.D||'').trim().replace(',','.');
    if(!id&&!unit)continue;
    const item=expected.get(id);
    check(item&&!prices.has(id)&&Number(values.C)===item.qty&&values.B===cleanForComparison(item.name));
    check(!unit||(/^\d{1,7}(?:\.\d{1,2})?$/.test(unit)&&Number(unit)>0));
    prices.set(id,unit);
  }
  check(prices.size===items.length&&[...prices.values()].some(Boolean));
  return prices;
}
function cleanForComparison(value){return String(value).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/\r\n?/g,'\n')}
