// All decoding and OCR take place on this device. Only candidate fields go back to CRM.
const path='/admin/catalog/local/';
let worker;
async function pixels(canvas){
 if(!worker){
  const {default:T}=await import(path+'tesseract.esm.min.js');
  worker=await T.createWorker('eng+chi_sim',1,{workerPath:path+'worker.min.js',
    workerBlobURL:false,corePath:location.origin+path+'tesseract-core-lstm.wasm.js',
    langPath:location.origin+path,cacheMethod:'none'});
 }
 return (await worker.recognize(canvas)).data.text;
}
export async function release(){
 if(worker)await worker.terminate();
 worker=undefined;
}
function surface(w,h){
 const scale=Math.min(2400/Math.max(w,h),2);
 const c=document.createElement('canvas');
 c.width=Math.ceil(w*scale);c.height=Math.ceil(h*scale);
 const ctx=c.getContext('2d');
 ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
 return {c,ctx,scale};
}
async function decode(blob){
 if(blob.type==='application/pdf'){
  const pdf=await import(path+'pdf.min.mjs');
  pdf.GlobalWorkerOptions.workerSrc=path+'pdf.worker.min.mjs';
  const doc=await pdf.getDocument({data:new Uint8Array(await blob.arrayBuffer()),isEvalSupported:false,useWasm:false,disableFontFace:true}).promise;
  try{
   if(doc.numPages>6)throw Error('manual');
   const pages=[];
   for(let i=1;i<=doc.numPages;i++){
    const page=await doc.getPage(i),{width,height}=page.getViewport({scale:1});
    const txt=(await page.getTextContent()).items.map(x=>x.str+(x.hasEOL?'\n':' ')).join('');
    if(/[A-Z0-9]{7,}/i.test(txt)){pages.push(txt);continue}
    const {ctx,c,scale}=surface(width,height);
    await page.render({canvasContext:ctx,viewport:page.getViewport({scale})}).promise;
    pages.push(await pixels(c));
   }
   return pages.join('\n');
  }finally{await doc.destroy()}
 }
 const img=await createImageBitmap(blob);
 const {c,ctx}=surface(img.width,img.height);
 ctx.drawImage(img,0,0,c.width,c.height);img.close();
 return pixels(c);
}
export function fields(text,known){
 const src=text.normalize('NFKC').toUpperCase().replace(/(\d),(\d{3})(?!\d)/g,'$1$2').replace(/(\d)\s*[-–—]\s*(\d)/g,'$1-$2');
 const currency=/¥|元|CNY|RMB|人民币/.test(src)&&!/\$|美元|USD|EUR|€/.test(src)?'CNY':'';
 const date=src.match(/\b(20\d{2})[-./年](\d{1,2})[-./月](\d{1,2})/);
 const lines=[],totals=[];
 for(const line of src.split(/\r?\n/)){
  const digits=s=>[...s.matchAll(/(?:^|[\s|¥:])(\d{1,8}(?:\.\d{1,2})?)(?=\s|元|$|\|)/g)].map(x=>Number(x[1]));
  if(/合计|总计|GRAND TOTAL|\bTOTAL\b/.test(line)){
   totals.push(digits(line).at(-1));continue;
  }
  const hits=(line.match(/[A-Z0-9]+(?:[./-][A-Z0-9]+)*/g)||[]).filter(s=>known.has(s)||/^\d{8}-\d{2}$/.test(s)||(
    /零件号|件号|SKU|OEM|PART NUMBER/.test(line)&&/^(?=.*\d)[A-Z0-9-]{6,16}$/.test(s)&&!/^0\d{9}$|^\d{11,}$/.test(s)));
  if(/运费|包装|FREIGHT|SHIPPING/.test(line)){
   const cost=digits(line).at(-1);
   lines.push({sku:'',quantity:1,unit:cost,subtotal:cost,fee:true});continue;
  }
  for(const sku of hits){
   const nums=digits(line.split(sku).at(-1));
   const [quantity,unit,subtotal]=hits.length===1&&nums.length===3?nums:[];
   lines.push({sku,quantity,unit,subtotal,fee:false});
  }
 }
 return {currency,date:date?date.slice(1).map(v=>v.padStart(2,'0')).join('-'):null,total:totals.length===1?totals[0]:null,lines};
}
export async function analyze(blob,rows){
 const known=new Set(rows.flatMap(r=>[r.sku,r.reviewed?.alias]).filter(Boolean));
 return fields(await decode(blob),known);
}
