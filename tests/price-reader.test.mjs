import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {zipSync,strToU8} from 'fflate';
globalThis.self=globalThis;
globalThis.DOMParser=new JSDOM('').window.DOMParser;
const {readPriceFile}=await import('../admin/catalog/price-reader.js');
test('CSV prices with newlines, Cyrillic header and decimal comma',async()=>{
 const [p]=await readPriceFile(new File(['Артикул;Назва;Ціна;Марка\nTEST-001;"Ліва\nфара";"2,50";Test'], 'a.csv'));
 assert.equal(p.price,'2,50');assert.equal(p.brand,'Test');assert.equal(p.name,'Ліва\nфара');
 await assert.rejects(readPriceFile(new File(['not a spreadsheet'],'a.xlsx')));
});
const xml=(row,n)=>'<row r="'+n+'">'+row.map((s,i)=>'<c r="'+String.fromCharCode(65+i)+n+'" t="inlineStr"><is><t>'+s+'</t></is></c>').join('')+'</row>';
function book(body){
 return new File([zipSync({'xl/workbook.xml':strToU8('<sheets xmlns:r="urn:test"><sheet r:id="r1" name="Sheet1"/></sheets>'),
 'xl/_rels/workbook.xml.rels':strToU8('<Relationships><Relationship Id="r1" Target="worksheets/sheet1.xml"/></Relationships>'),
 'xl/worksheets/sheet1.xml':strToU8('<worksheet><sheetData>'+body+'</sheetData></worksheet>')})],'example.xlsx');
}
test('supplier columns retain variants without setting a currency',async()=>{
 const rows=await readPriceFile(book(xml(['part number','vehicle type','Русское название','Chinese name','photo','size','original','Copy','OEM'],3)+xml(['AAA-123456','L6','Фара','大灯','','','1:1 100','80','90'],4)));
 assert.equal(rows.length,1);assert.equal(rows[0].model,'L6');
 assert.match(rows[0].price,/1:1 100.*80.*90/);assert.ok(rows[0].warning);assert.equal(rows[0].cc,undefined);
});
test('never map box quantities and dimensions as unit prices',async()=>{
 const rows=await readPriceFile(book(xml(['配件编号','配件名称','打印车型','数量','箱号','重量'],1)+xml(['12345678-00','EX-123_前门','元PLUS','1','2','150'],2)));
 assert.equal(rows.length,0);
});
function makeFile(bytes,name,type){
 return new File([bytes],name,{type:type||''});
}
function encode(text){
 return new TextEncoder().encode(text);
}

// Мінімальний STORE-метод ZIP (без стиснення) — щоб не викликати inflateSync.
function buildStoreZip(entries){
 const enc=new TextEncoder();
 const parts=[];
 const centrals=[];
 let offset=0;
 for(const e of entries){
  const nameBytes=enc.encode(e.name);
  const data=e.bytes instanceof Uint8Array?e.bytes:encode(String(e.bytes));
  const local=new Uint8Array(30+nameBytes.length);
  const lv=new DataView(local.buffer);
  lv.setUint32(0,0x04034b50,true);
  lv.setUint16(4,20,true);
  lv.setUint16(6,0,true);
  lv.setUint16(8,0,true);
  lv.setUint16(10,0,true);
  lv.setUint16(12,0,true);
  lv.setUint32(14,0,true);
  lv.setUint32(18,data.length,true);
  lv.setUint32(22,data.length,true);
  lv.setUint16(26,nameBytes.length,true);
  lv.setUint16(28,0,true);
  local.set(nameBytes,30);
  const localOffset=offset;
  parts.push(local,data);
  offset+=local.length+data.length;
  const central=new Uint8Array(46+nameBytes.length);
  const cv=new DataView(central.buffer);
  cv.setUint32(0,0x02014b50,true);
  cv.setUint16(4,20,true);
  cv.setUint16(6,20,true);
  cv.setUint16(8,0,true);
  cv.setUint16(10,0,true);
  cv.setUint16(12,0,true);
  cv.setUint16(14,0,true);
  cv.setUint32(16,0,true);
  cv.setUint32(20,data.length,true);
  cv.setUint32(24,data.length,true);
  cv.setUint16(28,nameBytes.length,true);
  cv.setUint16(30,0,true);
  cv.setUint16(32,0,true);
  cv.setUint16(34,0,true);
  cv.setUint16(36,0,true);
  cv.setUint32(38,0,true);
  cv.setUint32(42,localOffset,true);
  central.set(nameBytes,46);
  centrals.push(central);
 }
 const cdOffset=offset;
 let cdSize=0;
 for(const c of centrals){parts.push(c);cdSize+=c.length;offset+=c.length}
 const eocd=new Uint8Array(22);
 const ev=new DataView(eocd.buffer);
 ev.setUint32(0,0x06054b50,true);
 ev.setUint16(4,0,true);
 ev.setUint16(6,0,true);
 ev.setUint16(8,centrals.length,true);
 ev.setUint16(10,centrals.length,true);
 ev.setUint32(12,cdSize,true);
 ev.setUint32(16,cdOffset,true);
 ev.setUint16(20,0,true);
 parts.push(eocd);
 const total=parts.reduce((s,p)=>s+p.length,0);
 const out=new Uint8Array(total);
 let p=0;
 for(const part of parts){out.set(part,p);p+=part.length}
 return out;
}

const WB_RELS=`<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
 <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
 <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>
</Relationships>`;

function workbook(name){
 return `<?xml version="1.0" encoding="UTF-8"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
 <sheets><sheet name="${name}" sheetId="1" r:id="rId1"/></sheets>
</workbook>`;
}
function sharedStrings(list){
 const si=list.map(v=>`<si><t xml:space="preserve">${v.replace(/&/g,'&amp;').replace(/</g,'&lt;')}</t></si>`).join('');
 return `<?xml version="1.0" encoding="UTF-8"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${list.length}" uniqueCount="${list.length}">${si}</sst>`;
}
function sheet(rows,{withDrawing}={}){
 const body=rows.map(r=>{
  const cells=r.cells.map(c=>{
   if(c==null)return '';
   if(c.formula)return `<c r="${c.ref}"><f>${c.formula}</f><v>${c.v}</v></c>`;
   if(c.t==='s')return `<c r="${c.ref}" t="s"><v>${c.v}</v></c>`;
   if(c.t==='inline')return `<c r="${c.ref}" t="inlineStr"><is><t>${c.v}</t></is></c>`;
   return `<c r="${c.ref}"><v>${c.v}</v></c>`;
  }).join('');
  return `<row r="${r.r}">${cells}</row>`;
 }).join('');
 const draw=withDrawing?'<drawing r:id="rId10"/>':'';
 return `<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
 <sheetData>${body}</sheetData>${draw}</worksheet>`;
}

test('CSV з UA/RU/EN заголовками: артикул, бренд, ціна, якість, альт',async()=>{
 const csv='артикул;бренд;модель;назва;ціна;якість;中文;альт\n'
  +'LAA-28030031;Li Auto;L6;Передній бампер;700 CNY;оригінал;前保险杠;ALT-1\n'
  +'27680017-00;BYD;;;120;копія;转向柱;\n';
 const rows=await readPriceFile(makeFile(encode('﻿'+csv),'prices.csv'));
 assert.equal(rows.length,2);
 const [a,b]=rows;
 assert.equal(a.sku,'LAA-28030031');
 assert.equal(a.brand,'Li Auto');
 assert.equal(a.model,'L6');
 assert.equal(a.name,'Передній бампер');
 assert.equal(a.cn,'前保险杠');
 assert.equal(a.alt,'ALT-1');
 assert.equal(a.price,'700 CNY');
 assert.equal(a.quality,'оригінал');
 assert.equal(a.source,'CSV r2');
 assert.equal(a.photo,null);
 for(const k of ['sku','brand','model','name','cn','alt','price','quality','source','warning','size'])
  assert.equal(typeof a[k],'string','рядок у полі '+k);
 assert.equal(b.sku,'27680017-00');
 assert.equal(b.brand,'BYD');
 assert.equal(b.cn,'转向柱');
});

test('CSV: формули не виконуються, зберігаються як текст',async()=>{
 const csv='SKU,price,name\nPART-1,"=SUM(1+1)","=HYPERLINK(""x"",""y"")"\n';
 const rows=await readPriceFile(makeFile(encode(csv),'f.csv'));
 assert.equal(rows[0].price,'=SUM(1+1)');
 assert.equal(rows[0].name,'=HYPERLINK("x","y")');
});

test('XLSX Li Auto: варіанти ціни окремо, бренд Li Auto, модель без марки',async()=>{
 const strings=[
  '零件号码（part number）','车型（vehicle type）','Русское название','Chinese name',
  '配件图片','MEAS(CM) L×W×H=KG','原件（original）','品牌（Copy）','OEM',
  'LAA-28030031','Li Auto L6','Передний бампер','前保险杠','220*80*73=7','按原件1:1 700'
 ];
 const sh=sheet([
  {r:3,cells:[
   {ref:'A3',t:'s',v:0},{ref:'B3',t:'s',v:1},{ref:'C3',t:'s',v:2},{ref:'D3',t:'s',v:3},
   {ref:'E3',t:'s',v:4},{ref:'F3',t:'s',v:5},{ref:'G3',t:'s',v:6},{ref:'H3',t:'s',v:7},{ref:'I3',t:'s',v:8}
  ]},
  {r:4,cells:[
   {ref:'A4',t:'s',v:9},{ref:'B4',t:'s',v:10},{ref:'C4',t:'s',v:11},{ref:'D4',t:'s',v:12},
   {ref:'F4',t:'s',v:13},{ref:'G4',t:'s',v:14},{ref:'H4',v:'220'},{ref:'I4',v:'350'}
  ]}
 ]);
 const zip=buildStoreZip([
  {name:'xl/_rels/workbook.xml.rels',bytes:encode(WB_RELS)},
  {name:'xl/workbook.xml',bytes:encode(workbook('Li Auto L7'))},
  {name:'xl/sharedStrings.xml',bytes:encode(sharedStrings(strings))},
  {name:'xl/worksheets/sheet1.xml',bytes:encode(sh)}
 ]);
 const rows=await readPriceFile(makeFile(zip,'li-auto.xlsx'));
 assert.equal(rows.length,1);
 const r=rows[0];
 assert.equal(r.sku,'LAA-28030031');
 assert.equal(r.brand,'Li Auto');
 assert.equal(r.model,'L6');
 assert.equal(r.name,'Передний бампер');
 assert.equal(r.cn,'前保险杠');
 assert.equal(r.size,'220*80*73=7');
 assert.match(r.price,/原件.*按原件1:1 700/);
 assert.match(r.price,/Copy.*220/);
 assert.match(r.price,/OEM.*350/);
 assert.equal(r.source,'XLSX · 1 / 4');
 assert.equal(r.photo,null);
});

test('XLSX BYD 物料价格与图片: alt-код у назві, логістичні колонки ігноруються',async()=>{
 const strings=[
  '序号','物料编码','物料库名称 (код_中文)','图片','价格 CNY','перевод','物流 freight','重量 kg',
  '27680017-00','27680017-00 转向柱','Колонка рульова','1200','0.8'
 ];
 const sh=sheet([
  {r:2,cells:[
   {ref:'B2',t:'s',v:0},{ref:'C2',t:'s',v:1},{ref:'D2',t:'s',v:2},
   {ref:'E2',t:'s',v:3},{ref:'F2',t:'s',v:4},{ref:'G2',t:'s',v:5},
   {ref:'H2',t:'s',v:6},{ref:'I2',t:'s',v:7}
  ]},
  {r:3,cells:[
   {ref:'C3',t:'s',v:8},{ref:'D3',t:'s',v:9},
   {ref:'F3',t:'s',v:11},{ref:'G3',t:'s',v:10},
   {ref:'H3',v:'450'},{ref:'I3',v:'1.2'}
  ]}
 ]);
 const zip=buildStoreZip([
  {name:'xl/_rels/workbook.xml.rels',bytes:encode(WB_RELS)},
  {name:'xl/workbook.xml',bytes:encode(workbook('物料价格与图片'))},
  {name:'xl/sharedStrings.xml',bytes:encode(sharedStrings(strings))},
  {name:'xl/worksheets/sheet1.xml',bytes:encode(sh)}
 ]);
 const rows=await readPriceFile(makeFile(zip,'byd.xlsx'));
 assert.equal(rows.length,1);
 const r=rows[0];
 assert.equal(r.sku,'27680017-00');
 assert.equal(r.brand,'BYD');
 assert.equal(r.model,'');
 assert.equal(r.cn,'转向柱');
 assert.equal(r.alt,''); // alt-код дублює sku → не записуємо
 assert.equal(r.name,'Колонка рульова');
 assert.equal(r.price,'1200');
 assert.equal(r.source,'XLSX · 1 / 3');
});

test('XLSX BYD generic: код 12345678-00 поруч із 中文 і ціна на тому ж рядку',async()=>{
 const strings=[
  'code','desc','price','freight',
  '12345678-00','Передня фара','передня фара','680','40'
 ];
 const sh=sheet([
  {r:1,cells:[
   {ref:'A1',t:'s',v:0},{ref:'B1',t:'s',v:1},
   {ref:'C1',t:'s',v:2},{ref:'D1',t:'s',v:3}
  ]},
  {r:2,cells:[
   {ref:'A2',t:'s',v:4},{ref:'B2',t:'s',v:5},
   {ref:'C2',t:'s',v:7},{ref:'D2',t:'s',v:8}
  ]}
 ]);
 const zip=buildStoreZip([
  {name:'xl/_rels/workbook.xml.rels',bytes:encode(WB_RELS)},
  {name:'xl/workbook.xml',bytes:encode(workbook('BYD-generic'))},
  {name:'xl/sharedStrings.xml',bytes:encode(sharedStrings(strings))},
  {name:'xl/worksheets/sheet1.xml',bytes:encode(sh)}
 ]);
 const rows=await readPriceFile(makeFile(zip,'byd-gen.xlsx'));
 assert.equal(rows.length,1);
 assert.equal(rows[0].sku,'12345678-00');
 assert.equal(rows[0].name,'Передня фара');
 assert.equal(rows[0].price,'680'); // ціна без freight
});

test('XLSX з вбудованим PNG: Blob image/png повертається у photo',async()=>{
 const strings=['零件号码（part number）','车型','Русское название','Chinese name','配件图片','MEAS','原件','品牌','OEM','LAA-1','L7','Фара','大灯','50*30*20','600'];
 const sh=sheet([
  {r:3,cells:[
   {ref:'A3',t:'s',v:0},{ref:'B3',t:'s',v:1},{ref:'C3',t:'s',v:2},{ref:'D3',t:'s',v:3},
   {ref:'E3',t:'s',v:4},{ref:'F3',t:'s',v:5},{ref:'G3',t:'s',v:6},{ref:'H3',t:'s',v:7},{ref:'I3',t:'s',v:8}
  ]},
  {r:4,cells:[
   {ref:'A4',t:'s',v:9},{ref:'B4',t:'s',v:10},{ref:'C4',t:'s',v:11},{ref:'D4',t:'s',v:12},
   {ref:'F4',t:'s',v:13},{ref:'G4',t:'s',v:14}
  ]}
 ],{withDrawing:true});
 const sheetRels=`<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
 <Relationship Id="rId10" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>
</Relationships>`;
 const drawing=`<?xml version="1.0" encoding="UTF-8"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
 <xdr:twoCellAnchor>
  <xdr:from><xdr:col>4</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>3</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>
  <xdr:to><xdr:col>5</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>4</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>
  <xdr:pic><xdr:nvPicPr><xdr:cNvPr id="1" name="img"/><xdr:cNvPicPr/></xdr:nvPicPr>
   <xdr:blipFill><a:blip r:embed="rId1"/></xdr:blipFill>
   <xdr:spPr/></xdr:pic><xdr:clientData/>
 </xdr:twoCellAnchor>
</xdr:wsDr>`;
 const drawingRels=`<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
 <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"/>
</Relationships>`;
 const pngSignature=new Uint8Array([137,80,78,71,13,10,26,10,0,1,2,3,4,5,6,7]);
 const zip=buildStoreZip([
  {name:'xl/_rels/workbook.xml.rels',bytes:encode(WB_RELS)},
  {name:'xl/workbook.xml',bytes:encode(workbook('Фото'))},
  {name:'xl/sharedStrings.xml',bytes:encode(sharedStrings(strings))},
  {name:'xl/worksheets/sheet1.xml',bytes:encode(sh)},
  {name:'xl/worksheets/_rels/sheet1.xml.rels',bytes:encode(sheetRels)},
  {name:'xl/drawings/drawing1.xml',bytes:encode(drawing)},
  {name:'xl/drawings/_rels/drawing1.xml.rels',bytes:encode(drawingRels)},
  {name:'xl/media/image1.png',bytes:pngSignature}
 ]);
 const rows=await readPriceFile(makeFile(zip,'with-photo.xlsx'));
 assert.equal(rows.length,1);
 const r=rows[0];
 assert.ok(r.photo instanceof Blob,'photo має бути Blob');
 assert.equal(r.photo.type,'image/png');
 assert.equal(r.photo.size,pngSignature.length);
 assert.equal(r.source,'XLSX · 1 / 4');
 assert.equal(r.brand,'Li Auto');
 assert.equal(r.model,'L7');
});

test('ZIP: рядок без End-Of-Central-Directory відхиляється',async()=>{
 const broken=new Uint8Array([0x50,0x4b,0x03,0x04,0,0,0,0,0,0,0,0]);
 await assert.rejects(()=>readPriceFile(makeFile(broken,'x.xlsx')),/ZIP|пошкоджений|End-Of/i);
});

test('Файл понад ліміт відхиляється до розпаковки',async()=>{
 const big=new Uint8Array(1024);
 const fakeLarge={
  size:200*1024*1024,
  name:'big.xlsx',
  arrayBuffer:async()=>big.buffer
 };
 await assert.rejects(()=>readPriceFile(fakeLarge),/МБ/);
});

test('Без файлу — зрозуміле повідомлення',async()=>{
 await assert.rejects(()=>readPriceFile(null),/Файл/);
 await assert.rejects(()=>readPriceFile(undefined),/Файл/);
});
