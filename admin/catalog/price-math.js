// The supplier's unit cost is never a storefront price. Keep alternatives separate.
export function doubled(price){
 const offers=[];
 const add=(label,value)=>{
  const cost=Number(value.replace(',','.'));
  if(cost>0&&cost<=50000000)offers.push({label,cost,retail:Math.round(cost*100)*2/100});
 };
 for(const field of String(price||'').split(/\s*[·;]\s*/)){
  const part=field.trim().replace(/\s+/g,' ');
  const m=part.match(/^(?:(原件|原厂|OEM|Copy|Копія|Оригінал)\s*:?\s*)?(.+)$/i);
  if(!m)continue;
  const label=m[1]||'За одиницю',text=m[2].replace(/^OEM\s*(?=\d)/i,'');
  const plain=text.match(/^(\d+(?:[.,]\d{1,2})?)$/);
  if(plain){add(label,plain[1]);continue}
  const pack=text.match(/^(\d+(?:[.,]\d{1,2})?)\s*[（(]With original packaging[）)]\s*(\d+(?:[.,]\d{1,2})?)\s*[（(]No original packaging[）)]$/i);
  if(pack){add(label+' · з упаковкою',pack[1]);add(label+' · без упаковки',pack[2]);continue}
  const brands=text.match(/^(\d+(?:[.,]\d{1,2})?)\s*(SMK|FAG|菲达品牌|菲达|CAC)?(?:\s+(\d+(?:[.,]\d{1,2})?)\s*(FAG|SMK|CAC))?$/i);
  if(brands){
   add([label,brands[2]].filter(Boolean).join(' '),brands[1]);
   if(brands[3])add(label+' '+brands[4],brands[3]);
  }
 }
 return offers;
}
export function fresh(date,now=Date.now()){
 const day=Date.parse(date+'T00:00:00Z');
 return Number.isFinite(day)&&new Date(day).toISOString().slice(0,10)===date&&day<=now&&now-day<31*86400000;
}
