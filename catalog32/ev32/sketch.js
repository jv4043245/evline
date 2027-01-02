// Category drawings only. No stock images or product-specific markings.
(()=>{
 const ring=(x,y,r)=>`M${x-r} ${y}a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 -${2*r} 0Z`;
 const hub=ring(32,32,6);
 // Each silhouette, detail and accent is drawn on the same 64-unit grid.
 const art={
  hood:['M9 24L17 14Q32 11 47 14L55 24L51 47Q32 53 13 47Z','M10 38Q32 45 54 38','M18 21L23 35M46 21L41 35'],
  radiator:['M11 15H53V49H11ZM6 18H11V46H6ZM53 18H58V46H53Z','M15 21H49M15 27H49M15 33H49M15 39H49M15 44H49M18 15V10H27V15M38 49V54H46V49','M21 20V44M32 20V44M43 20V44'],
  grille:['M6 20Q32 14 58 20L50 43Q32 49 14 43Z','M14 24Q32 20 50 24L45 38Q32 42 19 38Z','M22 28H42M24 34H40'],
  shaft:['M6 23H13V41H6ZM13 20H21V44H13ZM21 28H43V36H21ZM43 20H51V44H43ZM51 23H58V41H51Z','M16 25V39M48 25V39','M26 23V41M38 23V41'],
  rack:['M6 29H17V35H6ZM17 24H47V40H17ZM47 29H58V35H47ZM29 24L37 11L44 15L39 24Z','M13 26V38M51 26V38M22 24V40M42 24V40','M27 31H37M27 35H37'],
  belt:['M19 8H43L48 15V32L42 38H22L16 32V15ZM25 38V55H39V38Z','M22 16H42V23H22ZM29 44H35V49H29Z','M24 30H40'],
  bracket:['M12 10H26V35H53V50H12Z',ring(19,18,3)+ring(44,42,3),'M18 30V43H32'],
  handle:['M7 27Q8 21 18 21H49Q56 21 57 27L55 40H9Z','M13 33Q32 27 51 33M44 22V31','M17 36H39'],
  compressor:['M16 18H46L51 24V44H16ZM9 23H16V41H9ZM51 28H57V40H51Z','M23 18V12H31V18M23 44V50H31V44M37 44V50H45V44'+ring(34,31,9),ring(34,31,4)],
  wing:['M7 24L43 14H55L51 47H43Q40 27 27 30Q15 31 15 47H7Z','M9 26L26 24M47 20L46 35','M30 23L40 21'],
  emblem:[ring(32,32,21),ring(32,32,16),'M22 30L32 37L42 30'],
  boot:['M9 24H16V40H9ZM16 20L48 13V51L16 44ZM48 19H55V45H48Z','M23 20V44M39 17V47','M30 18V46'],
  duct:['M7 20H22L52 11H57V53H52L22 44H7Z','M22 20V44M51 13V51','M30 26L43 23M30 33H43M30 39L43 42'],
  module:['M12 12H52V45H12ZM7 20H12V36H7ZM52 20H57V36H52Z','M16 45V52H29V45M35 45V52H48V45M19 18H45M19 39H45','M21 23V34M26 23V34M32 23V34M38 23V34M43 23V34'],
  board:['M11 10H53V54H11Z','M23 23H41V41H23ZM17 17H18M46 47H47M30 23V15H40M34 41V49H24M23 29H17V37M41 35H47V27','M29 29H35V35H29ZM40 15H44M20 49H24'],
  camera:['M9 20H55V49H9ZM17 20L21 14H43L47 20Z',ring(32,34,11)+'M48 26H49',ring(32,34,5)],
  sensor:['M11 25H29V43H11ZM29 19H36V49H29Z','M11 30H6V38H11M17 31H22','M43 26Q50 34 43 42M49 20Q62 34 49 48'],
  key:['M22 10Q32 5 42 10L46 40Q46 54 32 55Q18 54 18 40Z','M22 36H42M28 46H36','M27 21H37V29H27ZM29 21V18A3 3 0 0 1 35 18V21'],
  start:[ring(32,32,22),ring(32,32,17),'M32 21V31M25 25A10 10 0 1 0 39 25'],
  glass:['M8 43L13 22Q15 17 22 16L44 13Q49 13 50 18L56 43L55 48H9Z','M9 43H55','M22 33L31 24M30 36L41 25'],
  lamp:['M6 22Q6 17 11 18L46 23Q58 25 56 34L52 44Q50 48 44 47L18 43Q12 42 10 36Z','M11 24L39 28L36 39L18 37Z'+ring(46,35,5),'M17 29L31 31M20 33L29 34'],
  wheel:[ring(32,32,23),ring(32,32,17)+hub,'M32 26V15M38 30L48 27M36 37L42 45M28 37L22 45M26 30L16 27'],
  brakes:['M8 26Q32 4 56 26L52 41L44 48Q32 39 20 48L12 41Z','M14 28Q32 13 50 28L46 39Q32 32 18 39Z','M32 22V35M23 26L25 34M41 26L39 34'],
  shock:['M25 14H39V41H25ZM27 41H37V50H27Z'+ring(32,10,4)+ring(32,54,4),'M20 14H44M20 41H44','M20 22L44 17M20 29L44 24M20 36L44 31'],
  arm:['M8 18Q7 9 16 10L50 16Q60 19 53 27L27 51Q19 58 15 47Z',ring(15,17,3)+ring(49,22,3)+ring(22,45,4),'M20 24L39 25L24 36Z'],
  hatch:['M8 33L15 16Q17 12 22 12H42Q47 12 49 16L56 33L52 51H12Z','M16 29L21 17H43L48 29ZM10 34H54M27 46H37','M16 39H24M40 39H48'],
  arch:['M6 46Q9 14 32 14Q55 14 58 46L49 49Q46 24 32 24Q18 24 15 49Z','M11 40L15 41M49 41L53 40','M22 22L24 21M40 21L42 22'],
  bar:['M6 25Q32 17 58 25V37Q32 30 6 37Z','M13 36V45H21V34M43 34V45H51V36','M13 29H16M48 29H51M27 27H37'],
  trim:['M6 22L20 27H44L58 22L55 34L44 40H20L9 34Z','M20 34H44','M11 29L15 31M49 31L53 29'],
  body:['M6 21L15 18H49L58 21L55 44L47 47H17L9 44Z','M8 26L18 29H46L56 26M17 44L21 35H43L47 44','M12 34L15 35M49 35L52 34M27 40H37'],
  door:['M11 29L26 13H51L54 30L49 51H13Z','M18 29L29 18H46L48 29ZM12 34H52','M38 40H45'],
  seal:[ring(32,32,21),ring(32,32,12),'M19 22Q23 16 31 16'],
  plug:['M15 20L22 11H42L49 20V27H15ZM22 27H42V48L36 54H28L22 48Z','M15 20H49M27 11V20M37 11V20','M23 35L41 31M23 42L41 38M24 49L41 45'],
  service:['M22 9H42L48 17V46L42 54H22L16 46V17Z','M17 18H47M17 45H47','M25 24V39M32 24V39M39 24V39'],
  other:['M10 21L32 10L54 21V44L32 55L10 44Z','M10 21L32 32L54 21M32 32V55','M22 16L43 27V36']
 };
 const rules=[
  [/амортизатор|упор двер|упор дверц/,'shock'],[/кронштейн/,'bracket'],[/радар/,'sensor'],
  [/молдинг|планка|защитный щиток|захисний щиток|кожух/,'trim'],[/ручки/,'handle'],
  [/капот/,'hood'],[/компрессор|компресор/,'compressor'],[/реш[её]тка|решітка/,'grille'],
  [/^рад[иі]атор/,'radiator'],[/ремень безопасности|ремінь безпеки/,'belt'],
  [/полуось|піввісь|карданн|рулевая колонка|кермова колонка/,'shaft'],[/пыльник|пильовик/,'boot'],
  [/рулевая рейка|кермова рейка/,'rack'],[/сайлентблок/,'seal'],[/крыло|крило|боковина/,'wing'],
  [/эмблем|емблем/,'emblem'],[/воздуховод|повітропровід/,'duct'],
  [/(?:^|[ -])плат[аыиуе](?=$|[ -])|печатн|друкован|\bpcb\b/,'board'],
  [/блок (управ|керув|контрол)|модул|контрол[её]|\b(ecu|bms|tcu)\b/,'module'],
  [/камер/,'camera'],[/датчик|сенсор/,'sensor'],[/ключ|брел/,'key'],[/кнопк/,'start'],
  [/стекл|стёкл|скло/,'glass'],[/фонар|ліхтар|фара|св[еі]т[ло]/,'lamp'],
  [/колодк|гальмівн.*диск|тормозн.*диск/,'brakes'],[/рычаг|важ[іе]л/,'arm'],
  [/диск|ковпач|колпач|запасного колес/,'wheel'],[/шайб|уплотн|ущільн/,'seal'],[/пробк/,'plug'],
  [/усилител|підсилювач/,'bar'],[/арк[иі]|підкрил|подкрыл|бр[ыи]з[гк]/,'arch'],
  [/накладк|молдинг/,'trim'],[/багажник/,'hatch'],[/двер/,'door'],[/бампер/,'body']
 ];
 const fallback={light:'lamp',electric:'module',glass:'glass',wheel:'wheel',body:'body',service:'service'};
 function draw(parent,x){
  const text=[x.title,x.uk].join(' ').toLowerCase();
  const key=rules.find(([pattern])=>pattern.test(text))?.[1]||fallback[x.group]||'other';
  const [shape,detail,accent]=art[key];
  const box=document.createElement('span');
  box.className='part-sketch';
  box.dataset.kind=key;
  box.setAttribute('aria-hidden','true');
  box.style.cssText='display:block;flex:none;width:clamp(56px,16vw,70px);line-height:0';
  box.innerHTML=`<svg viewBox="0 0 64 64" width="100%" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64" rx="14" fill="#edf6f5"/><g stroke="#204755" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" fill="none"><path fill="#fff" d="${shape}"/><path d="${detail}"/><path stroke="#009576" stroke-width="2.8" d="${accent}"/></g></svg>`;
  parent.prepend(box);
 }
 window.evlinePartSketch=draw;
})();
