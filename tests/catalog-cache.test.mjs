import test from 'node:test';
import assert from 'node:assert/strict';
import {serveCatalog} from '../functions/api/order-catalog.js';
const ctx={request:new Request('https://example.org/api/order-catalog?noise=1')};
const now=Date.parse('2027-01-03');
function cache(){
 const map=new Map();
 return {match:k=>map.get(k)?.clone(),put:(k,v)=>map.set(k,v),expire:()=>{for(const k of map.keys())if(!k.endsWith('-snapshot'))map.delete(k)}};
}
test('D1 daily outage uses 52 published names only',async()=>{
 let n=0;
 const r=await serveCatalog(ctx,()=>{n++},null,Date.parse('2026-12-30T20:00Z'));
 const {items}=await r.json();
 assert.equal(n,0);assert.equal(new Set(items.map(x=>x.sku)).size,52);
 for(const x of items)assert.deepEqual(Object.keys(x).sort(),['alias','car','group','sku','title','uk']);
});
test('share anonymous reads, drop stale money and photos on failure; empty lists stay empty',async()=>{
 const c=cache();let n=0;
 const load=async()=>{n++;return {items:[{title:'Door',sku:'TEST',usd:100,photo:'img'}]}};
 await serveCatalog(ctx,load,c,now);
 const hit=await serveCatalog({request:new Request('https://example.org/api/order-catalog')},load,c,now);
 assert.equal((await hit.json()).items[0].usd,100);assert.equal(n,1);
 c.expire();
 const fail=async()=>{throw Error('private')};
 const r=await serveCatalog(ctx,fail,c,now);
 assert.deepEqual((await r.json()).items,[{title:'Door',sku:'TEST'}]);
 c.expire();await serveCatalog(ctx,async()=>({items:[]}),c,now);c.expire();
 assert.deepEqual((await (await serveCatalog(ctx,fail,c,now)).json()).items,[]);
 assert.equal((await serveCatalog(ctx,fail,null,now)).status,503);
});
