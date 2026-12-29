// All records are local to one garage. A page family decides navigation only.
// Never use it as the key for vehicle-specific questions, files or offers.
function normalized(value) {
  return String(value ?? "").normalize("NFKC").toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu," ").trim()
    .replace(/^(?:з[іиы]к[ае]?р|з[еє]к[ае]?р|zeekr)(?= |[0-9]|$) */,"zeekr ")
    .replace(/^(?:б[іи]д|б[іи]вайд[іи]|б[іи] вай д[іи])(?= |$)/,"byd")
    .replace(/^денза(?= |$)/,"denza")
    .replace(/^(?:янг? ?ванг?|янг? ?вань|yang wang)(?= |$)/,"yangwang")
    .replace(/^(?:фан[г]? ч[еэ]н[г]? бао|fangchengbao)(?= |$)/,"fang cheng bao")
    .replace(/^(?:л[іи]нк|lynk|link)(?: *(?:co|ко))?(?= |09|$) */,"lynk ")
    .replace(/^(?:zeekr )?([89]) *[хx](?= |$)/,"zeekr $1x")
    .replace(/^(?:lynk 0?9|09)(?= |$)/,"lynk 09")
    // Model-only searches use the same identity as the full vehicle name.
    .replace(/^(song plus|song pro|song l|yuan up|seal|tang|han|atto 3|dolphin|sea lion 0[67]|sealion 7)(?= *([12]\d{3})?$)/,"byd $1")
    .replace(/^(n7|n8l?|d9)(?= +20\d\d$|$)/,"denza $1")
    .replace(/^(?:byd )?(?:leopard|bao) ([58])(?= |$)/,"fang cheng bao $1")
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
const identity=value=>normalized(value).replace(/ 20\d\d$/,"");
const makes=["byd","denza","yangwang","fang cheng bao","zeekr","lynk"];
function refinement(from,to) {
  if(!from)return true;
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
  function type(model) {
    begin();
    const {base}=edit;
    const from=identity(base.model),to=identity(model);
    const source=to===from ? base :
      stored.get(to) || (refinement(from,to)?base:fresh(base.tel));
    edit.source=source;
    current=source.model===model?source:{...source,model};
    return current;
  }
  function end() {
    if(!edit)return current;
    const {base,source}=edit;
    if(source!==base&&hasContent(base))stored.set(identity(base.model),base);
    stored.delete(identity(current.model));
    edit=null;
    return current;
  }
  function select(model) {
    end();
    // A button for a model may omit the year already provided by the owner.
    const previous=identity(current.model)===identity(model)?current:stored.get(identity(model));
    const keepYear=previous&&/ 20\d\d$/.test(normalized(previous.model))&&!/ 20\d\d$/.test(normalized(model));
    type(keepYear?previous.model:model);
    return end();
  }
  function saved() {
    const list=Array.from(stored.values());
    if(edit&&edit.source!==edit.base)list.push(edit.base);
    return list.reverse().filter(d=>identity(d.model)!==identity(current.model)&&hasContent(d));
  }
  function open(key) {
    end();
    if(!key||family(current.model)===key)return current;
    const last=saved().find(d=>family(d.model)===key);
    return select(last?.model??pages[key]??"");
  }
  return {get current(){return current},begin,type,end,select,saved,open};
}
