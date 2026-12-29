import {stock} from './engine.mjs';
const dir=new URL('ocr/',import.meta.url).href;
function canvas(w,h){
 let c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d',{willReadFrequently:true})
}
export function sheet(){
 const g=canvas(930,486);
 g.fillStyle='#fffef9';g.fillRect(0,0,930,486);
 g.fillStyle='#103830';g.fillRect(0,0,12,486);g.font='bold 39px Arial';
 g.fillText('BYD Song Plus',64,76);g.fillRect(62,106,805,2);
 g.font='42px Arial';g.fillStyle='#141517';
 ['Передний бампер','Левая фара','Правое крыло','Капот'].forEach((s,i)=>g.fillText(s,64,183+i*78));
 return g.canvas.toDataURL('image/png')
}
export async function load(src){const im=new Image();im.src=src;await im.decode();return im}
function extract(img,rect){
 const [x,y,w,h]=rect||[0,0,1,1], iw=img.naturalWidth,ih=img.naturalHeight;
 const z=Math.min(4,1600/Math.max(w*iw,h*ih));
 const g=canvas(Math.max(1,Math.round(w*iw*z)),Math.max(1,Math.round(h*ih*z)));
 g.drawImage(img,x*iw,y*ih,w*iw,h*ih,0,0,g.canvas.width,g.canvas.height);
 const a=g.getImageData(0,0,g.canvas.width,g.canvas.height);
 for(let i=0;i<a.data.length;i+=4){
  const v=(a.data[i]*.299+a.data[i+1]*.587+a.data[i+2]*.114-128)*1.6+128;
  a.data[i]=a.data[i+1]=a.data[i+2]=v;
 }
 g.putImageData(a,0,0);return g.canvas
}
let lib,queue=Promise.resolve();
function library(){
 if(!lib)lib=new Promise((ok,err)=>{const s=document.createElement('script');s.src=dir+'tesseract.min.js';s.onload=ok;s.onerror=err;document.head.append(s)});
 return lib;
}
export function read(file,list,progress){
 const run=async()=>{
 if(!file.present())return;
 await library();
 const im=await load(file.src);
 if(!file.present())return;
 const crop=extract(im,file.rect);
 let worker,tid;
 try{
 return await Promise.race([new Promise((_,reject)=>tid=setTimeout(()=>reject(Error('timeout')),45000)),(async()=>{
 worker=await Tesseract.createWorker(list?'rus+ukr+eng':'eng',1,{langPath:dir,workerPath:dir+'worker.min.js',workerBlobURL:false,corePath:dir+'tesseract-core-lstm.wasm.js',gzip:false,cacheMethod:'none',logger:m=>{if(m.status==='recognizing text')progress(Math.round(m.progress*100))},errorHandler:()=>{}});
 if(!file.present())return;
 await worker.setParameters({tessedit_pageseg_mode:crop.height<crop.width*.20?'7':list||file.rect?'6':'11'});
 const {data}=await worker.recognize(crop);
 const text=data.text.trim();
 if(list)return {text,proposal:text};
 const codes=[...new Set((text.toUpperCase().match(/[A-Z0-9][A-Z0-9._–-]{5,23}/g)||[]).filter(s=>/\d.*\d.*\d/.test(s)&&!/^20\d{6}$/.test(s)&&!/^\d{1,4}[.-]\d+/.test(s)))];
 return {text,proposal:codes.find(s=>stock.some(t=>s===t.id))||codes.find(s=>/^\d{10}$/.test(s))||codes.find(s=>/[A-Z]/.test(s)&&s.length>=8)||''};
 })()]);
 }finally{clearTimeout(tid);worker?.terminate();crop.width=crop.height=1}
 };
 queue=queue.catch(()=>{}).then(run);return queue
}
// Conservative comparison against three local catalogue images. Never infer an OEM from shape.
export async function similar(src){
 const hash=async url=>{const img=await load(url),g=canvas(24,24);g.fillStyle='#fff';g.fillRect(0,0,24,24);g.drawImage(img,0,0,24,24);return g.getImageData(0,0,24,24).data};
 const a=await hash(src);
 for(const item of stock){
 const b=await hash(item.img);let d=0;for(let i=0;i<a.length;i++)d+=Math.abs(a[i]-b[i]);
 if(d/a.length<7)return item.title;
 }
 return ''
}
