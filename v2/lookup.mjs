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

const parts = {
  shock:/^(аморт|стойк|стійк|shock|strut)/,
  arm:/^(важіл|рычаг|arm$)/,
  lamp:/^(фонар|ліхтар|taillight|tail$)/
};
export function lookup(input, products) {
  const query=compact(input);
  if(query.length<3||/[,;\n]/.test(input))return [];
  const found=products.flatMap(item=>{
    const number=compact(item.sku);
    if(query===number)return [{item,kind:"sku"}];
    if(item.cross.split("/").some(n=>compact(n)===query))return [{item,kind:"cross"}];
    if(query.length>=4 && number.startsWith(query))return [{item,kind:"prefix"}];
    const car=compact(item.car);
    if(query===car || query===compact(item.brand))return [{item,kind:"model"}];
    const tokens=words(input).split(" ");
    const aliases=parts[item.family];
    if(!aliases || !tokens.some(w=>aliases.test(w)))return [];
    // Suppress unrelated suggestions (another car, side, axle or unknown part).
    const known=new Set(words(item.car).split(" "));
    const fits=tokens.every(w=>known.has(w)||aliases.test(w)||w===car||
      (item.family==="shock" && /^(передн|front$)/.test(w))||
      (item.family==="arm" && /^(прав|нижн|передн|подвеск|підвіск|right$|front$|lower$|control$)/.test(w))||
      (item.family==="lamp" && /^(задн|централ|rear$|center$|light$)/.test(w)));
    return fits?[{item,kind:"name"}]:[];
  });
  return found.slice(0,3);
}

export function needsSide(input) {
  if(/[,;\n]/.test(input))return false;
  const tokens=words(input).split(" ");
  return tokens.some(w=>/^(фара$|фару$|фари$|фары$|зеркал|дзеркал|крило|крыло|headlamp|headlight|mirror|fender)/.test(w))
    && !tokens.some(w=>/^(лев|лів|прав|обе$|обидв|пара$|left$|right$|pair$|both$)/.test(w));
}
