// Suggestions assist a quote; they never certify that a part fits a vehicle.
export const models = {
  BYD: ["Song Plus","Song L","Song Pro","Sea Lion 06","Yuan Up","Tang","Seal","Han","Atto 3","Dolphin","Sea Lion 07","Sealion 7"],
  Zeekr: ["001","7X","9X","X","009","007","8X"],
  Denza: ["N7","N8","N8L","D9"],
  Xiaomi: ["SU7","YU7"],
  "Lynk & Co": ["09","01","08"],
  "Li Auto": ["L7","L9","L6","L8"],
  NIO: ["EL6","ES6","ES8","ET5"],
  XPeng: ["G9","G6","P7"],
  AVATR: ["11","12","07"]
};

export function words(text) {
  return text.toLowerCase()
    .replace(/тесла/g,"tesla").replace(/модел[ьи]\s*([3syx])(?=$|[^\p{L}\d])/gu,"model $1")
    .replace(/(?:сонг|song)\s*(?:плюс|plus)/g,"song plus")
    .replace(/сонг/g,"song").replace(/танг(?=$|[^\p{L}])/gu,"tang")
    .replace(/б[іи]\s*вай\s*д[іи]|б[іи]\s+у\s+д[іи]/g,"byd")
    .replace(/з[іи]к[аеиі]?р/g,"zeekr").replace(/денза/g,"denza")
    .replace(/б[іи]д/g,"byd").replace(/сяом[іи]/g,"xiaomi")
    .replace(/аватр/g,"avatr")
    .replace(/([0-9])х/g,"$1x").replace(/н7/g,"n7")
    .replace(/[^a-zа-яіїєґ0-9]+/gu," ").trim();
}
export function catalogMatch(query,item){
  const text=compact(item.car+" "+item.terms);
  return words(query).split(" ").every(token=>text.includes(token));
}
const compact=s=>words(s).replaceAll(" ","");
// Recognizing an unlisted car must not publish it as an in-stock make.
const vehicles={...models,Tesla:["Model 3","Model Y","Model S","Model X"]};
const indexedCars=Object.entries(vehicles).flatMap(([brand,range])=>range.map(model=>{
  const name=brand+" "+model;
  return {name,model:" "+words(name)+" ",joined:" "+compact(name)+" ",short:" "+words(model)+" ",alias:" "+compact(model)+" "};
}));
export function parseNeed(input) {
  const normalized=words(input),value=" "+normalized+" ";
  const full=indexedCars.filter(e=>value.includes(e.model)||value.includes(e.joined));
  const found=full[0];
  if(!full.length){
    // A bare Song can be any generation. Never assign it a Song Plus price.
    if(value.includes(" byd song ")&&!/ song (plus|l|pro) /.test(value)&&!makes.some(make=>make!=="byd"&&value.includes(" "+make+" ")))
      return {car:"BYD Song",rest:value.replace(" byd song "," ").trim()};
    if(makes.some(make=>value.includes(" "+make+" ")))return {car:"",rest:normalized};
    const short=indexedCars.filter(e=>e.alias.trim().length>=2&&!/^ \d{2} $/.test(e.short)&&
      (value.includes(e.short)||value.includes(e.alias)));
    if(short.length!==1)return {car:"",rest:normalized};
    const [entry]=short;
    return {car:entry.name,rest:value.replace(entry.short," ").replace(entry.alias," ").trim()};
  }
  if(full.length!==1)return {car:"",rest:normalized};
  return {car:found.name,rest:value.replace(found.model," ").replace(found.joined," ").trim()};
}
// Match complete words. A torch (ліхтарик) is not a tail light (ліхтар).
const parts = {
  shock:{
    name:/^(?:аморт(?:ы|и|изатор[ыи]?)?|стойк[аиу]|стійк[аиу]|shocks?|struts?)$/,
    detail:/^(?:передн(?:ий|ій|я|яя|ие|і|ю|юю)|front|absorbers?)$/
  },
  arm:{
    name:/^(?:важіл[ьі]|важеля|важелі|рычаг[аи]?|arms?)$/,
    detail:/^(?:прав(?:ый|ий|ая|а|ые|і)|нижн(?:ий|ій|яя|я|ие|і)|передн(?:ий|ій|яя|я|ие|і|ей|ьої)|подвеск[аи]|підвіск[аи]|right|front|lower|control|suspension|підвіска|подвеска)$/
  },
  lamp:{
    name:/^(?:фонар[ьия]|ліхтар[ія]?|taillights?|tail|tailgate)$/,
    detail:/^(?:задн(?:ий|ій|ие|і)|центральн(?:ый|ий|ые|і)|крышк[иу]|кришк[иу]|багажника|rear|cent(?:er|re)|lights?)$/
  }
};
const context=/^(?:нуж(?:ен|на|ны|но)|потріб(?:ен|на|ні|но)|ищу|шукаю|на|для|код|номер|артикул|арт|детали|деталі|цена|ціна|оригинал|оригінал|original|genuine|купить|купити|oem|oe|sku|part|number|no|need|for|price|please|20[12]\d)$/;

// Return only the words outside a whole part number, accepting spaces and hyphens.
function withoutNumber(tokens, number) {
  for(let i=0;i<tokens.length;i++){
    let code="";
    for(let j=i;j<tokens.length;j++){
      code+=tokens[j];
      if(!number.startsWith(code))break;
      if(code===number)return [...tokens.slice(0,i),...tokens.slice(j+1)];
    }
  }
  return null;
}

function numbers(item){
  const refs=(item.cross||"").split("/").map(n=>n.trim()).filter(Boolean);
  const short=refs.map(n=>n.match(/^(\d{8,})-00$/)?.[1]).filter(Boolean);
  return [item.sku,...refs,...short].map(compact).filter(Boolean);
}

export function lookup(input, products) {
  const tokens=words(input).split(" "), query=tokens.join("");
  if(query.length<3)return [];
  const found=products.flatMap(item=>{
    const [number,...refs]=numbers(item);
    if(query===number)return [{item,kind:"sku"}];
    if(refs.includes(query))return [{item,kind:"cross"}];
    if(query.length>=4 && number.startsWith(query))return [{item,kind:"prefix"}];
    const car=compact(item.car);
    if(query===car || query===compact(item.brand))return [{item,kind:"model"}];

    const family=parts[item.family];
    const known=new Set([...words(item.car).split(" "),car]);
    // A matching number must never override a conflicting vehicle, part, side or axle.
    const fits=w=>known.has(w)||context.test(w)||requestWord.test(w)||family?.name.test(w)||family?.detail.test(w);
    for(const code of [number,...refs]){
      const rest=withoutNumber(tokens,code);
      if(rest?.every(fits))return [{item,kind:code===number?"sku":"cross"}];
    }
    if(!family||!tokens.some(w=>family.name.test(w))||!tokens.every(fits))return [];
    if(item.family==="lamp" && tokens.some(w=>w==="tail"||w==="tailgate") && !tokens.some(w=>/^lights?$/.test(w)))return [];
    return [{item,kind:"name"}];
  });
  const rank={sku:0,cross:1,prefix:2,model:3,name:4};
  return found.sort((a,b)=>rank[a.kind]-rank[b.kind]).slice(0,3);
}

export function needsSide(input) {
  if(/[,;\n]/.test(input))return false;
  const tokens=words(input).split(" ");
  return tokens.some(w=>/^(фара$|фару$|фари$|фары$|зеркал|дзеркал|крило|крыло|headlamp|headlight|mirror|fender)/.test(w))
    && !tokens.some(w=>/^(лев|лів|прав|обе$|обидв|пара$|left$|right$|pair$|both$)/.test(w));
}

const requestWord=/^(?:нужен|нужна|нужны|нужно|хочу|ищу|потрібен|потрібна|потрібно|потрібні|шукаю|треба|купить|купити|оригинал|оригінал|i|a|an|the|need|looking|please|genuine|original|год|г|року|рік)$/;

// Only surface an estimate for the matching car and an unambiguous part.
export function estimateMatch(input,{car,terms}){
 const parsed=parseNeed(input);
 if(parsed.car!==car)return false;
 if(!parsed.rest)return false;
 const query=words(parsed.rest).split(" ").filter(w=>!requestWord.test(w)&&! /^(20[12]\d|для|на|for|ціна|цена|price)$/.test(w));
 if(!query.length)return false;
 const part=query.join(" ");
 if(terms.includes("Headlight")){
   const pairQuery=query.some(w=>left.test(w))&&query.some(w=>right.test(w));
   const lamp=query.filter(w=>!(pairQuery&&/^(и|і|та|and)$/.test(w))&&!both.test(w)&&!/^(ліва|ліву|права|праву|левая|левую|правая|правую|left|right|передняя|передня|переднюю|передню|front)$/.test(w));
   return lamp.length===1&&/^(фара|фару|фари|фары|headlights?|headlamps?)$/.test(lamp[0]);
 }
 if(terms.includes("Front bumper")){
   const bumper=query.filter(w=>!/^(передний|передній|front)$/.test(w));
   return bumper.length===1&&/^(бампер|bumper)$/.test(bumper[0]);
 }
 if(terms.includes("Windscreen"))return /^(лобовое стекло|лобове скло|лобовое|лобове|windshield|windscreen)$/.test(part);
 if(terms.includes("Shock absorber"))return /^(амортизатор[ыи]?|shock(?: absorber)?s?)$/.test(part);
 return part===words(terms);
}

// Each selected part can match its own stock item or price example.
// Only share the car between lines when it is unambiguous.
export function quoteLines(input){
 const lines=input.split(/\n+/).map(s=>s.trim()).filter(Boolean);
 if(lines.length<2)return lines;
 const {car}=parseNeed(input);
 return lines.flatMap(line=>{
   const parsed=parseNeed(line);
   if(parsed.car&&!parsed.rest.replace(/\b20[12]\d\b/g,"").trim())return [];
   if(!car||parsed.car)return [line];
   return [car+" "+line];
 });
}

export function quoteStock(queries,rows){
 const matches=new Map();
 for(const query of queries){
   for(const {kind,item} of lookup(query,rows)){
     if(kind==="name"&&!words(query).split(" ").includes(words(item.brand))&&!parseNeed(query).car)continue;
     matches.set(item.sku,item);
   }
 }
 return Array.from(matches.values(),item=>({item}));
}

// Parse the customer's list in order. A vehicle heading applies only until
// the next vehicle, including a make we do not yet sell from stock.
const rear=/^(?:задн[а-яіь]*|сзади|ззаду|rear|back)$/;
const front=/^(?:передн[а-яіь]*|спереди|спереду|front)$/;
const qualifier=w=>left.test(w)||right.test(w)||both.test(w)||rear.test(w)||front.test(w);
const otherMakes="volkswagen vw bmw audi mercedes tesla toyota nissan mazda kia ford hyundai porsche volvo honda geely chery mg smart skoda renault peugeot opel subaru mitsubishi haval hongqi deepal changan leapmotor aito voyah polestar wey ora acura lexus jaguar saab cadillac dodge chevrolet gmc фольксваген бмв тойота хонда мерседес тесла".split(" ");
const makes=[...Object.keys(models).map(words),...otherMakes];
const pair=/^(фара|фару|фари|фары|зеркал\p{L}*|дзеркал\p{L}*|крыл\p{L}*|крил\p{L}*|двер\p{L}*|рычаг[аи]?|важіл[ьі]|headlamps?|headlights?|mirrors?|fenders?|doors?|arms?)$/u;
const left=/^(слева|зліва|лев[а-я]*|лів[а-яі]*|left)$/;
const right=/^(справа|прав[а-яі]*|right)$/;
const both=/^(оба|обе|обидв[аі]|пара|пару|both|pair)$/;
const partWord=/^(аморт\p{L}*|рычаг\p{L}*|важіл\p{L}*|бампер\p{L}*|лобов\p{L}*|стекл\p{L}*|скло|фонар\p{L}*|ліхтар\p{L}*|капот|камер\p{L}*|датчик|блок|колодки|диск|bumper|shock|strut|windshield|windscreen|light|taillight|hood|camera|sensor|module|brake|window)$/u;
const numberLabel=/^(код|номер|артикул|арт|oem|oe|sku|part|number|no)$/;
const significant=t=>!context.test(t)&&!requestWord.test(t);

function codeSpan(text,row){
 const bits=Array.from(text.matchAll(/[\p{L}\d]+/gu));
 for(const number of numbers(row)){
   for(let i=0;i<bits.length;i++){
     let value="";
     for(let j=i;j<bits.length;j++){
       value+=compact(bits[j][0]);
       if(!number.startsWith(value))break;
       if(number===value)return {start:bits[i].index,end:bits[j].index+bits[j][0].length};
     }
   }
 }
}

// The multiplication sign is unambiguous. Treat Latin/Cyrillic x as a
// multiplier only after a part or reference, never in a car name.
function getQuantity(text){
 const units=text.match(/(?:^|[\s,;])([1-9]\d{0,2}\s*(?:шт|pcs?|pieces?)\.?)(?=[\s,;]|$)/iu);
 if(units)return units[1];
 const times=text.match(/[×*]\s*[1-9]\d{0,2}(?=[\s,;]|$)/u);
 if(times)return times[0];
 for(const suffix of text.matchAll(/(?:^|[\s,;])([xх]\s*[1-9]\d{0,2})(?=[\s,;]|$)/giu)){
   const prefix=words(text.slice(0,suffix.index)),previous=prefix.split(" ").at(-1);
   if(partWord.test(previous)||pair.test(previous)||/\d{5}/.test(previous)||/\d{5,} \d{2}$/u.test(prefix))return suffix[1];
 }
 return "";
}
function withoutQuantity(text){
 const qty=getQuantity(text);
 if(!qty)return text;
 const at=text.lastIndexOf(qty);
 return text.slice(0,at)+" "+text.slice(at+qty.length);
}
// A VIN is vehicle context, never a new model or a separate item.
const vinToken=/\b(?:vin[\s:–-]*)?[a-hj-npr-z0-9]{17}\b/i;
function quotePieces(input,rows){
 const pieces=[];
 let car="",ambiguous=false,last=null,vehicle={year:"",vin:""};
 function updateVehicle(year,vin){
   if((vin&&vehicle.vin&&vin!==vehicle.vin)||(year&&vehicle.year&&year!==vehicle.year)){
     vehicle={year,vin};last=null;
   }else{
     if(vin)vehicle.vin=vin;
     if(year)vehicle.year=year;
   }
 }
 for(const m of input.matchAll(/[^,;:\r\n+]+/g)){
   const segment=m[0];
   // Keep “left and right mirror” together, but separate two named parts.
   const chunks=segment.split(/(?:\s+(?:и|і|та|and)\s+|\/(?!\s*\d)|\.\s+)/i);
   const piecesHere=chunks.every(s=>words(s).split(" ").some(w=>pair.test(w)||partWord.test(w)))?chunks:[segment];
   let offset=0;
   for(const raw of piecesHere){
     const text=raw.trim();
     offset=segment.indexOf(raw,offset);
     const start=m.index+offset+raw.indexOf(text);
     offset+=raw.length;
     if(!text)continue;
     if(last&&(getQuantity(text)===text||((last.code||last.named)&&/^[xх]\s*[1-9]\d{0,2}$/iu.test(text)))){
       last.text=input.slice(last.start,start+text.length);
       continue;
     }
     const year=text.match(/\b20[12]\d\b/)?.[0]||"";
     const vin=text.match(vinToken)?.[0].slice(-17).toUpperCase()||"";
     const norm=words(withoutQuantity(text).replace(vinToken," ")),tokens=norm.split(" ");
     // A VIN on its own line belongs to this section, even when pasted last.
     if(!norm||/^(20[12]\d)( год| г| року| year)?$/.test(norm)){
       updateVehicle(year,vin);
       continue;
     }
     if(/^(не знаю (модель|марку)|модель неизвестна|модель невідома|модель не знаю|unknown model|i don t know the model)$/.test(norm))continue;
     const parsed=parseNeed(norm);
     const brands=makes.filter(make=>(" "+norm+" ").includes(" "+make+" "));
     const named=tokens.some(w=>partWord.test(w)||pair.test(w));
     const exact=rows.find(row=>numbers(row).some(n=>withoutNumber(tokens,n)));
     const code=Boolean(exact);
     const bareCode=code&&!named;
     const family=exact?.family||Object.keys(parts).find(k=>tokens.some(w=>parts[k].name.test(w)));

     // Do not inherit the preceding model across a new/unrecognised vehicle.
     const unknownHeading=!named&&!code&&tokens.some(w=>/\d/.test(w)&&!/^(20[12]\d|\d{5,})$/.test(w))&&tokens.some(w=>/^[a-zа-яіїєґ]+$/.test(w)&&significant(w));
     const heading=parsed.car||brands.length||unknownHeading;
     if(heading){
       if(!last?.modifier||last.car)last=null;
       ambiguous=brands.length>1||(!parsed.car&&indexedCars.filter(c=>(" "+norm+" ").includes(c.model)||(" "+norm+" ").includes(c.joined)).length>1);
       const model=text.replace(vinToken," ").replace(/\b20[12]\d\b/," ").trim();
       const nextCar=ambiguous?"":parsed.car||(!named&&!code?model:brands[0]||model);
       const standalone=parsed.car?!parsed.rest.split(" ").some(w=>w&&significant(w)):!named&&!code&&!ambiguous;
       // A repeated, standalone heading starts a new section. A VIN pasted
       // after its last part may only update that section, never an earlier car.
       if(pieces.at(-1)?.vehicle===vehicle&&(standalone||car!==nextCar))vehicle={year,vin};
       else updateVehicle(year,vin);
       car=nextCar;
       if(standalone)continue;
     }else if(year||vin)updateVehicle(year,vin);
     if(tokens.every(w=>!w||numberLabel.test(w)||!significant(w)))continue;
     // A short qualifier is part of the nearest item, not an extra part.
     // Slice the unmodified input so the editor can remove the exact SKU.
     const modifier=tokens.some(qualifier)&&tokens.every(w=>qualifier(w)||/^(ось|вісь|axle|сторона|бік|side|и|і|та|and)$/.test(w));
     if(last&&!heading&&modifier){
       last.text=input.slice(last.start,start+text.length);
       continue;
     }
     if(last?.modifier&&(named||code)){
       last.text=input.slice(last.start,start+text.length);
       Object.assign(last,{modifier:false,car,vehicle,ambiguous,code,bareCode,family,named});
       continue;
     }
     // “Left control arm” and its number on the next line are one
     // request. Matching the number alone would suggest the right side.
     if(last&&!heading&&family&&last.family===family&&
        ((bareCode&&!last.code)||(last.bareCode&&named&&!code))){
       last.text=input.slice(last.start,start+text.length);
       last.code=true;last.bareCode=false;
       continue;
     }
     last={text,start,car,vehicle,ambiguous,code,bareCode,family,modifier,named};
     pieces.push(last);
   }
 }
 return {pieces,vehicle,car};
}

function requestsBothArms(tokens){
 if(!tokens.some(w=>parts.arm.name.test(w)))return false;
 if(tokens.some(w=>both.test(w))&&!tokens.some(w=>left.test(w)||right.test(w)))return true;
 return tokens.some((word,i)=>{
   if(!/^(и|і|та|and)$/.test(word))return false;
   const before=tokens[i-1],after=tokens[i+1];
   return left.test(before)&&right.test(after)||right.test(before)&&left.test(after);
 });
}

function typeConflict(row,tokens){
 const named=Object.keys(parts).filter(k=>tokens.some(w=>parts[k].name.test(w)));
 if(named.length)return !named.includes(row.family);
 return tokens.some(w=>pair.test(w)||partWord.test(w)&&w!=="light");
}

function placementConflict(row,tokens){
 const side=row.side||row.placement?.side||({"TA70-2904200BF":"right","6608238787":"center"})[row.sku];
 const axle=row.axle||row.placement?.axle||({"UFEC-2905100":"front","TA70-2904200BF":"front"})[row.sku];
 if(axle==="front"&&tokens.some(w=>rear.test(w)))return {conflict:"axle",side:"front"};
 if(row.family==="arm"&&requestsBothArms(tokens))return;
 if(["right","left","center"].includes(side)&&tokens.some(w=>left.test(w)&&side!=="left"||right.test(w)&&side!=="right")){
   return {conflict:"side",side};
 }
}

// A card supplies an implicit part number only for its own entry in a list.
// An explicit number or vehicle conflict always takes precedence.
export function cardConflict(input,item,rows=[item]){
 const {pieces}=quotePieces(input,rows);
 let conflict="";
 let includesMatch=false;
 for(const piece of pieces){
   if(piece.ambiguous)return "car";
   if(!piece.code&&piece.named&&piece.family!==item.family)continue;
   if(piece.car&&![compact(item.car),compact(item.brand)].includes(compact(piece.car)))return "car";
   const tokens=words(withoutQuantity(piece.text)).split(" ");
   if(piece.code){
     if(!numbers(item).some(n=>withoutNumber(tokens,n)))continue;
     if(typeConflict(item,tokens))return "type";
   }
   const mismatch=placementConflict(item,tokens);
   if(piece.code&&mismatch)return mismatch.conflict;
   if(mismatch)conflict=mismatch.conflict;
   if(!piece.code&&piece.family!==item.family)continue;
   // When a pair is requested, the card can supply just the stocked side.
   if(!mismatch)includesMatch=true;
 }
 if(!includesMatch)return conflict;
 return "";
}

export function stockKey(line,part){
 const count=line.quantity.match(/\d+/)?.[0]||"1";
 return [line.group,part.sku,count].join("|");
}
export function analyzeQuote(input,rows=[],examples=[]){
 return quotePieces(input,rows).pieces.map(({text,start,car,vehicle,ambiguous,code})=>{
   const quantity=getQuantity(text);
   const description=withoutQuantity(text).replace(vinToken," ");
   const tokens=words(description).split(" ");
   const query=car&&!parseNeed(description).car&&!words(description).includes(words(car))?car+" "+description:description;
   const sideNeeded=tokens.some(w=>pair.test(w))&&!tokens.some(w=>left.test(w)||right.test(w)||both.test(w));
   let conflict=ambiguous?"car":"", mismatch;
   let matched=[];
   if(code){
     matched=rows.filter(row=>numbers(row).some(n=>withoutNumber(tokens,n)));
     if(car&&!matched.every(row=>[compact(row.car),compact(row.brand)].includes(compact(car))))conflict="car";
     else for(const row of matched){
       const problem=typeConflict(row,tokens)?{conflict:"type"}:placementConflict(row,tokens);
       if(!problem)continue;
       conflict=problem.conflict;
       const span=codeSpan(text,row);
       if(span)mismatch={sku:row.sku,side:problem.side,start:start+span.start,end:start+span.end};
       break;
     }
   }
   const bothArms=requestsBothArms(tokens);
   const candidate=bothArms?words(query).split(" ").filter(w=>
     !both.test(w)&&!left.test(w)&&!right.test(w)&&!/^(и|і|та|and)$/.test(w)
   ).join(" "):query;
   const stock=conflict?[]:lookup(candidate,rows).filter(({kind,item})=>
     kind==="sku"||kind==="cross"||(!car&&kind==="prefix")||
     (kind==="name"&&compact(car)===compact(item.car))
   );
   const estimate=conflict||stock.length||code?null:examples.find(e=>estimateMatch(query,e.dataset||e))||null;
   const {year,vin}=vehicle;
   const group=[car||stock[0]?.item.car||"",year,vin].join("|");
   return {text,start,car,year,vin,group,quantity,references:matched,stock,estimate,conflict,sideNeeded,bothArms,...(mismatch?{mismatch}:{})};
 });
}

// A shelf click adds a number under the current car, not another car heading.
// This lets later edits re-check every number in that section.
export function addStock(text,target,rows){
 const {car,vehicle}=quotePieces(text,rows);
 const active=[car||target.car,vehicle.year,vehicle.vin].join("|");
 const report=analyzeQuote(text,rows).filter(line=>line.group===active);
 if(report.some(line=>line.references.includes(target)))return text;
 const hit=report.find(line=>line.stock.some(hit=>hit.item===target&&hit.kind==="name"));
 if(hit){
   const at=hit.start+hit.text.length;
   return text.slice(0,at)+" "+target.sku+text.slice(at);
 }
 const heading=car===target.car?"":target.car;
 return [text.trimEnd(),heading,target.sku].filter(Boolean).join("\n");
}

// Remove one parsed range, including its separator, but keep the vehicle
// for the remaining parts even if it was typed on the same line.
export function removePart(input,line){
 const {text,start,car}=line;
 const before=input.slice(0,start),after=input.slice(start+text.length);
 const vehicle=parseNeed(text).car;
 const year=text.match(/\b20[12]\d\b/)?.[0];
 const vin=text.match(vinToken)?.[0];
 let header=vehicle===car?vehicle:"";
 if(!header&&car){
   const bits=(vin?text.replace(vin," "):text).split(/\s+/);
   const first=bits.findIndex(bit=>makes.includes(words(bit)));
   if(first>=0){
     const end=bits.findIndex((bit,i)=>i>first&&(qualifier(words(bit))||partWord.test(words(bit))||pair.test(words(bit))||/\d{5}/.test(bit)));
     header=bits.slice(first,end<0?first+2:end).join(" ").trim();
   }
 }
 const keep=[header,header&&year&&!header.includes(year)?year:"",vin].filter(Boolean).join(" ");
 const left=before.replace(/(?:\s+(?:и|і|та|and)\s+|[\s,;:+/]+|\.\s+)$/iu,"").trimEnd();
 const right=after.replace(/^(?:\s+(?:и|і|та|and)\s+|[\s,;:+/]+|\.\s+)/iu,"").trimStart();
 return [left,keep,right].filter(Boolean).join("\n");
}

// Reconcile only rows created by the picker. A customer may append a
// reference number or a quantity without deselecting the original part.
export function pickerKey(text,rows){
 const tokens=words(withoutQuantity(text)).split(" ");
 for(const row of rows)for(const number of numbers(row)){
   const rest=withoutNumber(tokens,number);
   if(rest)return rest.join(" ");
 }
 return tokens.join(" ");
}
