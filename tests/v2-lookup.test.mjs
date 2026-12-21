import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parse} from "node-html-parser";
import {catalogMatch,lookup,parseNeed,needsSide} from "../v2/lookup.mjs";

const read=file=>readFileSync(new URL(file,import.meta.url),"utf8");
const stock=JSON.parse(read("../scripts/stock-catalog.json")).filter(it=>it.inStock && it.price!=null);
for (const path of ["","ru/","en/"]) {
  const page=parse(read("../v2/"+path+"index.html"));
  const products=page.querySelectorAll("#suggestions a").map(el=>({
    sku:el.getAttribute("data-sku"),brand:el.getAttribute("data-brand"),car:el.getAttribute("data-car"),
    cross:el.getAttribute("data-cross"),family:el.getAttribute("data-family")
  }));
  test("v2/"+path+" order examples do not imply availability or invented prices",()=>{
    const rows=page.querySelectorAll("#prices .part");
    const subset=key=>rows.filter(el=>el.getAttribute("data-kind")===key);
    assert.equal(subset("stock").length,stock.length);
    assert.equal(subset("estimate").length,4);
    assert.ok(subset("estimate").every(el=>!el.hasAttribute("hidden")));
    for(const query of ["headlight","передня фара","передняя фара"]){
      const light=subset("estimate")[0];
      assert.ok(catalogMatch("Zeekr 001 "+query,{car:light.getAttribute("data-car"),terms:light.getAttribute("data-terms")}));
    }
    const orders=JSON.parse(read("../scripts/v2-orders.json"));
    assert.equal(subset("request").length,orders.filter(row=>row.at(-1)===null).length);
    assert.equal(subset("past").length,orders.filter(row=>row.at(-1)>0).length);
    for(const el of subset("request")){
      assert.ok(el.hasAttribute("data-ask"));
      assert.doesNotMatch(el.querySelector(".value").text,/\d/);
      assert.ok(el.getAttribute("data-name"));
      assert.ok(el.getAttribute("data-car"));
    }
    assert.equal(page.querySelector("#fast").getAttribute("method"),"dialog");
    assert.equal(page.querySelector("#fast input[required]").getAttribute("id"),"callback");
  });
  test("v2/"+path+" search uses the actual catalog and distinguishes cross references",()=>{
    assert.deepEqual(products.map(p=>p.sku),stock.map(p=>p.sku));
    for (const {sku,cross} of stock) {
      const [exact]=lookup(sku.toLowerCase().replaceAll("-"," "),products);
      assert.equal(exact.kind,"sku");
      assert.equal(exact.item.sku,sku);
      for(const code of (cross||"").split("/").filter(Boolean)){
        const [match]=lookup(code,products);
        assert.equal(match.kind,"cross");
        assert.equal(match.item.sku,sku);
      }
    }
    assert.equal(lookup("правый рычаг Денза N7",products)[0]?.item.sku,"TA70-2904200BF");
    assert.equal(lookup("Зікр 9Х ліхтар",products)[0]?.item.sku,"6608238787");
    for(const text of ["левый рычаг","Zeekr 001 фонарь","амортизатор BYD Tang","ta70-2904200bx","фара, рычаг",""])assert.deepEqual(lookup(text,products),[]);
  });
}
test("recognize unambiguous cars only and avoid asking for a known side",()=>{
  assert.deepEqual(parseNeed("фара Зикр 001"),{car:"Zeekr 001",rest:"фара"});
  assert.equal(parseNeed("БИД Сонг Плюс бампер").car,"BYD Song Plus");
  assert.equal(parseNeed("Zeekr 001 или Zeekr 009").car,"");
  assert.equal(parseNeed("Zeekr 0019").car,"");
  assert.equal(needsSide("дзеркало"),true);
  for(const text of ["правое зеркало","фара левая","both headlights","фара, бампер","амортизатор"])assert.equal(needsSide(text),false);
});

test("catalog search accepts aliases, reversed order and OEM punctuation",()=>{
  assert.ok(catalogMatch("7Х ліхтар зікр",{car:"Zeekr 7X",terms:"Задній лівий ліхтар"}));
  assert.ok(catalogMatch("ta70 2904200bf",{car:"Denza N7",terms:"TA70-2904200BF"}));
  assert.ok(!catalogMatch("Avatr 11 бампер",{car:"Zeekr 001",terms:"Передний бампер"}));
});
