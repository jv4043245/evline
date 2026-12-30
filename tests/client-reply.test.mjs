import assert from 'node:assert/strict';
import test from 'node:test';
import {customerText,marketChoices,replyButton} from '../admin/client-reply.js';
import {onRequestPost} from '../functions/api/admin/client-reply.js';

async function generate(response){
  const request=new Request('https://test.local/',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({
    message:'Фара новая 1800元 (≈$277.23), б/у 900元 со сколом. +380001112233',
    part:'Фара',token:'never-send'
  })});
  let sent;
  const env={AI:{run:async (_,args)=>{sent=args.messages[1].content;return {response}}}};
  const data=await (await onRequestPost({request,env})).json();
  assert.doesNotMatch(sent,/1800|277|900|38000111|never-send/);
  return data;
}
test('AI can return descriptions but never fills the retail price',async()=>{
  const result=await generate(JSON.stringify({part:'фары',variants:['Новая','Б/у со сколом'],cost:900}));
  assert.deepEqual(result,{part:'фары',variants:['Новая','Б/у со сколом']});
  for(const text of ['¥ 1000','Б/у 500','100 долларов','<script>','https://test','Цена поставщика']){
    assert.equal((await generate({variants:[text]})).manual,true);
  }
  assert.equal((await generate('invalid json')).manual,true);
});
test('Blocked until each offer has a positive manager-entered price',()=>{
  const variant={description:'Б/у. Скол на стекле',cost:1500,price:''};
  for(const price of ['','0','-1','123 CNY','2.345','1e3'])assert.equal(customerText('Есть вариант',[{...variant,price}],'UAH'),'');
  const answer=customerText('Есть вариант',[{...variant,price:'850'}],'USD');
  assert.equal(answer,'Есть вариант\n• Б/у. Скол на стекле — 850 $');
  assert.doesNotMatch(replyButton('"><script>',{access_token:'never-send'}),/<script>|never-send/);
});
test('Retail suggestions separate conditions, ignore rejected and unavailable offers and never average guesses',()=>{
  const offer={item_key:'a',source_name:'A',title:'Фара',condition:'new',part_type:'original',price_uah:100,availability:'in_stock',verified_product:true,match_type:'exact'};
  const rows=marketChoices({summary:{items:[{key:'a',label:'Фара'}]},offers:[
    offer,{...offer,source_name:'B',price_uah:120},{...offer,source_name:'C',condition:'used',price_uah:10},
    {...offer,source_name:'D',match_type:'probable',price_uah:20,product_url:'javascript:test'},
    {...offer,price_uah:2,feedback:{rejected:true}},{...offer,price_uah:1,availability:'out_of_stock'}
  ]});
  assert.deepEqual(rows.map(o=>o.price),[110,100,120,10,20]);
  assert.equal(rows.at(-1).check,true);
  assert.equal(rows.at(-1).url,'');
});

test('Missing offer and defect trigger another AI pass and a review gate',async()=>{
  let calls=0;
  const request=()=>new Request('https://test.local/',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({message:'Есть оригинал 1700 юаней, б/у с трещиной, аналог за 900 юаней',part:'Правая фара'})});
  const env={AI:{run:async()=>{calls++;return {response:{part:'Правая фара',variants:['Оригинал','Б/у']}}}}};
  const incomplete=await (await onRequestPost({request:request(),env})).json();
  assert.equal(calls,2);
  assert.deepEqual(incomplete.review,['аналог','трещина']);
  env.AI.run=async()=>({response:{part:'Правая фара',variants:['Оригинал','Б/у с трещиной','Аналог']}});
  assert.equal((await (await onRequestPost({request:request(),env})).json()).review,undefined);
});
