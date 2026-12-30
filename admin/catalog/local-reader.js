// All decoding and OCR take place on this device. Only candidate fields go back to CRM.
const path='/admin/catalog/local/';
let worker,mode;
async function pixels(canvas,numeric=false){
 if(worker&&mode!==numeric)await release();
 if(!worker){
  const {default:T}=await import(path+'tesseract.esm.min.js');
  mode=numeric;
  worker=await T.createWorker(numeric?'eng':'eng+chi_sim',1,{workerPath:path+'worker.min.js',
    workerBlobURL:false,corePath:location.origin+path+'tesseract-core-lstm.wasm.js',
    langPath:location.origin+path,cacheMethod:'none'});
  if(numeric)await worker.setParameters({tessedit_pageseg_mode:'6',tessedit_char_whitelist:'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.- '});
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
 return await tableData(c)||pixels(c);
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
 const result=await decode(blob);
 return typeof result==='string'?fields(result,known):result;
}// Some sales slips have ruled columns. Read only the code, quantity,
// unit price and subtotal, excluding the letterhead and the footer.
function grid(c){
 const w=c.width,h=c.height;
 if(w<500||h<200)return;
 const p=c.getContext('2d').getImageData(0,0,w,h).data;
 function rules(n,m,pixel,threshold){
  const list=[];
  for(let i=0;i<n;i++){
   let count=0;
   for(let j=0;j<m;j++)if(p[4*pixel(i,j)+1]<150)count++;
   if(count<threshold*m)continue;
   if(list.length&&i-list.at(-1)[1]<4)list.at(-1)[1]=i;
   else list.push([i,i]);
  }
  return list.filter(([a,b])=>b-a<10).map(([a,b])=>Math.round((a+b)/2));
 }
 const horiz=rules(h,w,(y,x)=>y*w+x,.72);
 let best;
 for(let i=0;i<horiz.length-2;i++){
  const y=horiz.slice(i,i+2),step=y[1]-y[0];
  if(step<22||step>h*.12)continue;
  for(const v of horiz.slice(i+2)){
   if(Math.abs(v-y.at(-1)-step)>step*.28)break;
   y.push(v);
  }
  if(y.length>48||y.length<3||y.length<= (best?.y.length||0))continue;
  const x=rules(w,y.at(-1)-y[0],(x,t)=>(t+y[0])*w+x,.86);
  if(x.length<8||x.length>10||x[1]-x[0]>.1*w||x[2]-x[1]>.32*w||x[7]<.73*w)continue;
  if(x.length===8)x.push(w-1);
  best={x,y};
 }
 if(!best)return;
 const {x,y}=best;
 const sheet=document.createElement('canvas');
 sheet.width=1900;sheet.height=(y.length-1)*115;
 const ctx=sheet.getContext('2d');
 ctx.fillStyle='white';ctx.fillRect(0,0,sheet.width,sheet.height);
 for(let i=1;i<y.length-1;i++){
  for(const [col,left] of [[1,20],[5,730],[6,1040],[7,1480]]){
   const width=x[col+1]-x[col]-8,height=y[i+1]-y[i]-8;
   ctx.drawImage(c,x[col]+4,y[i]+4,width,height,left,115*(i-1)+12,Math.min(width*2.3,col===1?680:col===5?270:405),height*2.3);
  }
 }
 const last=y.at(-1);
 ctx.drawImage(c,w*.74,last+6,w*.17,(y[2]-y[1])*1.06,20,115*(y.length-2)+8,w*.4,(y[2]-y[1])*2.3);
 return {count:y.length-2,image(ratio,cut){
 const frame=document.createElement('canvas');frame.width=sheet.width*ratio;frame.height=sheet.height*.64;
 const out=frame.getContext('2d');
 out.drawImage(sheet,0,0,frame.width,frame.height);
 const pixels=out.getImageData(0,0,frame.width,frame.height);
 for(let i=0;i<pixels.data.length;i+=4){
   const level=pixels.data[i+1]<cut?0:255;
   pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=level;
 }
 out.putImageData(pixels,0,0);
 return frame;
 }};
}

async function tableData(c){
 const cells=grid(c);
 if(!cells)return;
 const versions=[];
 for(const [ratio,cut] of [[.76,175],[.76,192],[.76,180],[.8,170]]){
  const raw=await pixels(cells.image(ratio,cut),true);
  const lines=raw.trim().replace(/\. +/g,'.').split(/\r?\n/);
  if(lines.length!==cells.count+1)continue;
  const total=Number(lines.pop().match(/(?:^|\s)(\d+\.\d{2})$/)?.[1]);
  const rows=lines.map(line=>{
   const sku=line.split(/\s/)[0];
   const m=line.match(/^\S+\s+(\d+)\s+(\d+\.\d{2})\s+(\d+\.\d{2})$/);
   if(!m||+m[1]*Math.round(+m[2]*100)!==Math.round(+m[3]*100))return {sku};
   return {sku,quantity:+m[1],unit:+m[2],subtotal:+m[3]};
  });
  versions.push({rows,total});
 }
 if(!versions.length)return;
 const totals=versions.map(v=>v.total).filter(Boolean);
 const total=totals.find(n=>totals.filter(x=>x===n).length>=2);
 const lines=versions[0].rows.map((row,i)=>{
  const variants=versions.map(v=>v.rows[i]);
  const agrees=variants.filter(r=>r.sku===row.sku).length>=2;
  const same=variants.filter(r=>r.unit>0&&(r.sku===row.sku||agrees));
  const best=same.find(r=>same.filter(x=>x.unit===r.unit&&x.quantity===r.quantity).length>same.length/2);
  const fee=/^YFSA\d+$/.test(row.sku);
  if(!best)return {sku:row.sku,fee};
  return {...best,sku:row.sku,fee};
 });
 // Never infer currency from the language, the template or the supplier.
 return {lines,total,currency:'unverified',date:null};
}
