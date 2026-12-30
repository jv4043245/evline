import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const items=['Song L','Song L','Song Plus'].map((v,i)=>({
  car:'BYD '+v,group:'body',title:'Дверь '+i,uk:'Двері '+i,sku:'DEMO-900'+i
}));
for(const path of ['ru/zapchasti-kitajskih-avto','zapchastyny-kytajskyh-avto']){
 test(path+' — stock, exact model, multiple parts and switching cars',async t=>{
  const {window:w}=new JSDOM(read(path+'/index.html'),{runScripts:'outside-only'});
  t.after(()=>w.close());
  const el=s=>w.document.querySelector(s),all=s=>[...w.document.querySelectorAll(s)];
  w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.fetch=async()=>({ok:true,json:async()=>({items})});
  w.eval(read('assets/js/parts-finder.js'));
  await new Promise(resolve=>setImmediate(resolve));
  const query=value=>{
   el('#parts-query').value=value;
   el('#parts-query').dispatchEvent(new w.Event('input'));
   return all('.finder-card');
  };
  for(const q of ['задний фонарь зикр 9x','задній ліхтар zeekr','передний амортизатор','правий важіль Denza','UFEC2905100']){
    assert.equal(query(q).length,1,q);
    assert.ok(el('.stock-result'),q);
  }
  query('');
  all('#part-brands button').find(b=>b.textContent==='ZEEKR').click();
  assert.equal(query('фонарь').length,1);
  el('#part-brands button').click();
  assert.equal(query('двери song l').length,2);
  const form=el('#parts-request form').elements;
  form.part.value='Дополнение';
  const buttons=all('.part-bottom button');
  buttons[0].click();
  form.vin.value='DEMO';
  buttons[1].click();
  buttons[1].click();
  assert.equal(form.vin.value,'DEMO');
  assert.equal(form.part.tagName,'TEXTAREA');
  assert.match(form.part.value,/Дополнение\n.*DEMO-9000\n.*DEMO-9001/);
  assert.equal(form.part.value.split('DEMO-9001').length,2);
  w.confirm=()=>false;
  query('Song Plus')[0].querySelector('button').click();
  assert.equal(form.car.value,'BYD Song L');
  assert.equal(form.vin.value,'DEMO');
  w.confirm=()=>true;
  el('.part-bottom button').click();
  assert.equal(form.car.value,'BYD Song Plus');
  assert.equal(form.vin.value,'');
  assert.doesNotMatch(form.part.value,/DEMO-9000/);
  query('new detail');
  w.confirm=()=>false;
  el('.finder-empty button').click();
  assert.equal(form.car.value,'BYD Song Plus');
  assert.match(form.part.value,/DEMO-9002/);
 });
}
