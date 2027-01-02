const robots='noindex, nofollow, noarchive, nosnippet, noimageindex';
const policy="default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; script-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'self'; frame-src 'self'; object-src 'none'; form-action 'self'; base-uri 'none'";
function guard(resp){
 const h=new Headers(resp.headers);
 h.set('X-Robots-Tag',robots);h.set('Cache-Control','private, no-store, max-age=0');
 h.set('Content-Security-Policy',policy);h.set('X-Content-Type-Options','nosniff');h.set('Referrer-Policy','same-origin');
 return new Response(resp.body,{status:resp.status,headers:h});
}
function reply(body,status=200,headers={}){
 return guard(new Response(body,{status,headers:{'content-type':'text/plain;charset=utf-8',...headers}}));
}
const screen='<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>EVLine · Закрытый просмотр</title><meta name="robots" content="'+robots+'"><meta name="viewport" content="width=device-width, initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;background:#eff6f4;color:#102d35;font:16px system-ui;display:grid;place-items:center;min-height:100svh;padding:16px}form{border-radius:23px;background:white;padding:32px;width:min(395px,100%);box-shadow:0 12px 60px #12432b0a}strong{color:#007456;font-size:26px;letter-spacing:-1px}h1{font-size:23px;line-height:1.15;margin:30px 0 10px}p{color:#526872;line-height:1.5;margin:8px 0 24px}button{display:block;width:100%;min-height:52px;color:white;cursor:pointer;border:0;border-radius:12px;background:#007456;font-size:16px;font-weight:700}</style></head><body><form method="post"><strong>EVLine</strong><h1>Предпросмотр сайта 3.2</h1><p>Закрытый тестовый каталог. Заявки не отправляются.</p><label for="pw">Пароль</label><input id="pw" type="password" name="password" required maxlength="64" autofocus autocomplete="current-password" style="font-size:18px;width:100%;padding:14px;border:1px solid #a0bab2;border-radius:12px;margin:8px 0 16px"><div role="alert"></div><button>Войти</button></form></body></html>';
const host='codex-evline32-closed.evline.pages.dev'
const enc=new TextEncoder(),cookie='__Host-ev32auth',ttl=604800
const deny=(status=401)=>new Response(null,{status})
const hex=a=>Array.from(new Uint8Array(a),b=>b.toString(16).padStart(2,'0')).join('')
const keyFor=secret=>crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])
const sign=(key,value)=>crypto.subtle.sign('HMAC',key,enc.encode(value))
async function valid(request,key){
 const value=(request.headers.get('Cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(cookie+'='))?.slice(cookie.length+1)
 if(!value||!/^\d{10}\.[0-9a-f]{32}\.[0-9a-f]{64}$/.test(value))return false
 const [expires,nonce,sig]=value.split('.')
 if(Number(expires)<=Date.now()/1000)return false
 return crypto.subtle.verify('HMAC',key,Uint8Array.from(sig.match(/../g),h=>parseInt(h,16)),enc.encode(host+'|'+expires+'|'+nonce))
}

let authCache
async function config(bucket){
 if(authCache&&Date.now()<authCache.until)return authCache
 const obj=await bucket.get('control/login-v1')
 if(!obj)throw Error('Unavailable')
 const {SESSION,PIN}=await obj.json()
 if(!SESSION||!PIN)throw Error('Unavailable')
 authCache={key:await keyFor(SESSION),pin:Uint8Array.from(PIN.match(/../g),h=>parseInt(h,16)),until:Date.now()+60000}
 return authCache
}
async function allow(bucket,ip,key){
 const now=Date.now(),name='control/attempts'
 const client=hex(await sign(key,'client|'+ip)).slice(0,24)
 const prior=await bucket.get(name)
 const log=prior?(await prior.json()).filter(x=>x[0]>now-3600000):[]
 const recent=log.filter(x=>x[0]>now-60000)
 if(log.length>=50||recent.length>=12||recent.filter(x=>x[1]===client).length>=4)return false
 log.push([now,client])
 return !!await bucket.put(name,JSON.stringify(log),{onlyIf:prior?{etagMatches:prior.etag}:{etagDoesNotMatch:'*'}})
}
function login(status,message=''){
 return reply(screen.replace('<div role="alert"></div>','<p role="alert" style="color:#962c23">'+message+'</p>'),status,{'content-type':'text/html;charset=utf-8'})
}
export async function onRequest({request,env,next}){
 try{
 const u=new URL(request.url),path=u.pathname,bucket=env.CATALOG32
 if(path==='/robots.txt')return reply('User-agent: *\nDisallow: /\n')
 if(u.hostname!==host)return reply('Not found',404)
 if(!bucket)return reply('Preview temporarily unavailable',503)
 if(path.startsWith('/api/')&&path!=='/api/order-catalog'||path==='/sitemap.xml'||path.startsWith('/admin')||path.startsWith('/.'))return reply('Not found',404)
 const {key,pin:expected}=await config(bucket)
 if(request.method==='POST'){
  if(request.headers.get('Origin')!==u.origin||!request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')||Number(request.headers.get('content-length'))>256)return reply('Forbidden',403)
  const body=await request.text()
  if(body.length>256)return reply('Forbidden',403)
  const form=new URLSearchParams(body)
  if(form.has('logout'))return reply(null,303,{location:'/ru/','set-cookie':cookie+'=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax'})
  if(!await allow(bucket,request.headers.get('CF-Connecting-IP')||'unknown',key))return login(429,'Слишком много попыток. Попробуйте позже.')
  if(!await crypto.subtle.verify('HMAC',key,expected,enc.encode('login|'+(form.get('password')||''))))return login(401,'Неверный пароль')
  const expires=Math.floor(Date.now()/1000)+ttl,nonce=hex(crypto.getRandomValues(new Uint8Array(16)))
  const sig=hex(await sign(key,host+'|'+expires+'|'+nonce))
  return reply(null,303,{location:u.href,'set-cookie':cookie+'='+expires+'.'+nonce+'.'+sig+'; Path=/; Max-Age='+ttl+'; HttpOnly; Secure; SameSite=Lax'})
 }
 if(!['GET','HEAD'].includes(request.method))return reply('Method disabled',405)
 if(!await valid(request,key)){
  if(path.startsWith('/catalog-data/')||path.startsWith('/api/')||path.startsWith('/assets/')||/\.(js|json|css|jpg|png|webp|woff2|svg)$/i.test(path))return reply('Unauthorized',401)
  return login(401)
 }
 if(path==='/api/order-catalog')return guard(await env.ASSETS.fetch(new Request(new URL('/preview-catalog.json',u))))
 if(!path.startsWith('/catalog-data/'))return guard(await next())
 const name=path.slice(14)
 let k,range,type='application/gzip'
 if(name==='latest'){k=name;type='application/json'}
 else if(/^v\/[a-f0-9]{64}$/.test(name))k=name
 else{
  let m=/^b\/([a-f0-9]{64})\/(\d{1,8})\/(\d{1,8})\/(png|jpg|gz)$/.exec(name)
  if(!m||Number(m[3])<1||Number(m[2])+Number(m[3])>28*1024**2)return deny(404)
  k='b/'+m[1];range={offset:Number(m[2]),length:Number(m[3])}
  if(m[4]!=='gz')type=m[4]==='jpg'?'image/jpeg':'image/png'
 }
 const data=await bucket.get(k,range?{range}:{})
 if(!data)return deny(404)
 return reply(request.method==='HEAD'?null:data.body,200,{'Content-Type':type})
 }catch{return reply('Preview temporarily unavailable',503)}
}
