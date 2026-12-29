import {inspect,analyse,carConflict,isVehicleOnly} from './engine.mjs';
const norm=s=>s.toUpperCase().replace(/[\s._–-]/g,'');
const code=row=>row.item?.id||row.raw.match(/(?<![A-Za-z0-9])(?=[A-Za-z0-9._–-]{6,})(?=(?:[A-Za-z._–-]*\d){3})[A-Za-z0-9._–-]+/i)?.[0]||'';
function warn(line,info){
 delete line.price;delete line.item;delete line.ask;
 Object.assign(line,{kind:'warn',info,label:line.raw});
}
export function build(text,model='',media=[],answers=new Map()){
 const groups=[{value:text},...media.filter(f=>f.ok).map(source=>({value:source.value,source}))].map(g=>({...g,...inspect(g.value)}));
 const custom=model.trim()&&(inspect(model).cars[0]||model.trim());
 const cars=[];
 for(const name of [custom,...groups.flatMap(g=>g.cars)].filter(Boolean)){
   const ix=cars.findIndex(c=>!carConflict(c,name));
   if(ix===-1)cars.push(name);
   else if(name.length>cars[ix].length)cars[ix]=name;
 }
 const multi=cars.length>1, common=multi?'':cars[0]||'';
 const lines=[],seen=new Map();
 for(const g of groups){
  for(const piece of g.lines){
   const {raw,start=0}=piece;
   if(!raw.trim()||isVehicleOnly(raw))continue;
   const id=JSON.stringify([g.source?.id||0,raw.trim().toLowerCase(),piece.car||'']);
   const count=seen.get(id)||0;seen.set(id,count+1);
   const k=id+count,answer=answers.get(k);
   const line={...analyse(raw,piece.car||common,multi,answer),k,answer,start,raw,source:g.source};
   if(custom&&multi||multi&&(!piece.car||g.cars.length>1&&g.lines.length===1))
    warn(line,'Указаны разные автомобили. Проверим модель для этой детали.');
   lines.push(line);
  }
 }
 const pending=media.filter(f=>!f.ok&&!f.declined&&f.method==='tag'&&f.proposal?.trim());
 let link;
 for(const tag of lines.filter(x=>x.source?.method==='tag')){
  const candidates=lines.filter(x=>!x.removed&&x!==tag&&(!x.source||x.source.id<tag.source.id));
  if(!candidates.length)continue;
  const val=code(tag),match=candidates.find(x=>val&&norm(code(x))===norm(val));
  if(match){
   tag.removed=true;match.link='Номер совпал с фото';
   if(tag.kind==='warn'||match.car&&tag.car&&carConflict(tag.car,match.car))warn(match,'Проверьте модель и номер с фото.');
   continue;
  }
  const key=JSON.stringify(['tag',tag.k,...candidates.map(x=>x.k)]);
  const choice=answers.get(key);
  const diff=candidates.length===1&&code(candidates[0]);
  const options=diff?['Из текста','С фото','Разные детали','Не знаю']:[...candidates.map((c,i)=>candidates.length===1?'Да':(i+1)+'. '+c.label),'Другая деталь','Не знаю'];
  const question=diff?'Номера отличаются. Какой верный?':candidates.length===1?'Это бирка этой детали?':'К какой детали относится бирка?';
  const pick=options.indexOf(choice);
  if(pick>=0)tag.source.choiceKey=key;
  if(pick<0||choice==='Не знаю'){
   if(pick<0&&!link)link={k:key,ask:question,raw:diff?'':tag.raw,options,labels:diff?['Из текста · '+diff,'С фото · '+tag.raw]:[],diff};
   if(pick>=0)tag.link='Нужна сверка с фото';
   for(const row of [...candidates,tag])warn(row,diff?'Номера отличаются. Нужна сверка.':'Проверим связь с биркой.');
   continue;
  }
  tag.link=choice;
  if(choice==='Разные детали'||choice==='Другая деталь')continue;
  const target=candidates[diff?0:pick];
  if(!target)continue;
  if(choice==='Из текста'){target.link='Выбран номер из текста';tag.removed=true;continue}
  const description=target.raw.replace(code(target),'').trim();
  const side=['Левая','Правая','Обе','Передний','Задний','Передняя','Задняя'].includes(target.answer)?target.answer:'';
  const check=analyse([description,side==='Правая'&&/рычаг/iu.test(description)?'правый':side,tag.raw].filter(Boolean).join(' '),target.car||common,multi);
  target.link=choice==='С фото'?'Выбран номер с фото':'Бирка · '+tag.raw;
  if(side==='Обе'||choice!=='С фото'&&code(target)&&norm(code(target))!==norm(val)||check.kind==='warn'||tag.kind==='warn'||custom&&multi||multi&&!target.car){
    warn(target,check.kind==='warn'?check.info:'Сверим описание и номер с фото.');
   if(side)target.label+=' · '+side;
  }else{
   delete target.item;delete target.price;delete target.ask;
   Object.assign(target,check);
  }
  tag.removed=true;
 }
 for(const file of pending){
  for(const row of lines)if(row.price&&norm(code(row))!==norm(file.proposal))
    warn(row,'Сначала сверьте номер с фото.');
 }
 return {lines:lines.filter(x=>!x.removed),cars,link};
}
