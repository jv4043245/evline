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
const screen='<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>EVLine · Закрытый просмотр</title><meta name="robots" content="'+robots+'"><meta name="viewport" content="width=device-width, initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;background:#eff6f4;color:#102d35;font:16px system-ui;display:grid;place-items:center;min-height:100svh;padding:16px}form{border-radius:23px;background:white;padding:32px;width:min(395px,100%);box-shadow:0 12px 60px #12432b0a}strong{color:#007456;font-size:26px;letter-spacing:-1px}h1{font-size:23px;line-height:1.15;margin:30px 0 10px}p{color:#526872;line-height:1.5;margin:8px 0 24px}button{display:block;width:100%;min-height:52px;color:white;cursor:pointer;border:0;border-radius:12px;background:#007456;font-size:16px;font-weight:700}</style></head><body><form method="post"><strong>EVLine</strong><h1>Предпросмотр сайта 3.2</h1><p>Можно проверить формы и прикрепить файлы. Заявки менеджерам не отправляются.</p><button name="preview" value="open-32">Открыть тестовую версию</button></form></body></html>';
export default {async fetch(request,env){
 try{
 const u=new URL(request.url),p=u.pathname;
 if(p==='/robots.txt')return reply('User-agent: *\nDisallow: /\n');
 if(!u.hostname.endsWith('.evline.pages.dev'))return reply('Not found',404);
 if(p.startsWith('/api/')&&p!=='/api/order-catalog'||p==='/sitemap.xml'||p.startsWith('/admin')||p.startsWith('/.'))return reply('Not found',404);
 if(request.method==='POST'&&!p.startsWith('/api/')){
   if(request.headers.get('Origin')!==u.origin||Number(request.headers.get('content-length')||999)>128||await request.text()!=='preview=open-32')return reply('Forbidden',403);
   return reply(null,303,{location:u.href,'set-cookie':'__Host-ev32=preview; Path=/; Max-Age=604800; Secure; HttpOnly; SameSite=Lax'});
 }
 if(!['GET','HEAD'].includes(request.method))return reply('Method disabled',405);
 if(!/(?:^|;\s*)__Host-ev32=preview(?:;|$)/.test(request.headers.get('Cookie')||'')){
   if(p.startsWith('/assets/')||p.startsWith('/api/')||p.endsWith('.json'))return reply('Preview only',403);
   return reply(request.method==='HEAD'?null:screen,403,{'content-type':'text/html;charset=utf-8','referrer-policy':'same-origin'});
 }
 if(p==='/api/order-catalog')return guard(await env.ASSETS.fetch(new URL('/preview-catalog.json',u).href));
 return guard(await env.ASSETS.fetch(request));
 }catch{return reply('Preview unavailable',503)}
}};
