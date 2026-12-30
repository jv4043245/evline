import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
const source=file=>readFileSync(new URL('../assets/js/'+file+'.js',import.meta.url),'utf8');
test('part illustrations distinguish boards, control units, trim and suspension', t=>{
 const {window:w}=new JSDOM('',{runScripts:'outside-only'});
 t.after(()=>w.close());
 w.eval(source('part-sketch'));
 for(const [title,kind] of [['Плата BMS','board'],['Блок управления пневмоподвеской','module'],['Блок керування мультимедіа','module'],['Камера','camera'],['Амортизатор','shock'],['Накладка колісної арки','arch'],['Датчик паркування','sensor'],['Усилитель бампера','bar'],['<img onerror=alert(1)>','other']]){
  const el=w.document.createElement('div');
  w.evlinePartSketch(el,{title});
  assert.equal(el.firstChild.dataset.kind,kind);
  assert.equal(el.querySelector('img'),null);
  assert.ok(el.querySelector('svg'));
 }
});
test('catalog prefers a real image and falls back on error without hiding the car',async t=>{
 const {window:w}=new JSDOM(readFileSync(new URL('../zapchastyny-kytajskyh-avto/index.html',import.meta.url),'utf8'),{runScripts:'outside-only'});
 t.after(()=>w.close());
 w.fetch=async()=>({ok:true,json:async()=>({items:[{title:'Блок управления',uk:'Блок керування',car:'BYD',sku:'SAMPLE',group:'electric',photo:'sample'}]})});
 w.eval(source('part-sketch'));w.eval(source('parts-finder'));
 await new Promise(r=>setImmediate(r));
 const top=w.document.querySelector('.part-car');
 assert.equal(top.querySelector('svg'),null);
 top.querySelector('img').dispatchEvent(new w.Event('error'));
 assert.equal(top.firstChild.dataset.kind,'module');
 assert.match(top.textContent,/BYD/);
});
