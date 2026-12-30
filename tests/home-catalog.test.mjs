import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';

const source=readFileSync(new URL('../assets/js/order-catalog.js',import.meta.url),'utf8');
async function homepage(t,items){
 const {window:w}=new JSDOM('<section id="order-catalog" hidden></section>',{runScripts:'outside-only'});
 t.after(()=>w.close());
 w.fetch=async()=>({ok:true,json:async()=>({items})});
 await w.eval(source);
 return w.document.querySelector('section');
}
test('homepage hides incomplete catalog when rendering fails',async t=>{
 for(const items of [[],[null],[{car:"BYD",sku:"1",title:"Glass",photo:"\ud800"}]]){
  assert.equal((await homepage(t,items)).hidden,true);
 }
});
test('homepage expands from three to nine cards and filters the list',async t=>{
 const root=await homepage(t,Array.from({length:10},(_,i)=>({car:'BYD',title:'Glass',sku:'SKU'+i})));
 assert.equal(root.hidden,false);
 const more=root.querySelector('.catalog-actions button');
 assert.equal(root.querySelectorAll('article').length,3);
 more.click();
 assert.equal(root.querySelectorAll('article').length,9);
 const input=root.querySelector('input');
 input.value='SKU7';
 input.oninput();
 assert.equal(root.querySelectorAll('article').length,1);
 assert.equal(more.hidden,true);
 assert.equal(root.querySelector('.catalog-actions a').hidden,false);
});
