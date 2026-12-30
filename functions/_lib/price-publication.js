import {parseParts} from './reviewed-parts.js';
import {doubled,fresh} from '../../admin/catalog/price-math.js';

export function approvedOffer(draft,choice,now=Date.now()){
 const {brand,model,sku,group,name,uk,alt,cc,date}=draft;
 if(!brand||!model||!name||!uk||draft.decision==='hold'||[brand,model,sku,group,name,uk,alt].some(s=>/[|\n]/.test(s)))throw Error();
 const [checked]=parseParts([brand+' '+model,sku,group||'other',name,uk,alt].join('|'));
 const item={sku:checked.sku,car:checked.car,title:checked.ru,uk:checked.uk,group:checked.group,alias:checked.alias||''};
 if(choice==='text')return item;
 const offer=doubled(draft.price)[choice];
 if(!Number.isInteger(choice)||!offer?.retail||!fresh(date,now)||!['CNY','USD','UAH'].includes(cc))throw Error();
 return {...item,retail:offer.retail,cc,date};
}

export function withApproved(items,edits,fx,convert,now=Date.now()){
 const seen=new Set(items.flatMap(x=>[x.sku,x.alias]).filter(Boolean).map(k=>k.toUpperCase().replace(/[ -]/g,'')));
 const list=[...items];
 for(const [id,x] of edits){
  if(!id.startsWith('offer:')||!x?.sku)continue;
  const code=x.sku.replaceAll('-','');
  if(id!=='offer:'+code||seen.has(code)||x.alias&&seen.has(x.alias.replaceAll('-','')))continue;
  const {sku,car,title,uk,group,alias}=x;
  const pair=fresh(x.date,now)?convert(x.retail,x.cc,fx):null;
  list.push({sku,car,title,uk,group,alias,...(pair?{usd:pair.usd,uah:pair.uah}:{})});
  seen.add(code);
 }
 return list;
}
