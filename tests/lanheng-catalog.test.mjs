import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { catalogInput, describePart, checkedPhoto } from '../functions/_lib/lanheng-catalog.js';
import { discoverPart } from '../functions/_lib/lanheng-discovery.js';
import { parseCarbodyPhotos } from '../functions/_lib/lanheng-carbody.js';
import { onRequest as admin } from '../functions/api/admin/lanheng.js';
import { onRequest as live } from '../functions/api/lanheng-catalog.js';
import { onRequest as photo } from '../functions/api/lanheng-photo.js';
import { prepareListingPhoto, supplierPhoto } from '../functions/_lib/lanheng-photos.js';

const bumper={brand:'AVATR',model:'Avatr 11',part:'передний бампер Avatr 11',year:2024,price:'220,10'};
const example={...bumper,nameEn:'Front bumper',nameZh:'前保险杠',category:'body',requestId:'00000000-0000-4000-abcd-000000000001'};
const origin='https://evline.test';
const fender={brand:'Zeekr',model:'001',part:'переднє крило',year:2024,price:'120'};

const carbodyCard=(sku,title,options={})=>{
  const path=options.path || `/product/zeekr-001-2021-parts/${sku.toLowerCase()}.html`;
  const image=options.image || `/carbody/2025/08/06/${sku.toLowerCase()}.jpg`;
  return `<li class="product_box"><span class="product_tag">SKU: ${sku}</span>`+
    `<a class="img-box" href="${path}"><img class="product_img" src="${image}"></a>`+
    `<span class="product_name"><a href="${path}">${title}</a></span></li>`;
};
const carbodyFeed=[
  carbodyCard('SY-ZK01-05L','REPLACEMENT FRONT FENDER LH, 2021-, FOR ZEEKR 001, (STEEL)'),
  carbodyCard('SY-ZK01-05R','REPLACEMENT FRONT FENDER RH, 2021-, FOR ZEEKR 001, (STEEL)'),
  carbodyCard('SY-ZK01-05L-1','REPLACEMENT FRONT FENDER-LH W/O CHARGING HOLE, 2021-, FOR ZEEKR 001, 6608100861C15'),
  carbodyCard('SY-ZK01-06L','REPLACEMENT REAR FENDER LH, 2021-, FOR ZEEKR 001, (STEEL)'),
  carbodyCard('SY-ZK01-07L','REPLACEMENT FRONT FENDER BRACKET LH, 2021-, FOR ZEEKR 001'),
  carbodyCard('SY-ZK02-05L','REPLACEMENT FRONT FENDER LH, 2021-, FOR ZEEKR 001X'),
  carbodyCard('SY-ZK03-05L','REPLACEMENT FRONT FENDER LH, 2022-2023, FOR ZEEKR 001'),
  carbodyCard('SY-ZK04-05L','REPLACEMENT FRONT FENDER LH, 2021-, FOR ZEEKR 001',{image:'https://example.net/fender.jpg'}),
  carbodyCard('SY-ZK05-05L','REPLACEMENT FRONT FENDER LH, 2021-, FOR ZEEKR 001',{image:'/template/en/images/logo.png'}),
].join('');

test('Carbody parses exact model, part, year and side, without logos or unrelated results',()=>{
  const input=catalogInput(fender), preset=describePart(input);
  const skus=keywords=>parseCarbodyPhotos(carbodyFeed,input,preset,keywords).map(p=>p.sku);
  assert.deepEqual(skus(''),['SY-ZK01-05L','SY-ZK01-05R','SY-ZK01-05L-1']);
  assert.deepEqual(skus('правое'),['SY-ZK01-05R']);
  assert.deepEqual(skus('6608100861C15'),['SY-ZK01-05L-1']);
  assert.deepEqual(parseCarbodyPhotos(carbodyFeed,catalogInput(bumper),describePart(catalogInput(bumper))),[]);
});

test('Carbody results reach catalog discovery as source-linked suggestions',async t=>{
  let queries=0;
  t.mock.method(globalThis,'fetch',async (input,options)=>{
    const url=new URL(input);
    if(url.hostname==='www.carbody.com') {
      assert.equal(url.pathname,'/search/');
      assert.equal(options.redirect,'manual');
      assert.equal(url.searchParams.get('search'),'zeekr 001');
      queries++;
      return new Response(carbodyFeed);
    }
    return new Response('No results');
  });
  const draft=await discoverPart({},catalogInput(fender),{keywords:'праве'});
  assert.equal(queries,1);
  assert.equal(draft.photos.length,1);
  assert.equal(draft.photos[0].sku,'SY-ZK01-05R');
  assert.deepEqual(draft.refs,[{source:draft.photos[0].source,title:draft.photos[0].title}]);
  assert.equal(draft.photos[0].approved,undefined);
  await assert.rejects(prepareListingPhoto(draft.photos[0],example.requestId),/Підтвердьте/);
});

test('catalog input normalizes a typed model and preserves the exact USD price and year',()=>{
  const input=catalogInput(bumper);
  assert.deepEqual(input.model,['11','11']);
  assert.equal(input.price,220.1);
  assert.equal(input.year,2024);
  assert.deepEqual(describePart(input),{photo:'bumper-cover',category:'body',names:['Front bumper','前保险杠']});
  for(const price of [0,-123,'33.333','1000000','1e3','1,000.56']) assert.throws(()=>catalogInput({...bumper,price}));
  assert.throws(()=>catalogInput({...bumper,brand:'toString'}));
  assert.throws(()=>catalogInput({...bumper,year:1900}));
  assert.throws(()=>catalogInput({...bumper,part:'<img src=x>'}));
  assert.throws(()=>checkedPhoto({url:'https://example.test/bumper.jpg',source:'https://commons.wikimedia.org/wiki/File:Bumper.jpg',author:'Author',license:'CC BY 4.0'}));
});

test('discovery picks a bumper rather than its bracket and keeps drafts unpublished',async t=>{
  t.mock.method(globalThis,'fetch',async (input,options)=>{
    const url=new URL(input);
    if(url.hostname==='imerimotors.ge') {
      if(url.pathname.startsWith('/en/part/')) return new Response('<meta property="og:image" content="https://imerimotors.ge/uploads/parts/5678/1.jpg">');
      assert.equal(url.searchParams.get('model'),'11');
      return new Response('<a href="/en/part/1234/av-front-bumper-bracket-2024-avatr-11">Bracket</a>'+
        '<a href="/en/part/5678/av-front-bumper-2024-avatr-11">AVATR 11 front bumper</a>');
    }
    if(url.hostname==='commons.wikimedia.org') {
      assert.equal(options.redirect,'manual');
      return Response.json({query:{pages:[]}});
    }
    return new Response('No results');
  });
  const draft=await discoverPart({},catalogInput(bumper));
  assert.equal(draft.refs.length,1);
  assert.match(draft.refs[0].source,/5678/);
  assert.equal(draft.photos.length,1);
  assert.equal(draft.photos[0].image,'https://imerimotors.ge/uploads/parts/5678/1.jpg');
});

const samplePhoto='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAIAAAUAAen63NgAAAAASUVORK5CYII=';
test('photo import rejects unapproved inputs, redirects and arbitrary hosts',async()=>{
  assert.equal(supplierPhoto({provider:'imeri',source:'https://imerimotors.ge/en/part/5/example',image:'https://imerimotors.ge/uploads/parts/6/1.jpg'}),null);
  await assert.rejects(prepareListingPhoto({kind:'upload',data:samplePhoto},example.requestId),/Підтвердьте/);
  await assert.rejects(prepareListingPhoto({kind:'supplier',provider:'imeri',approved:true,source:'https://imerimotors.ge/en/part/5/example',
    image:'https://imerimotors.ge/uploads/parts/5/1.jpg'},example.requestId,async(_url,options)=>{
      assert.equal(options.redirect,'manual');
      return Response.redirect('https://example.test/blocked.jpg');
    }),/не віддало фото/);
});

test('manager can publish in order without duplicates and hide; the public feed contains only listing data',async t=>{
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  const DB={batch:async statements=>Promise.all(statements.map(s=>s.run())), prepare(sql) {
    const statement=db.prepare(sql);
    function binding(params=[]) {
      return {bind:(...args)=>binding(args.map(x=>x instanceof ArrayBuffer?new Uint8Array(x):x)),
        run:async()=>({meta:statement.run(...params)}),first:async()=>statement.get(...params),
        all:async()=>({results:statement.all(...params)})};
    }
    return binding();
  }};
  const env={DB,ADMIN_TOKEN:'andrii-isolated',ADMIN_USERS_JSON:JSON.stringify([{id:'other',name:'Other',token:'other-isolated'}])};
  const api=(action,payload,token='andrii-isolated')=>admin({env,request:new Request(origin+'/api/admin/lanheng?action='+action,{
    method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(payload),
  })});
  const feed=async()=>(await (await live({env,request:new Request(origin+'/api/lanheng-catalog')})).json()).parts;
  assert.deepEqual(await feed(),[]);
  assert.equal((await api('publish',example,'')).status,401);
  assert.equal((await api('publish',example,'other-isolated')).status,403);
  const illustration={kind:'illustration',illustration:'bumper-cover'};
  assert.equal((await api('publish',{...example,photoChoice:{...illustration,illustration:'hood'}})).status,400);
  for(let i=0;i<2;i++) assert.equal((await api('publish',{...example,photoChoice:illustration})).status,201);
  assert.equal((await api('publish',{...example,price:'1'})).status,409);
  const photoChoice={kind:'upload',approved:true,data:samplePhoto};
  assert.equal((await api('publish',{...example,part:'бампер',photoChoice,requestId:example.requestId.replace(/1$/,'2')})).status,201);
  const rows=await feed();
  assert.equal(rows.length,2);
  assert.equal(rows[0].year,2024);
  assert.equal(rows[0].price,220.1);
  assert.deepEqual(rows[0].media,{type:'illustration',illustration:'bumper-cover'});
  const readPhoto=id=>photo({env,request:new Request(origin+'/api/lanheng-photo?id='+id)});
  assert.equal((await readPhoto(rows[1].media.asset)).headers.get('content-type'),'image/png');
  const changed=await api('photo',{id:rows[0].id,requestId:example.requestId.replace(/1$/,'3'),photoChoice});
  assert.equal(changed.status,200);
  const updated=(await changed.json()).part;
  assert.equal(updated.price,rows[0].price);
  assert.equal(updated.name[0],rows[0].name[0]);
  assert.equal(updated.media.type,'photo');
  assert.equal((await readPhoto(updated.media.asset)).status,200);
  assert.ok(!JSON.stringify(rows).includes('andrii-isolated') && !Object.hasOwn(rows[0],'actor'));
  assert.equal((await api('hide',{id:rows[0].id})).status,200);
  assert.equal((await readPhoto(updated.media.asset)).status,404);
  assert.equal((await feed())[0].id,rows[1].id);

  const originalStatic={id:'avatr-12-headlamp',sku:'LH-LGT-013',oe:'4121020-EE01',brand:'AVATR',model:['12','12'],name:['Right headlamp','右大灯']};
  t.mock.method(globalThis,'fetch',async url=>{
    const req=new URL(url);
    assert.equal(req.origin+req.pathname,'https://lanhengautoparts.cn/api/static-catalog');
    return Response.json({parts:[originalStatic.oe,originalStatic.id].some(key=>[req.searchParams.get('q'),req.searchParams.get('id')].includes(key))?[originalStatic]:[]});
  });
  const lookup=async q=>(await (await admin({env,request:new Request(origin+'/api/admin/lanheng?'+new URLSearchParams({q}),{
    headers:{authorization:'Bearer andrii-isolated'},
  })})).json()).parts;
  assert.equal((await lookup('LH-000000000002'))[0].id,rows[1].id);
  assert.deepEqual(await lookup(originalStatic.oe),[{...originalStatic,static:true}]);
  assert.equal((await api('photo',{id:'not-a-listing',requestId:example.requestId,photoChoice})).status,404);
  const fixed=await api('photo',{id:originalStatic.id,requestId:example.requestId,photoChoice});
  assert.equal(fixed.status,200);
  const override=(await fixed.json()).part;
  assert.deepEqual(Object.keys(override),['id','media']);
  assert.equal((await readPhoto(override.media.asset)).status,200);
  const publicFeed=await (await live({env,request:new Request(origin+'/api/lanheng-catalog')})).json();
  assert.deepEqual(publicFeed.photoOverrides,[override]);
  assert.deepEqual(publicFeed.parts.map(p=>p.id),[rows[1].id]);
});
