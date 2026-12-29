import {parseNeed,words} from '../lookup.mjs';
const image='/assets/images/stock/';
export const stock=[
 {id:'6608238787',car:'Zeekr 9X',title:'Центральный задний фонарь',price:'149 500 грн',img:image+'zeekr-6608238787-display-1080.webp',cross:['6608447650','6608447651'],bad:/лев|лів|прав|передн|фар[ауиы]|бампер|рычаг|важіл|аморт|боков/iu},
 {id:'TA70-2904200BF',car:'Denza N7',title:'Правый нижний рычаг передней подвески',price:'4 409,10 грн',img:image+'ta70-2904200bf-1080.webp',cross:['15503812-00'],bad:/лев|лів|задн|оба|обидва|пар[ау]|аморт|фар[ауиы]|бампер/iu},
 {id:'UFEC-2905100',car:'Denza N7',title:'Передний амортизатор',price:'6 090,30 грн',img:image+'ufec-2905100-1080.webp',cross:['15064089-00'],bad:/задн|рычаг|важіл|фар[ауиы]|бампер/iu}
];
const compact=s=>s.toUpperCase().replace(/[\s.\-–_]/g,'');
const names=/^(?:фар[ауыи]|бамп[еи]р|кр[иы]л|капот|наклад|ручк|замок|зеркал|дзеркал|[сc]текл|скло|фонар|ліхтар|двер|диск|блок|тормоз|гальм|колод|датчик|амор|пневм|рычаг|ричаг|важіл|стойк|стійк|подкр|підкр|шаров|рулев|кроншт|фаркоп|пружин|редукт|камер|реш[еі]т|лобов|молдинг|компресс|генератор|сайлент|суппорт|інвертор|инвертор)/iu;
const part=s=>words(s).split(' ').some(w=>names.test(w));
const token=(s,re)=>words(s).split(' ').some(w=>re.test(w));
const left=s=>token(s,/^(лев|лів|зліва|слева|left|lh)/),right=s=>token(s,/^(прав|справа|right|rh)/);
const front=s=>token(s,/^(перед|сперед|front)/),back=s=>token(s,/^(зад|сзади|ззаду|rear)/);
const brand=/(?:^|\s)(?:byd|бид|бід|бивaйди|zeekr|зікр|зикр|denza|денза|li auto|lixiang|mg|tesla|polestar|аватр|avatr|geely|honda|bmw|audi|chery|toyota|ford|kia|volkswagen|vw|xiaomi|xpeng|nio)(?=\s|$)/i;
function carOf(txt){
 const {car}=parseNeed(txt);
 if(car)return car;
 const s=words(txt),m=s.match(brand);
 return m?m[0].trim().toUpperCase():'';
}
function separate(s){
 let pieces=[];
 for(let line of s.split(/[\n;•]+/)){
  const chunks=line.split(/,\s*(?!\d)|\s+\+\s+|\s+(?:и|і|та|and)\s+/iu);
  let pos=0,carry='';
  for(const c of chunks){
   let idx=line.indexOf(c,pos),join=line.slice(pos,idx);pos=idx+c.length;
   if(carry&&part(carry)&&part(c)){pieces.push(carry.trim());carry=c}
   else carry+=join+c;
  }
  if(carry.trim())pieces.push(carry.trim())
 }
 return pieces;
}
export function inspect(s){
 const pieces=separate(s),cars=new Set(pieces.map(carOf).filter(Boolean));
 let car='', lines=[];
 for(const p of pieces){
   let local=carOf(p);
   if(local)car=local;
   if(local&&!part(p)&&parseNeed(p).car&&!parseNeed(p).rest.replace(/\b20\d\d\b/g,''))continue;
   lines.push({raw:p,car:local||(cars.size>1?'':car)});
 }
 return {cars:[...cars],lines}
}
const identifiers=stock.flatMap(s=>[s.id,...s.cross].map(code=>({s,code,exact:code===s.id})));
function hasID(t,code){
 const r=compact(code).split('').join('[ ._–-]*');
 return new RegExp('(?:^|[^A-Za-z0-9])'+r+'(?![A-Za-z0-9]|[-_.][A-Za-z0-9])','i').test(t)
}
export function analyse(raw,vehicle='',multi=false,answer=''){
 const text=raw.trim(), q=words(text),{rest,car:direct}=parseNeed(text);
 const car=direct||parseNeed(vehicle).car||vehicle, carKey=words(car);
 const exactCar=carOf(text);
 const matches=identifiers.filter(x=>hasID(text,x.code));
 const phone=/^(?:\+|телефон|тел\.?|phone)|^(?:380\d{9}|0\d{9})$/iu.test(text.replace(/[\s()-]/g,''));
 const result={label:text,car,info:'Цену и совместимость уточнит менеджер',kind:'check'};
 const prompt=(question,options)=>{
   if(!answer){result.ask=question;result.options=[...options,'Не знаю']}
   else if(answer==='Не знаю')result.info='Уточнить у менеджера · '+question;
   else result.label+=' · '+answer;
 };
 const conflict=info=>({...result,kind:'warn',info});
 if(phone)return conflict('Похоже на телефон. Проверьте, что это номер детали.');
 if(/^[A-HJ-NPR-Z0-9]{17}$/i.test(text))return {...result,info:'VIN указан. Добавьте название детали или фото.'};
 if(matches.length){
   const {s,exact,code}=matches[0];
   if(matches.length>1)return conflict('Нашли несколько номеров. Проверьте каждый отдельно.');
   if((carKey&&![words(s.car),words(s.car.split(' ')[0])].includes(carKey))||(exactCar&&words(exactCar)!==words(s.car)&&words(exactCar)!==words(s.car.split(' ')[0]))||s.bad.test(q)||multi&&!direct&&!vehicle)
     return conflict('Сверьте данные. У '+s.id+' в каталоге — '+s.title.toLowerCase()+' для '+s.car+'.');
   if(!exact)return {...result,info:'Справочный номер для '+s.car+'. Замену нужно проверить по VIN.'};
   const stripped=[...text.matchAll(/[a-zа-яіїєґ0-9]+/giu)].map(m=>m[0]).join('');
   const extra=compact(stripped).replace(compact(code),'').replace(compact(s.car),'').replace(/^(АРТИКУЛ|КОД|НОМЕР|OEM|SKU|ART|PN)/,'');
   const allowed=[['ФОНАРЬ','ЦЕНТРАЛЬНЫЙЗАДНИЙФОНАРЬ'],['ПРАВЫЙРЫЧАГ','РЫЧАГ'],['ПЕРЕДНИЙАМОРТИЗАТОР','АМОРТИЗАТОР']];
   if(extra&&!allowed[stock.indexOf(s)].includes(extra))return conflict('Проверьте описание и артикул. В каталоге — '+s.title.toLowerCase()+' для '+s.car+'.');
   return {...result,kind:'exact',item:s,info:'Точный артикул · '+s.car+' · '+s.id,label:s.title,price:s.price};
 }
 if(/^\d{8,15}$/.test(text)&&answer!=='Артикул'){
   prompt('Это артикул детали?',['Артикул','Телефон']);
   if(answer==='Телефон')return conflict('Это контакт. Добавьте название или фото.');
   return result;
 }
 if(/(?:^|[^a-z0-9])(?=[a-z0-9.-]{6,})(?=(?:[a-z.-]*\d){4})[a-z0-9.-]{6,}/i.test(text)||answer==='Артикул')return {...result,info:'Точного совпадения нет. Сверим номер по каталогу.'};
 const simple=(direct?rest:q).replace(/(?:^| )(?:нужен|нужна|интересует|потрібен|потрібна|купить|на|для|20\d\d)(?= |$)/g,' ').trim().replace(/\s+/g,' ');
 const plainBumper=/^(?:(передний|передній|задний|задній) )?бампер(?: (передний|передній|задний|задній))?$/.test(simple);
 const lens=/^(?:(?:передняя|передня|ліва|левая|правая|права) )*фар[ау](?: (?:передняя|передня|ліва|левая|правая|права))*$/.test(simple);
 const price=p=>Object.assign(result,{price:'от $'+p,info:'Ориентир за штуку · '+car,kind:'estimate'});
 if(/^(?:бампер[ауы]?|бампир)(?: (?:в сборе|в зборі))?$/.test(simple)&&!front(text)&&!back(text))prompt('Какой нужен бампер?',['Передний','Задний']);
 if(plainBumper&&car==='BYD Song Plus'&&(front(text)||answer==='Передний')&&!back(text))price(220);
 if(lens&&car==='Zeekr 001')price(350);
 if(car==='BYD Tang'&&/^амортизатор[ыи]?$/.test(simple))price(120);
 if(car==='Li Auto L7'&&/^лобов(ое стекло|е скло)$/.test(simple))price(280);
 if(/^диск[иі]?(?: [rр]?\d{2})?$/.test(simple))prompt(multi&&!car?'Какие диски? Укажите авто в этой строке.':'Какие диски нужны?',['Колёсные','Тормозные']);
 if((lens||/^(зеркало|дзеркало|крыло|крило|дверь|двері|рычаг|важіль)$/.test(simple))&&!left(text)&&!right(text))prompt('Какая сторона по ходу движения?',['Левая','Правая','Обе']);
 if(/^(блок фар[ыи]|блок фара)$/.test(simple))prompt('Что именно нужно?',['Фара в сборе','Блок управления']);
 if(/пневмо|пневм[ыи]|пневмопідвіс/.test(q)&&/блок/.test(q))result.info='Пневмоподвеска · Сверить блок по модели или VIN';
 if(/наклад|кроншт|креплен|кріплен|стекло фар|скло фар|молдинг|усилител|підсилювач/.test(q))result.info='Отдельный элемент · Нужна сверка по каталогу';
 if(/^(?:фаркоп|фаркоп оригінальний|оригінальний фаркоп)$/.test(simple))result.info='Фаркоп · Сверить крепления по модели';
 if(/^(?:рулевая тяга|рульова тяга|шаровая опора|шарова опора|рульовий наконечник)$/.test(simple))prompt('Какая сторона по ходу движения?',['Левая','Правая','Обе']);
 if(/^колодки$|^(?:тормозные|гальмівні) колодки$/.test(simple))prompt('Какая ось?',['Передняя','Задняя','Обе']);
 if(multi&&!car&&!result.ask)result.info='Несколько авто. Уточните модель для этой позиции.';
 if(!result.ask&&!result.price&&!car&&!answer&&!multi&&part(text))result.vehicle=true;
 return result
}
export function vinHint(v){
 v=v.trim().toUpperCase();
 if(!v)return '';
 if(v.length!==17)return 'В VIN должно быть 17 символов. Сейчас '+v.length+'.';
 const bad=[...v].map((c,i)=>/[A-HJ-NPR-Z0-9]/.test(c)?'':(i+1)+' («'+c+'»)').filter(Boolean);
 return bad.length?'Проверьте символы VIN на позициях '+bad.join(', ')+'.':'Формат VIN верный. Совместимость требует сверки.';
}
