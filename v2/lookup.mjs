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
    .replace(/з[іи]к[аеиі]?р/g,"zeekr").replace(/денза/g,"denza")
    .replace(/б[іи]д|б[іи]вайд[іи]/g,"byd").replace(/сяом[іи]/g,"xiaomi")
    .replace(/сонг\s*плюс/g,"song plus").replace(/аватр/g,"avatr")
    .replace(/([0-9])х/g,"$1x").replace(/н7/g,"n7")
    .replace(/[^a-zа-яіїєґ0-9]+/gu," ").trim();
}
export function catalogMatch(query,item){
  const text=compact(item.car+" "+item.terms);
  return words(query).split(" ").every(token=>text.includes(token));
}
const compact=s=>words(s).replaceAll(" ","");
const carNames=Object.entries(models).flatMap(([brand,range])=>range.map(m=>brand+" "+m));
export function parseNeed(input) {
  const value=" "+words(input)+" ";
  const matches=carNames.filter(name=>{
    const model=words(name);
    return value.includes(" "+model+" ")||value.includes(" "+compact(model)+" ");
  });
  if(matches.length!==1)return {car:"",rest:words(input)};
  const car=matches[0];
  const rest=value.replace(" "+words(car)+" "," ").replace(" "+compact(car)+" "," ").trim();
  return {car,rest};
}

// Match complete words. A torch (ліхтарик) is not a tail light (ліхтар).
const parts = {
  shock:{
    name:/^(?:аморт(?:ы|и|изатор[ыи]?)?|стойк[аиу]|стійк[аиу]|shocks?|struts?)$/,
    detail:/^(?:передн(?:ий|ій|я|яя|ие|і|ю|юю)|front|absorbers?)$/
  },
  arm:{
    name:/^(?:важіл[ьі]|важеля|рычаг[аи]?|arms?)$/,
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

export function lookup(input, products) {
  const tokens=words(input).split(" "), query=tokens.join("");
  if(query.length<3)return [];
  const found=products.flatMap(item=>{
    const number=compact(item.sku);
    if(query===number)return [{item,kind:"sku"}];
    const refs=(item.cross||"").split("/").map(compact).filter(Boolean);
    for(const code of (item.cross||"").split("/")){
      const base=code.trim().match(/^(\d{8,})-00$/)?.[1];
      if(base)refs.push(base);
    }
    if(refs.includes(query))return [{item,kind:"cross"}];
    if(query.length>=4 && number.startsWith(query))return [{item,kind:"prefix"}];
    const car=compact(item.car);
    if(query===car || query===compact(item.brand))return [{item,kind:"model"}];

    const family=parts[item.family];
    const known=new Set([...words(item.car).split(" "),car]);
    // A matching number must never override a conflicting vehicle, part, side or axle.
    const fits=w=>known.has(w)||context.test(w)||family?.name.test(w)||family?.detail.test(w);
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

// Only surface an estimate for the matching car and an unambiguous part.
export function estimateMatch(input,{car,terms}){
 const parsed=parseNeed(input);
 if(parsed.car!==car)return false;
 if(!parsed.rest)return true;
 const query=words(parsed.rest).split(" ").filter(w=>! /^(20[12]\d|для|на|for|ціна|цена|price)$/.test(w));
 if(!query.length)return true;
 const part=query.join(" ");
 if(terms.includes("Headlight")){
   const lamp=query.filter(w=>!/^(ліва|ліву|права|праву|левая|левую|правая|правую|left|right|передняя|передня|переднюю|передню|front)$/.test(w));
   return lamp.length===1&&/^(фара|фару|фари|фары|headlights?|headlamps?)$/.test(lamp[0]);
 }
 if(terms.includes("Front bumper"))return /^(?:(?:передний|передній|front) )?(бампер|bumper)$/.test(part);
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
