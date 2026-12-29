// All records are local to one garage. A page family decides navigation only.
// Never use it as the key for vehicle-specific questions, files or offers.
function normalized(value) {
  return String(value ?? "").normalize("NFKC").toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu," ").trim()
    // A localized year suffix is presentation, not part of the model.
    .replace(/ (20\d\d) *(?:г|р|год|року|рік|г в|р в)$/," $1")
    .replace(/^(?:бмв|б м в)(?= |$)/,"bmw")
    .replace(/^сяом[іи](?= |$)/,"xiaomi")
    .replace(/^(?:з[іиы]к[ае]?р|з[еє]к[ае]?р|zeekr)(?= |[0-9]|$) */,"zeekr ")
    .replace(/^(?:б[іи]д|б[іи]вайд[іи]|б[іи] вай д[іи])(?= |$)/,"byd")
    .replace(/^(?:byd )?денза(?= |$)/,"denza")
    .replace(/^(?:byd )?(?:янг? ?ванг?|янг? ?вань|yang wang)(?= |$)/,"yangwang")
    .replace(/^(?:byd )?(?:фан[г]? ч[еэ]н[г]? бао|fangchengbao)(?= |$)/,"fang cheng bao")
    .replace(/^(?:л[іи]нк|lynk|link)(?: *(?:co|ко))?(?= |09|$) */,"lynk ")
    .replace(/^(?:zeekr )?([89]) *[хx](?= |$)/,"zeekr $1x")
    .replace(/^(?:lynk 0?9|09)(?= |$)/,"lynk 09")
    // Model-only searches use the same identity as the full vehicle name.
    .replace(/^(song plus|song pro|song l|yuan up|seal|tang|han|atto 3|dolphin|sea lion 0[67]|sealion 7)(?= *([12]\d{3})?$)/,"byd $1")
    .replace(/^(?:byd )?(denza|yangwang|fang cheng bao)(?= |$)/,"$1")
    .replace(/^н(?=[78]l?(?: |$))/,"n")
    .replace(/^(n7|n8l?|d9)(?= +20\d\d$|$)/,"denza $1")
    .replace(/^(?:(?:byd|fang cheng bao) )?(?:bao|leopard) ([58])(?= |$)/,"fang cheng bao $1")
    .replace(/^(u[89])(?= 20\d\d$|$)/,"yangwang $1")
    .replace(/^(001|007|009|7[xх])(?= 20\d\d$|$)/,"zeekr $1")
    .replace(/^zeekr 7х(?= |$)/,"zeekr 7x")
    .replace(/^(?:bmw )?(i[xх]3?|[xх][1-7]|i[34578])(?= 20\d\d$|$)/,(_,m)=>"bmw "+m.replace("х","x"))
    .replace(/^(su7|yu7)(?= 20\d\d$|$)/,"xiaomi $1")
    .replace(/^(model [3xys])(?= 20\d\d$|$)/,"tesla $1")
    .replace(/^(q[2-8])(?= 20\d\d$|$)/,"audi $1")
    .replace(/^(el6|es[68]|et5)(?= 20\d\d$|$)/,"nio $1")
    .replace(/^(l[6789])(?= 20\d\d$|$)/,"li auto $1")
    .replace(/^(xc[469]0)(?= 20\d\d$|$)/,"volvo $1")
    .replace(/^vw(?= |$)/,"volkswagen")
    .replace(/^(?:volkswagen )?id *([3467])(?= 20\d\d$|$)/,"volkswagen id $1")
    .replace(/^denza н(?=\d)/,"denza n")
    .trim();
}

const subBrand=/^(?:byd )?(?:denza|yangwang|fang cheng bao)(?: |$)/;

export function family(model) {
  const key=normalized(model);
  if(!key)return "";
  if(subBrand.test(key)||/^byd(?: |$)/.test(key))return "byd";
  if(/^zeekr(?: |$)/.test(key))return "zeekr";
  if(/^lynk(?: |$)/.test(key))return "lynk";
  return "other";
}

export function classify(model) {
  const key=normalized(model);
  if(subBrand.test(key))return "sub";
  switch(family(key)){
    case "zeekr":return /^zeekr [89]x(?: 20\d\d)?$/.test(key)?"zeekr":"other";
    case "lynk":return /^lynk 09(?: 20\d\d)?$/.test(key)?"lynk":"other";
    default:return family(key);
  }
}

const pages={byd:"BYD",zeekr:"Zeekr",lynk:"Lynk & Co 09"};
const year=/ 20\d\d$/;
const withoutYear=key=>key.replace(year,"");
const makes=["byd","denza","yangwang","fang cheng bao","zeekr","lynk"];
const compoundMakes=new Set(["li auto","mercedes benz","land rover","alfa romeo","great wall"]);
function refinement(from,to) {
  if(!from)return true;
  if(year.test(from)&&year.test(to)&&from.slice(-4)!==to.slice(-4))return false;
  from=withoutYear(from);
  to=withoutYear(to);
  if(from===to)return true;
  // Only a bare make may gain a model. "BMW iX" → "BMW iX3" is a switch.
  if(to.startsWith(from+" ") && family(from)==="other" &&
      (compoundMakes.has(from)||/^\p{L}{3,}$/u.test(from)))return true;
  if(subBrand.test(to)&&!subBrand.test(from)&&/^byd(?: |$)/.test(from))return false;
  // A brand or its unfinished prefix can be completed once. A model cannot
  // be silently changed into another one, even within the same page family.
  if(["zeekr 9x","zeekr 8x","lynk 09"].includes(to)&&to.startsWith(from))return true;
  return makes.some(make=>make.startsWith(from)&&(to===make||to.startsWith(make+" ")));
}
function hasContent(draft) {
  return Boolean(draft.value?.trim()||draft.files?.length||draft.rejected?.length||
    draft.tasks.size||draft.services.size||draft.vin);
}

export function createGarage(createEmpty) {
  const stored=new Map();
  const fresh=tel=>({...createEmpty(),model:"",tasks:new Set(),services:new Set(),...(tel?{tel}:{})});
  let current=fresh(), edit=null;

  // A typing session is one operation. Intermediate values like "Zeekr 9"
  // never overwrite a saved car or become additional drafts.
  function begin() {
    if(!edit)edit={base:current,source:current};
    return current;
  }
  // A shorthand can recover one unambiguous record, never guess between years.
  function findStored(key) {
    if(stored.has(key))return stored.get(key);
    if(year.test(key))return stored.get(withoutYear(key));
    const matches=[];
    for(const [id,d] of stored)if(withoutYear(id)===key)matches.push(d);
    return matches.length===1?matches[0]:undefined;
  }
  function type(model) {
    begin();
    const {base}=edit;
    const from=normalized(base.model),to=normalized(model);
    // An explicit saved choice wins over a matching shorthand in the editor.
    const source=to===from ? base : stored.get(to) ||
      (withoutYear(from)===to ? base : findStored(to)) ||
      (refinement(from,to)?base:fresh(base.tel));
    edit.source=source;
    current=source.model===model?source:{...source,model};
    return current;
  }
  function end() {
    if(!edit)return current;
    const {base,source}=edit;
    if(source!==base&&hasContent(base))stored.set(normalized(base.model),base);
    const key=normalized(source.model);
    if(stored.get(key)===source)stored.delete(key);
    edit=null;
    return current;
  }
  function select(model) {
    end();
    // A button for a model may omit the year already provided by the owner.
    const key=normalized(model);
    const previous=stored.get(key) ||
      (withoutYear(normalized(current.model))===key?current:findStored(key));
    const keepYear=previous&&year.test(normalized(previous.model))&&!year.test(key);
    type(keepYear?previous.model:model);
    return end();
  }
  function separate(model) {
    end();
    if(!current.model&&hasContent(current)){
      stored.set("",current);
      current=fresh(current.tel);
    }
    return select(model);
  }
  function saved() {
    const list=Array.from(stored.values());
    if(edit&&edit.source!==edit.base)list.push(edit.base);
    return list.reverse().filter(d=>d!==edit?.source&&hasContent(d));
  }
  function open(key) {
    end();
    if(!key||family(current.model)===key)return current;
    const last=saved().find(d=>family(d.model)===key);
    return select(last?.model??pages[key]??"");
  }
  return {get current(){return current},begin,type,end,select,separate,saved,open};
}
