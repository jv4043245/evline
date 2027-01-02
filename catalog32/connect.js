'use strict'
const el=id=>document.getElementById(id)
const language=new URLSearchParams(location.hash.slice(1)).get('lang')||'ru'
document.documentElement.lang=['ru','uk','en'].includes(language)?language:'ru'
const message=(ru,uk,en)=>({ru,uk,en}[document.documentElement.lang]||ru)
function report(){el('status').textContent=message('Не удалось подключить базу. Выберите файл EVLine-32.evline повторно.','Не вдалося підключити базу. Виберіть файл EVLine-32.evline повторно.','Cannot connect. Select EVLine-32.evline again.')}
async function unpack(file){
 const tail=await file.slice(-16).text(),n=Number(tail.slice(0,12))
 if(!tail.endsWith('EV32')||!n||n>8000000)throw Error('format')
 const idx=JSON.parse(await file.slice(-16-n,-16).text()),urls=new Map()
 function block(k,type){
  const [start,len]=idx[k]
  if(start<0||len<=0||start+len>file.size-16-n)throw Error('block')
  return file.slice(start,start+len,type)
 }
 return {json:async k=>new Response(block(k).stream().pipeThrough(new DecompressionStream('gzip'))).json(),url(k){
  if(!urls.has(k))urls.set(k,URL.createObjectURL(block(k,k.endsWith('.jpg')?'image/jpeg':'image/png')))
  return urls.get(k)
 }}
}
async function saved(value){
 return new Promise((ok,fail)=>{
  const open=indexedDB.open('EVLine32',1)
  open.onupgradeneeded=()=>open.result.createObjectStore('personal')
  open.onerror=()=>fail(open.error)
  open.onsuccess=()=>{
   const db=open.result,t=db.transaction('personal','readwrite'),s=t.objectStore('personal')
   const r=value===undefined?s.get('pack'):value===null?s.delete('pack'):s.put(value,'pack')
   t.oncomplete=()=>{db.close();ok(r.result)};t.onabort=()=>fail(t.error)
  }
 })
}
async function attach(handle){
 try{
  const f=handle.getFile?await handle.getFile():handle
  el('status').textContent=message('Открываю базу…','Відкриваю базу…','Opening catalogue…')
  const a=await unpack(f)
  await boot(f)
  await saved(handle.getFile?handle:null).catch(()=>{})
 }catch(e){console.error(e);report()}
}
el('file').onchange=e=>{if(e.target.files[0])attach(e.target.files[0])}
el('connect').onclick=async()=>{
 if(!window.showOpenFilePicker)return el('file').click()
 try{
  const [h]=await window.showOpenFilePicker({types:[{description:'EVLine 3.2',accept:{'application/octet-stream':['.evline']}}]})
  await attach(h)
 }catch(e){if(e.name!=='AbortError')el('file').click()}
}
el('forget').onclick=async()=>{await saved(null);location.reload()}
async function boot(current){
 let bundle,archive,failed=false
 const file=current||await saved().catch(()=>null)
 if(file)try{
  archive=await unpack(file.getFile?await file.getFile():file)
  bundle=await archive.json('core')
 }catch(e){if(current)throw e;failed=true;archive=null}
 const [DB,schemes,thumbs,originals,qx,offers]=bundle||[{names:[],nodes:{},models:[],short:[],items:[]},{data:{}},{nodes:[],picks:[],allowed:[]},[],[],[]]
 for(const item of originals)item.photos=item.photos.map(k=>archive.url(k))
 const [[cc,ev],catalog,english]=await Promise.all(['vehicles.json','/preview-catalog.json','english.json'].map(u=>fetch(u).then(r=>r.json())))
 const stock=catalog.items.map(x=>{
  const car=x.car.replace(/^ZEEKR/,'Zeekr')
  const brand=car.startsWith('Li Auto')?'Li Auto':car.startsWith('Lynk & Co')?'Lynk & Co':car.split(' ')[0]
  const id=brand+'|'+x.sku.toUpperCase().replace(/[\s-]/g,'')
  const category=({body:'body',light:'lights',wheel:'chassis',electric:'electric',glass:'body',service:'power'})[x.group]||'other'
  return {id,brand,category,oe:x.sku,ru:x.title,uk:x.uk||x.title,en:english[x.title]||x.title,names:[x.title],rows:[[car,'','','',x.sku,'',x.title,'',x.alias||'','','','']],grade:'B'}
 })
 start(DB,schemes,thumbs,originals,stock,archive,cc,ev,qx,offers,archive?await archive.json("refs").catch(()=>[]):[])
 if(failed)report()
}
boot().catch(e=>{report();console.error(e)})
