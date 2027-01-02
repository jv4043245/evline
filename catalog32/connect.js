'use strict'
const el=id=>document.getElementById(id)
const language=new URLSearchParams(location.hash.slice(1)).get('lang')||'ru'
document.documentElement.lang=['ru','uk','en'].includes(language)?language:'ru'
const message=(ru,uk,en)=>({ru,uk,en}[document.documentElement.lang]||ru)
let PARTDETAIL={}
async function get(path,compressed=false){
 const r=await fetch('/catalog-data/'+path,{cache:'no-store'})
 if(r.status===401){location.reload();throw Error('Session expired')}
 if(!r.ok)throw Error('Catalogue temporarily unavailable')
 return compressed?new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json():r.json()
}
async function boot(){
 const version=await get('latest')
 const {files,snapshot,crc}=await get('v/'+version.version,true)
 const archive={snapshot,crc,url(k){
   const [hash,offset,len]=files[k]
   const ext=k.toLowerCase().endsWith('.jpg')?'jpg':k.toLowerCase().endsWith('.png')?'png':'gz'
   return '/catalog-data/b/'+hash+'/'+offset+'/'+len+'/'+ext
 },json(k){return get(this.url(k).slice(14),true)}}
 const [bundle,refs,details]=await Promise.all(['core','refs','detail'].map(k=>archive.json(k)))
 PARTDETAIL=details
 const [DB,schemes,thumbs,originals,qx,offers]=bundle
 if(DB.items.length!==version.count||crc!==version.crc)throw Error('Catalogue version mismatch')
 for(const item of originals)item.photos=item.photos.map(k=>archive.url(k))
 const [[cc,ev],catalog,english]=await Promise.all(['vehicles.json','/preview-catalog.json','english.json'].map(u=>fetch(u).then(r=>r.json())))
 const stock=catalog.items.map(x=>{
  const car=x.car.replace(/^ZEEKR/,'Zeekr')
  const brand=car.startsWith('Li Auto')?'Li Auto':car.startsWith('Lynk & Co')?'Lynk & Co':car.split(' ')[0]
  const id=brand+'|'+x.sku.toUpperCase().replace(/[\s-]/g,'')
  const category=({body:'body',light:'lights',wheel:'chassis',electric:'electric',glass:'body',service:'power'})[x.group]||'other'
  return {id,brand,category,oe:x.sku,ru:x.title,uk:x.uk||x.title,en:english[x.title]||x.title,names:[x.title],rows:[[car,'','','',x.sku,'',x.title,'',x.alias||'','','','']],grade:'B'}
 })
 start(DB,schemes,thumbs,originals,stock,archive,cc,ev,qx,offers,refs)
 setInterval(async()=>{
  if(document.hidden)return
  try{
   const next=await get('latest')
   if(next.version===version.version||el('refresh'))return
   const btn=document.createElement('button')
   btn.id='refresh';btn.textContent=message('Доступно обновление','Доступне оновлення','Update available')
   btn.onclick=()=>location.reload();el('hub').append(btn)
  }catch{}
 },300000)
}
boot().catch(()=>{
 el('status').textContent=message('Каталог временно недоступен. ','Каталог тимчасово недоступний. ','Catalogue temporarily unavailable. ')
 const b=document.createElement('button');b.textContent=message('Повторить','Повторити','Retry');b.onclick=()=>location.reload();el('status').append(b)
})
