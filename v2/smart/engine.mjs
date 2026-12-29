import {parseNeed,words,lookup} from '../lookup.mjs';
const image='/assets/images/stock/';
export const stock=[
 {id:'6608238787',car:'Zeekr 9X',title:'Центральный задний фонарь',price:'149 500 грн',img:image+'zeekr-6608238787-display-1080.webp',cross:['6608447650','6608447651'],bad:/лев|лів|прав|передн|фар[ауиы]|бампер|рычаг|важіл|аморт|боков/iu},
 {id:'TA70-2904200BF',car:'Denza N7',title:'Правый нижний рычаг передней подвески',price:'4 409,10 грн',img:image+'ta70-2904200bf-1080.webp',cross:['15503812-00'],bad:/лев|лів|задн|оба|обидва|пар[ау]|аморт|фар[ауиы]|бампер/iu},
 {id:'UFEC-2905100',car:'Denza N7',title:'Передний амортизатор',price:'6 090,30 грн',img:image+'ufec-2905100-1080.webp',cross:['15064089-00'],bad:/задн|рычаг|важіл|фар[ауиы]|бампер/iu}
];
const compact=s=>s.toUpperCase().replace(/[\s.\-–_]/g,'');
const names=/^(?:фар[ауыи]|бамп[еи]р|кр[иы]л|капот|наклад|ручк|замок|зеркал|дзеркал|[сc]текл|скло|фонар|ліхтар|двер|диск|блок|тормоз|гальм|колод|датчик|ам+ор|пневм|р[ыи]чаг|важіл|стойк|стійк|подкр|підкр|шаров|рулев|рульов|кермов|кроншт|фаркоп|пружин|редукт|камер|реш[еі]т|лобов|молдинг|компресс|генератор|сайлент|суппорт|інвертор|инвертор|пильник|пыльник|втулк|тяга|тяги|тяжк|наконеч|опор|ф[іи]льтр|вентилятор|ступиц|кулак|ляда|повторител|туман|стаб[іи]л|захист|защит|панел|усилител|підсилювач|провод|проводк|крепл|кріплен|частин|радиатор|радіатор|телев[іи]зор|підшип|подшип|заглуш|балк|спойлер|емблем|эмблем|кришк|крышк|повітропров|воздуховод|абсорбер|петл|направля)/iu;
const part=s=>words(s).split(' ').some(w=>names.test(w));
const token=(s,re)=>words(s).split(' ').some(w=>re.test(w));
const left=s=>token(s,/^(лев|лів|зліва|слева|left|lh)/),right=s=>token(s,/^(прав|справа|right|rh)/);
const front=s=>token(s,/^(перед|сперед|front)/),back=s=>token(s,/^(зад|сзади|ззаду|rear)/);
const brand=/(?:^|\s)(byd|бивaйди|zeekr|denza|li auto|lixiang|mg|tesla|polestar|avatr|geely|honda|bmw|audi|chery|toyota|ford|kia|volkswagen|vw|xiaomi|xpeng|nio|lynk co|changan|leapmotor|haval|mazda|porsche|hyundai|renault|nissan|mercedes|volvo|voyah|deepal|aito|hongqi|skoda|smart|jac|wuling)(?=\s|$)/;
const longNumber=/[a-zа-яіїєґ0-9]{12,}|\d{5,}|(?:[a-z0-9]+[.-]){2}[a-z0-9]+/i;
const normalized=s=>words(s).replace(/\b(?:bid|bud)\b/g,'byd').replace(/(?:н|h)([789])(?=\s|$)/g,'n$1');
const aliases=[
 [/(?:^| )(?:byd )?song plus dm i(?= |$)/,'BYD Song Plus DM-i'],
 [/(?:^| )(?:byd )?(?:atto ?3 (?:yuan ?plus)|yuan ?plus)(?= |$)/,'BYD Atto 3'],
 [/(?:^| )(?:byd )?(?:сеолайн|сілайон|sealion|sea lion) 06(?= |$)/,'BYD Sea Lion 06'],
 [/(?:^| )(?:byd )?seal 0[567](?= |$)/,'BYD Seal'],
 [/(?:^| )(?:byd )?leopard [578](?= |$)/,'BYD Leopard'],
 [/(?:^| )(?:vw |volkswagen )?id unyx(?= |$)/,'Volkswagen ID. Unyx'],
 [/(?:^| )denza (?:[nd] ?\d{1,2}[a-z]?)(?= |$)/,'Denza'],
 [/(?:^| )zeekr (?:\d{1,3}x?|x)(?= |$)/,'Zeekr']
];
function vehicleInfo(txt){
 const norm=normalized(txt),brandName=norm.match(brand)?.[1];
 for(const [re,label] of aliases){
   const m=norm.match(re);
   if(!m)continue;
   const last=m[0].trim().split(' ').at(-1);
   const name=(label==='Denza'||label==='Zeekr')?label+' '+m[0].trim().slice(label.length).trim().replaceAll(' ','').toUpperCase()
    :(/(?:Seal|Leopard)$/.test(label)?label+' '+last:label);
   return {car:name,rest:norm.replace(re,' ').trim()};
 }
 const parsed=parseNeed(norm);
 if(parsed.car)return parsed;
 if(brandName){
   const tail=norm.slice(norm.indexOf(brandName)+brandName.length).trim().split(' ');
   const model=[];
   for(const word of tail){
     if(!/^[a-z0-9]{1,14}$/.test(word)||/^(?:20\d\d|oem|sku|art|pn|for|left|right|front|rear|lh|rh|ta70|ufec)$/.test(word)||longNumber.test(word))break;
     model.push(word);
   }
   const key=[brandName,...model].join(' ');
   return {car:key.toUpperCase(),rest:norm.replace(key,' ').trim()};
 }
 if(!part(norm)&&!longNumber.test(norm)&&/^(?:[a-z]{1,4}\d{1,3}[a-z]?|\d{1,2} [a-z]{4,10}|qin plus(?: pm i)?|[nн]9)$/.test(norm))return {car:norm.toUpperCase(),rest:''};
 return parsed;
}
const carOf=t=>vehicleInfo(t).car;
const isYearOnly=t=>/^(?:20[12]\d(?: год| року| рік| г)?)?$/.test(t);
export function isVehicleOnly(t){
 const {car,rest}=vehicleInfo(t);
 return Boolean(car&&isYearOnly(rest))||/^[A-HJ-NPR-Z0-9]{17}$/i.test(t.trim());
}
export function carConflict(a,b){
 if(!a||!b)return false;
 const key=t=>normalized(carOf(t)||t).replace(/^vw(?= |$)/,'volkswagen').replace(/ 20[12]\d$/,'');
 const x=key(a),y=key(b);
 if(x===y)return false;
 if([x,y].some(k=>brand.test(k)&&k===k.match(brand)?.[1]&&(x+' ').startsWith(k+' ')&&(y+' ').startsWith(k+' ')))return false;
 return true;
}
// Split only whole nouns in a short, unpunctuated list. Genitives like
// «стекло фары» and «крепление бампера» belong to the preceding component.
const body=/^(?:капот|бампер|крило|крыло|фара|фари|фары|дверь|двері|фонарь|ліхтар|тяга|тяги|ричаги|рычаги|ступиця|ступица|кулак|ам+ортизатор|підкрилок|подкрылок|сайлентбоки|сайлентблоки|зеркало|дзеркало|решітка|решетка|решётка|радіатор|радиатор|направляюча|направляющая)$/;
const modifier=/^(?:передн[а-яіьє]*|задн[а-яіьє]*|лев[а-я]*|прав[а-яі]*|лів[а-яі]*|нижн[а-яі]*|верхн[а-яі]*|рулев[а-я]*|рульов[а-яі]*|поворотн[а-яі]*|стаб[иі]л[иі]затора|перед|пер|зад)$/;
function listParts(text){
 const result=[];
 let begin=0,noun=false;
 const all=Array.from(text.matchAll(/[\p{L}\d]+/gu));
 for(let n=0;n<all.length;n++){
   const m=all[n],w=m[0].toLowerCase();
   if(body.test(w)){
     if(noun){
       let cut=m.index;
       if(n>1&&/^[А-ЯІЇЄ]/.test(all[n-1][0])&&modifier.test(all[n-1][0].toLowerCase()))cut=all[n-1].index;
       result.push(text.slice(begin,cut).trim());begin=cut;
     }
     noun=true;
   }else if(!modifier.test(w)){noun=false}
 }
 result.push(text.slice(begin).trim());
 return result.filter(Boolean);
}
const sideOnly=t=>words(t).split(' ').every(w=>modifier.test(w)||/^(?:справа|слева|зліва|left|right|rear|front|сторона|стороны|бік)$/.test(w));
const skuLike=t=>t.trim().split(/\s+/).some(w=>/^[a-z0-9._-]{6,}$/i.test(w)&&w.replace(/\D/g,'').length>=4);
function* fragments(line){
 // Parentheses describe an item. A period in «п.л.» or «зад.» isn't a list separator.
 let depth=0,start=0;
 for(const m of line.matchAll(/[()]|,(?!\d{3,4}(?:\s|$))|\.(?=\s)|\s+\+\s+|\s+(?:и|і|та|and)\s+|\s+\/\s+(?=[a-z0-9_.-]{6,})/giu)){
   if(m[0]==='('){depth++;continue}
   if(m[0]===')'){depth=Math.max(0,depth-1);continue}
   if(depth)continue;
   const before=line.slice(start,m.index);
   if(m[0]==='.'&&/(?:^|[\s.])(?:[а-яіїє]|зад|перед|пер|лев|лів|прав|арт|шт|ориг|підр)$/iu.test(before))continue;
   yield before;
   start=m.index+m[0].length;
 }
 yield line.slice(start);
}
function qualifier(carry,join,next){
 if(/^(?:которая|который|которое|которые|яка|який|яке|які|що|на|для|под|під|без|нерухома частина|неподвижная часть)(?:\s|$)/iu.test(next))return true;
 if(/^(и|і|та|and)$/i.test(join.trim())){
   if(/(?:^|\s)(?:захист|защита|кріплення|крепление)(?:\s|$)/iu.test(carry)&&/^(?:редуктора|двигуна|двигателя|картера|бампера|батаре[иї])(?:\s|$)/iu.test(next))return true;
   if(/(?:^|\s)(?:с|з|із) \p{L}+(?:ими|іми)$/iu.test(carry)&&/^\p{L}+(?:ими|іми)\s/iu.test(next))return true;
 }
 return false;
}
function separate(s){
 const pieces=[];
 for(const line of s.split(/[\n;•]+/)){
  let pos=0,carry='',begin=0;
  for(const chunk of fragments(line)){
   const idx=line.indexOf(chunk,pos),join=line.slice(pos,idx);pos=idx+chunk.length;
   const c=chunk.trim();
   if(!c)continue;
   // A comma between number and description is not enough to assume two parts.
   const continuation=part(carry)&&!skuLike(carry)&&/^[A-Z0-9]{8,}\s+(?:накладка|облицювання|облицовка)/iu.test(c);
   const boundary=carry&&!continuation&&!qualifier(carry,join,c)&&((part(carry)&&part(c))||(skuLike(carry)&&skuLike(c))||
      ((isVehicleOnly(carry)||isVehicleOnly(c))&&!/^\/$/.test(join.trim()))||
      (/^\d{1,2}$/.test(carry)&&join.includes(',')&&part(c)));
   if(boundary)pieces.push(carry.trim());
   if(!carry||boundary)begin=idx;
   carry=line.slice(begin,idx+chunk.length).trim();
  }
  if(carry)pieces.push(carry);
 }
 return pieces.flatMap(p=>p.split(/(?<=[A-Z0-9]{8})\s+(?=накладка|облицювання|облицовка)/iu).flatMap(listParts));
}
export function inspect(s){
 const pieces=separate(s),cars=new Set(pieces.map(carOf).filter(Boolean));
 let car='',lines=[],pos=0;
 for(const p of pieces){
   const start=s.indexOf(p,pos);pos=start+p.length;
   const local=carOf(p);
   if(local)car=local;
   if(local&&isVehicleOnly(p))continue;
   if(car&&isYearOnly(words(p)))continue;
   if(/^\d{1,2}$/.test(p)&&!lines.length&&pieces.length>1)continue;
   const prev=lines.at(-1);
   if(prev&&car===prev.car&&(
      (sideOnly(p)||sideOnly(prev.raw))||
      (((skuLike(p)&&!part(p)&&!skuLike(prev.raw))||(skuLike(prev.raw)&&!part(prev.raw)&&!skuLike(p)))&&
       stock.some((row,i)=>hasID(p+' '+prev.raw,row.id)&&[/фонар|ліхтар/iu,/рычаг|ричаг|важіл/iu,/амортизатор/iu][i].test(p+' '+prev.raw)))
    )){
     prev.raw=s.slice(prev.start,start+p.length);
   }else lines.push({raw:p,car,start});
 }
 return {cars:[...cars],lines}
}
const identifiers=stock.flatMap(s=>[s.id,...s.cross].map(code=>({s,code,exact:code===s.id})));
function hasID(t,code){
 const r=compact(code).split('').join('[ ._–-]*');
 return new RegExp('(?:^|[^A-Za-z0-9])'+r+'(?![A-Za-z0-9]|[-_.][A-Za-z0-9])','i').test(t)
}
export function analyse(raw,vehicle='',multi=false,answer=''){
 const text=raw.trim(), q=words(text),{rest,car:direct}=vehicleInfo(text);
 const car=direct||carOf(vehicle)||vehicle, carKey=words(car);
 const exactCar=carOf(text);
 const matches=identifiers.filter(x=>hasID(text,x.code));
 const phone=/^(?:\+|телефон|тел\.?(?=[+:0-9])|phone)|^(?:380\d{9}|0\d{9})$/iu.test(text.replace(/[\s()-]/g,''));
 const result={label:text,car,info:'Цену и совместимость уточнит менеджер',kind:'check'};
 const prompt=(question,options)=>{
   if(!answer){result.ask=question;result.options=[...options,'Не знаю']}
   else if(answer==='Не знаю')result.info='Уточнить у менеджера · '+question;
   else result.label+=' · '+answer;
 };
 const conflict=info=>({...result,kind:'warn',info});
 if(direct&&vehicle&&carConflict(direct,vehicle))return conflict('Указаны разные автомобили. Проверим модель.');
 if(phone)return conflict('Похоже на телефон. Проверьте, что это номер детали.');
 if(/^[A-HJ-NPR-Z0-9]{17}$/i.test(text))return {...result,info:'VIN указан. Добавьте название детали или фото.'};
 if(matches.length){
   const {s,exact,code}=matches[0];
   if(matches.length>1)return conflict('Нашли несколько номеров. Проверьте каждый отдельно.');
   if(carConflict(car,s.car))return conflict('В каталоге указана '+s.car+'. Проверим, подходит ли деталь для '+car+'.');
   if((carKey&&![words(s.car),words(s.car.split(' ')[0])].includes(carKey))||(exactCar&&words(exactCar)!==words(s.car)&&words(exactCar)!==words(s.car.split(' ')[0]))||s.bad.test(q)||multi&&!direct&&!vehicle)
     return conflict('Сверьте данные. У '+s.id+' в каталоге — '+s.title.toLowerCase()+' для '+s.car+'.');
   if(!exact)return {...result,info:'Справочный номер для '+s.car+'. Замену нужно проверить по VIN.'};
   const stripped=[...text.matchAll(/[a-zа-яіїєґ0-9]+/giu)].map(m=>m[0]).join('');
   const extra=compact(stripped).replace(compact(code),'').replace(compact(s.car),'').replace(/^(АРТИКУЛ|КОД|НОМЕР|OEM|SKU|ART|PN)/,'');
   const allowed=[['ФОНАРЬ','ЦЕНТРАЛЬНЫЙЗАДНИЙФОНАРЬ'],['ПРАВЫЙРЫЧАГ','РЫЧАГ'],['ПЕРЕДНИЙАМОРТИЗАТОР','АМОРТИЗАТОР']];
   const described=lookup(text,[{sku:s.id,car:s.car,brand:s.car.split(' ')[0],family:['lamp','arm','shock'][stock.indexOf(s)]}]).some(match=>match.kind==='sku');
   if(extra&&extra!==compact(s.title)&&!allowed[stock.indexOf(s)].includes(extra)&&!described)return conflict('Проверьте описание и артикул. В каталоге — '+s.title.toLowerCase()+' для '+s.car+'.');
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
