// Run node scripts/render-v2.mjs to regenerate all three static preview pages.
import { withFooterContacts, footerContactsMarkup } from "./lib/footer-contacts.mjs";
import { withSellerIdentity } from "./lib/seller-identity.mjs";
import { protectEmailLinks } from "./lib/email-protection.mjs";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";

const stockItems = JSON.parse(readFileSync(new URL("stock-catalog.json",import.meta.url),"utf8"));

// Curated part names only. Last column: confirmed historical unit price in UAH, or null.
const history = JSON.parse(readFileSync(new URL("v2-orders.json",import.meta.url),"utf8"));

const locales = ["uk", "ru", "en"];
const paths = ["/v2/", "/v2/ru/", "/v2/en/"];
for (const [index, lang] of locales.entries()) {
  const folder = new URL(".."+paths[index], import.meta.url);
  mkdirSync(folder, {recursive:true});
  const html = withFooterContacts(withSellerIdentity(render(index,lang)));
  writeFileSync(new URL("index.html", folder), protectEmailLinks(html));
}

function render(index, lang) {
const tr = (uk, ru, en) => [uk, ru, en][index];
const site = "https://evline.com.ua";
const icon = name => `<svg aria-hidden="true" class="i"><use href="/v2/icons.svg#${name}"></use></svg>`;
const ext = (path, label) => `<a href="${site + path}" target="_blank" rel="noopener noreferrer">${label} ${icon("ArrowUpRight")}</a>`;
const logo = '<a class="logo" href="#top" aria-label="EVLine"><img src="/assets/logo.svg" width="128" height="52" alt="EVLine"></a>';
const inventory=[];
const products=stockItems.filter(p=>p.inStock && p.price!=null).map(p=>{
  const [family,ru,en]=({
    "UFEC-2905100":["shock","Передний амортизатор","Front shock absorber"],
    "TA70-2904200BF":["arm","Правый нижний рычаг передней подвески","Front lower right control arm"],
    "6608238787":["lamp","Центральный задний фонарь","Center tail light"]
  })[p.sku] || ["",p.name,p.name];
  const car=p.brand+" "+p.model;
  const slug=[p.brand,p.model,p.sku].join("/").toLowerCase();
  const href=site+(lang==="en"?"/en/in-stock/":"/v-nayavnosti/")+slug+"/";
  const price=p.price.toLocaleString(lang==="uk"?"uk-UA":lang,{minimumFractionDigits:p.price%1?2:0,maximumFractionDigits:2});
  inventory.push({brand:p.brand,model:p.model,category:family==="lamp"?"light":"chassis",
    names:[p.name,ru,en],href,sku:p.sku,image:p.thumbnail,price:price+" "+tr("грн","грн","UAH")});
  return `<a hidden data-family="${family}" data-sku="${p.sku}" data-brand="${p.brand}" data-car="${car}" data-cross="${p.cross||""}" href="${href}" target="_blank" rel="noopener noreferrer">
        <img src="${p.thumbnail}" loading="lazy" alt="" width="62" height="54">
        <span><strong>${tr(p.name,ru,en)} · ${car}</strong><span class="code">${p.sku}</span>
          <span class="available">${price} ${tr("грн","грн","UAH")} · <span>${tr("У наявності","В наличии","In stock")}</span></span>
        </span>${icon("ArrowUpRight")}
      </a>`;
}).join("");
const chatLabel=tr("Написати","Написать","Chat");
const chat = `<button class="tg" data-chat>${icon("MessageCircle")}${chatLabel}</button>`;
const phone = '<a class="phone" href="tel:+380935251024" aria-label="+38 (093) 525-10-24">'+icon("Phone")+'<span>+38 (093) 525-10-24</span></a>';
const close = tr("Закрити", "Закрыть", "Close");
const quote = tr("Отримати ціну та строк", "Узнать цену и срок", "Get price and ETA");
const order = `<button class="primary" data-ask>${quote} ${icon("ArrowRight")}</button>`;
const program = tr("Програмування","Программирование","Programming");
const contacts = tr("Контакти","Контакты","Contacts");
const stock = tr("В наявності","В наличии","In stock");
const priceTitle = tr("Каталог і ціни","Каталог и цены","Catalog & prices");
const hours = tr("Пн–Пт, 10:00–18:00","Пн–Пт, 10:00–18:00","Mon–Fri, 10:00–18:00");
const partNames = [
  ["Передня фара","Передняя фара","Headlight"],
  ["Передній бампер","Передний бампер","Front bumper"],
  ["Амортизатор","Амортизатор","Shock absorber"],
  ["Лобове скло","Лобовое стекло","Windscreen"],
  ["Колісний диск","Колёсный диск","Wheel rim"]
];
const names=partNames.map(row=>row[index]);
const prices = [["Zeekr 001",350],["BYD Song Plus",220],["BYD Tang",120],["Li Auto L7",280]];
const categories = {
  body:tr("Кузов","Кузов","Body"),
  light:tr("Оптика","Оптика","Lighting"),
  glass:tr("Скло","Стёкла","Glass"),
  chassis:tr("Ходова та гальма","Ходовая и тормоза","Running gear & brakes"),
  other:tr("Електроніка","Электроника","Electronics")
};
const estimates=prices.map(([car,price],i)=>{
  const brand=car.startsWith("Li Auto")?"Li Auto":car.split(" ")[0];
  return {brand,model:car.slice(brand.length+1),category:["light","body","chassis","glass"][i],
    names:partNames[i],example:i,price:tr("від","от","from")+" $"+price};
});
const requests=history.map(([brand,model,category,uk,ru,en,uah])=>{
  if(!categories[category] || (uah!==null && (!Number.isFinite(uah)||uah<=0)))throw Error("Check v2 order row: "+brand+" "+model);
  return {brand,model,category,names:[uk,ru,en],price:uah?uah.toLocaleString("uk-UA")+" "+tr("грн","грн","UAH"):""};
});
const catalog=[...estimates,...inventory,...requests.filter(r=>r.price),...requests.filter(r=>!r.price)];
const priced=catalog.filter(r=>r.price).length;
const filters=[["",tr("Усі","Все","All"),catalog.length],["priced",tr("З ціною","С ценой","Priced"),priced],["stock",stock,inventory.length]];
const options=entries=>Object.entries(entries).map(([key,label])=>`<option value="${key}">${label}</option>`).join("");
function row({brand,model,category,name,names,example,price,sku,image,href},i){
  const car=brand+" "+model;
  const kind=href?"stock":example!=null?"estimate":price?"past":"request";
  const label={stock,estimate:tr("Орієнтир","Ориентир","Estimate"),past:tr("Ціна в замовленні","Цена в заказе","Past price"),request:tr("Під замовлення","Под заказ","On request")}[kind];
  const tag=href?"a":"button";
  name=name||names[index];
  const action=href?`href="${href}" target="_blank" rel="noopener noreferrer"`:`data-ask data-name="${name}"`;
  const visual=href?`<img src="${image}" width="80" height="56" alt="">`:example!=null?`<span class="part-image"></span>`:"";
  return `<${tag} class="part" ${action} data-brand="${brand}" data-model="${model}" data-car="${car}" data-category="${category}" data-kind="${kind}" data-terms="${names?.join(" ")||name} ${sku||""}" ${i>=7?"hidden":""}>
    ${visual}<span class="description"><span class="model">${car}</span><strong>${name}</strong>${sku?`<span class="model">${sku}</span>`:""}</span>
    <span class="amount"><span class="model">${label}</span><span class="value">${price||tr("Дізнатися ціну","Уточнить цену","Get price")}</span></span>${icon(href?"ArrowUpRight":"ChevronRight")}
  </${tag}>`;
}
const brands = [["byd","BYD"],["zeekr","Zeekr"],["xiaomi","Xiaomi"],["lynk-co","Lynk & Co"],["li-auto","Li Auto"],["nio","NIO"],["denza","Denza"],["avatr-wordmark","AVATR"]];
const steps = [
  [tr("Звіряємо сумісність","Проверяем совместимость","We check the fit"),
   tr("Надішліть модель і назву деталі. За VIN або фото маркування перевіримо кріплення, роз’єми та комплектацію.","Пришлите модель и название детали. По VIN или фото маркировки проверим крепления, разъёмы и комплектацию.","Tell us your model and the part you need. We check mounting points, connectors and trim using your VIN or a photo of the label."),16],
  [tr("Фіксуємо ціну","Фиксируем цену","We agree the price"),
   tr("Порівняємо варіанти й погодимо строк. До оплати зафіксуємо деталь і підсумкову суму в договорі та рахунку.","Сравним варианты и согласуем срок. До оплаты зафиксируем деталь и итоговую сумму в договоре и счёте.","We compare options and agree on timing. Your contract and invoice list the part and total cost before you pay."),1],
  [tr("Показуємо перед відправкою","Показываем до отправки","You see it before it ships"),
   tr("Надішлемо фото запчастини та пакування з Китаю. Після відправлення дамо трек-номер.","Пришлём фото запчасти и упаковки из Китая. После отправки дадим номер для отслеживания.","We send photos of the part and packaging from China, then share a tracking number once it ships."),15]
];
const questions = [
  [tr("Можна замовити без VIN?","Можно заказать без VIN?","Can I order without a VIN?"),tr("Так. Для початку достатньо моделі, року випуску й назви деталі або її фото. Якщо варіанти відрізняються, попросимо VIN до замовлення.","Да. Для начала достаточно модели, года выпуска и названия детали или её фото. Если есть разные варианты, попросим VIN до заказа.","Yes. Start with the model, year and part name or photo. If there are different versions, we’ll ask for the VIN before ordering.")],
  [tr("Скільки часу займає доставка?","Сколько времени занимает доставка?","How long does shipping take?"),tr("Авіа від 20 днів, морем близько 60 днів з моменту відправлення. На підбір та перевірку в Китаї зазвичай потрібно ще 1–4 дні.","Авиа от 20 дней, морем около 60 дней с момента отправки. На подбор и проверку в Китае обычно нужно ещё 1–4 дня.","Air freight takes at least 20 days and sea freight about 60 days from dispatch. Allow another 1–4 days for sourcing and inspection in China.")],
  [tr("Як відбувається оплата?","Как проходит оплата?","How do I pay?"),tr("Суму передоплати узгоджуємо до викупу. Оплата на рахунок ФОП. Ви отримуєте рахунок, договір зі специфікацією та квитанцію.","Предоплату согласуем до выкупа. Оплата на счёт ФОП. Вы получаете счёт, договор со спецификацией и квитанцию.","We agree on the advance payment before purchase. You pay a business bank account and receive an invoice, a contract with the part specification and a receipt.")],
  [tr("Що як запчастина не підійде?","Что если запчасть не подойдёт?","What if the part doesn’t fit?"),tr("Якщо ми помилилися під час підбору за VIN, вирішимо питання за наш рахунок. Умови гарантії на заводський брак повідомимо до оплати.","Если мы ошиблись при подборе по VIN, решим вопрос за наш счёт. Условия гарантии на заводской брак сообщим до оплаты.","If our VIN match was wrong, we’ll resolve it at our expense. We explain the warranty for manufacturing defects before you pay.")]
];
const topics=[
  [tr("VIN або фото","VIN или фото","VIN or photo"),questions[0]],
  [tr("Ціна під ключ","Цена под ключ","All-in price"),[tr("Що входить у ціну?","Что входит в цену?","What’s included?"),tr("Для замовлень з Китаю рахуємо деталь, доставку в Україну та розмитнення. До оплати фіксуємо суму в рахунку та договорі.","Для заказов из Китая считаем деталь, доставку в Украину и растаможку. До оплаты фиксируем сумму в счёте и договоре.","For orders from China we include the part, shipping to Ukraine and customs. We confirm the total in your invoice and contract before payment.")]],
  [tr("Від 20 днів","От 20 дней","From 20 days"),questions[1]]
];
const title = tr("Запчастини для","Запчасти для","Car parts");
const title2 = tr('авто <em>з Китаю</em>', 'авто <em>из Китая</em>', '<em>from China</em>');
const demo = tr("Тестова форма. Дані не надсилаються.","Тестовая форма. Данные не отправляются.","Preview only. No data is sent.");
const upload = tr("Додати фото","Добавить фото","Attach photo");
const channels = [tr("Дзвінок","Звонок","Call"),"Telegram","WhatsApp","Viber","Email"];
const reviews = [
  [tr("Фару на Zeekr 001 в Україні не знайшла ніде. Хлопці знайшли у дилера в Китаї, прислали фото перед відправкою…","Фару на Zeekr 001 в Украине не нашла нигде. Ребята нашли у дилера в Китае, прислали фото перед отправкой…","I couldn’t find a headlight for my Zeekr 001 anywhere in Ukraine. The team found one at a dealer in China and sent me photos before shipping…"),tr("Ірина · Zeekr 001 · Львів","Ирина · Zeekr 001 · Львов","Iryna · Zeekr 001 · Lviv")],
  [tr("Замовляв задній бампер на Song Plus після дрібного ДТП. По VIN підібрали з першого разу…","Заказывал задний бампер на Song Plus после небольшого ДТП. По VIN подобрали с первого раза…","I ordered a rear bumper for my Song Plus after a minor accident. They matched it by VIN on the first try…"),tr("Олександр · BYD Song Plus · Київ","Александр · BYD Song Plus · Киев","Oleksandr · BYD Song Plus · Kyiv")],
  [tr("Працюємо з EVLine пів року: беремо розхідники та оптику під замовлення клієнтів. Жодної помилки підбору за весь час, строки тримають, по оплаті все прозоро.","Работаем с EVLine полгода: берем расходники и оптику под заказы клиентов. Ни одной ошибки подбора за всё время, сроки держат, по оплате всё прозрачно.","We’ve worked with EVLine for six months, ordering service parts and lights for our customers. No matching errors, delivery on schedule and clear payment terms."),tr("СТО-партнер · Київ","СТО-партнёр · Киев","Partner workshop · Kyiv")]
];
const pageTitle = "EVLine | " + tr("Запчастини для авто з Китаю","Запчасти для авто из Китая","Car parts from China");
return `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex,nofollow,noarchive">
  <meta name="referrer" content="no-referrer">
  <meta name="theme-color" content="#ffffff">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'; img-src 'self' blob:;">
  <title>${pageTitle}</title>
  <link rel="icon" href="/assets/logo.svg">
  <link rel="preload" href="/v2/zeekr.webp" as="image">
  <link rel="preload" href="/v2/manrope-cyrillic-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/v2/manrope-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/v2/screen.css">
  <script type="module" src="/v2/preview.js"></script>
</head>
<body>
<header id="top"><div class="wrap bar">
  ${logo}
  <nav id="nav">
    <details><summary>${tr("Запчастини","Запчасти","Parts")} ${icon("ChevronDown")}</summary>
      <div class="drop">
        <button data-ask>${tr("Підібрати запчастину","Подобрать запчасть","Find a part")}</button>
        <a href="#prices">${priceTitle}</a>
        ${ext(tr("/zapchastyny-pislya-dtp/","/ru/zapchasti-posle-dtp/","/en/parts/collision-repair/"),tr("Ремонт після ДТП","Ремонт после ДТП","Collision repair"))}
        ${ext(index===2?"/en/in-stock/":"/v-nayavnosti/", stock)}
      </div>
    </details>
    <details><summary>${program} ${icon("ChevronDown")}</summary>
      <div class="drop">${ext(tr("/byd","/ru/byd","/en/byd/"),"BYD")}${ext(tr("/lynk-co-09/","/ru/lynk-co-09/","/en/lynk-co-09/"),"Lynk & Co 09")}</div>
    </details>
    ${ext(tr("/spivpratsya-sto/","/ru/sotrudnichestvo-sto/","/en/workshops/"),tr("Для СТО","Для СТО","Workshops"))}
    <a href="#contacts">${contacts}</a>
  </nav>
  <div class="tools">
    ${phone}
    <details class="lang"><summary aria-label="${tr("Мова","Язык","Language")}">${icon("Globe")} ${tr("UA","RU","EN")} ${icon("ChevronDown")}</summary>
      <div class="drop">${["Українська","Русский","English"].map((name,i)=>`<a href="${paths[i]}" lang="${locales[i]}">${name}${index===i?icon("Check"):""}</a>`).join("")}</div>
    </details>
    <button class="menu" aria-label="${tr("Меню","Меню","Menu")}" aria-expanded="false" aria-controls="nav">${icon("Menu")}</button>
  </div>
</div></header>
<main>
  <section class="hero">
    <div class="wrap headline">
      <div class="route">${tr("Китай","Китай","China")} ${icon("MoveRight")} ${tr("Україна","Украина","Ukraine")}</div>
      <h1>${title}<br>${title2}</h1>
      <div class="topics">${topics.map(([label],i)=>`<button data-topic="${i}">${label}${icon("ChevronDown")}</button>`).join("")}</div>
      <form id="fast" method="dialog">
      <div class="quick">
        <input type="text" id="need" autocomplete="off" aria-controls="suggestions" maxlength="300" aria-label="${tr("Потрібні деталі","Нужные детали","Parts needed")}" placeholder="${tr("Деталь чи код (необов’язково)","Деталь или код (необязательно)","Part or code (optional)")}">
        <button class="attach" type="button" title="${upload}" aria-label="${upload}">${icon("Camera")}<span hidden></span></button>
      </div>
      <div id="suggestions" aria-live="polite" hidden>
        ${products}
        <div id="identified" hidden>${icon("Check")}<span></span><strong></strong></div>
      </div>
      <div class="actions">
        <input type="tel" id="callback" autocomplete="tel" maxlength="26" required placeholder="${tr("Ваш телефон","Ваш телефон","Phone number")}" aria-label="${tr("Ваш телефон","Ваш телефон","Phone number")}">
        <button type="submit" class="primary">${tr("Дізнатися ціну","Узнать цену","Get a quote")}${icon("ArrowRight")}</button>
      </div>
      <small>${tr("Достатньо телефону. Ми передзвонимо.","Достаточно телефона. Мы перезвоним.","A phone number is enough. We’ll call you.")} <span>${tr("Демо: без надсилання.","Демо: без отправки.","Demo only, not sent.")}</span></small>
      </form>
      <div class="shortcuts">${chat}<a href="#prices">${priceTitle}${icon("ArrowDown")}</a></div>
    </div>
    <div class="car">
      <img src="/v2/zeekr.webp" width="2022" height="778" fetchpriority="high" alt="Zeekr 001">
      ${[0,1,4].map(i=>`<button class="point p${i}" aria-pressed="false" data-name="${names[i]}" aria-label="${names[i]}">${icon("Plus")}${icon("Check")}<span>${names[i]}</span></button>`).join("")}
    </div>
  </section>
  <div class="brands"><div class="wrap brandlist">
    ${brands.map(([src,b])=>`<button data-ask data-car="${b}" title="${b}" class="b-${src}">${src==="denza"?"DENZA":`<img src="/assets/brand-logos/${src}.svg" alt="${b}">`}</button>`).join("")}
  </div></div>
  <section class="prices wrap section" id="prices">
    <div class="section-title"><h2>${priceTitle}</h2><span id="total" aria-live="polite"></span></div>
    <div class="tabs" role="group" aria-label="${priceTitle}">${filters.map(([key,label,n])=>`<button data-filter="${key}" aria-pressed="${!key}">${label} <span>${n}</span></button>`).join("")}</div>
    <div class="filters">
      <input type="search" id="search" maxlength="100" placeholder="${tr("Деталь, авто, артикул","Деталь, авто, артикул","Part, car, OEM number")}" aria-label="${tr("Пошук","Поиск","Search")}">
      <select id="brand" aria-label="${tr("Марка","Марка","Brand")}"><option value="">${tr("Усі марки","Все марки","All makes")}</option>${options(Object.fromEntries([...new Set(catalog.map(x=>x.brand))].sort().map(x=>[x,x])))}</select>
      <select id="model" aria-label="${tr("Модель","Модель","Model")}"><option value="">${tr("Усі моделі","Все модели","All models")}</option></select>
      <select id="category" aria-label="${tr("Категорія","Категория","Category")}"><option value="">${tr("Усі деталі","Все детали","All parts")}</option>${options(categories)}</select>
    </div>
    <div class="legend"><p>${tr("Ціни в $ включають доставку в Україну й розмитнення.","Цены в $ включают доставку в Украину и растаможку.","USD estimates include shipping to Ukraine and customs.")}</p><button id="reset" hidden>${tr("Скинути","Сбросить","Reset")}${icon("X")}</button></div>
    <div class="parts">${catalog.map(row).join("")}</div>
    <div id="empty" hidden><p>${tr("Збігів немає. Підберемо деталь окремо.","Совпадений нет. Подберём деталь отдельно.","No matches. We can source other parts.")}</p><button data-ask>${tr("Запитати менеджера","Спросить менеджера","Ask our team")}${icon("ArrowRight")}</button></div>
    <button id="more">${tr("Показати ще","Показать ещё","Show more")}<span></span> ${icon("ChevronDown")}</button>
    <div class="promise">
      <div>${icon("ShieldCheck")}<p>${tr("Помилилися з підбором за VIN?","Ошиблись при подборе по VIN?","Wrong part after our VIN check?")} <strong>${tr("Вирішимо за наш рахунок.","Решим за наш счёт.","We’ll fix it at our expense.")}</strong></p></div>
      <div>${icon("PackageCheck")}<p>${tr("До оплати фіксуємо ціну та перелік деталей у договорі.","До оплаты фиксируем цену и список деталей в договоре.","Your contract lists all parts and the total before you pay.")}</p></div>
    </div>
  </section>
  <details id="delivery" class="process"><summary class="wrap">${tr("Фото замовлень та відгуки","Фото заказов и отзывы","Orders & reviews")}${icon("ChevronDown")}</summary><div class="wrap section">
    <div class="story">
      <div class="steps">${steps.map(([label,text],i)=>`<button aria-pressed="${!i}" data-step="${i}" data-src="/assets/gallery-${steps[i][2]}.jpg"><span>0${i+1}</span><strong>${label}</strong>${icon('ChevronRight')}<span class="explain">${text}</span></button>`).join('')}</div>
      <figure><img id="evidence" src="/assets/gallery-16.jpg" loading="lazy" alt="${steps[0][0]}"><figcaption>${icon("Camera")} ${tr("Фото замовлень EVLine","Фото заказов EVLine","EVLine order photos")}</figcaption></figure>
    </div>
    <div class="reviews">
      <div aria-live="polite">${reviews.map(([text,by],i)=>`<blockquote ${i?"hidden":""}><p>«${text}»</p><cite>${by}</cite></blockquote>`).join("")}</div>
      <div class="switch"><button aria-label="${tr("Попередній відгук","Предыдущий отзыв","Previous review")}">${icon("ChevronLeft")}</button><span>1 / ${reviews.length}</span><button aria-label="${tr("Наступний відгук","Следующий отзыв","Next review")}">${icon("ChevronRight")}</button></div>
    </div>
  </div></details>
  <section class="wrap section faq"><h2>${tr("Часті запитання","Частые вопросы","Common questions")}</h2>
    <div>${questions.map(([q,a])=>`<details><summary>${q}${icon("Plus")}</summary><p>${a}</p></details>`).join("")}</div>
  </section>
</main>
<footer id="contacts">
  <section class="last"><div class="wrap"><h2>${tr("Яку деталь шукаєте?","Какую деталь ищете?","Which part do you need?")}</h2><div class="actions">${order}</div></div></section>
  ${footerContactsMarkup(lang)}
  <div class="wrap links">
  ${logo}
  <div><strong>${tr("Київ, Оболонська набережна, 1","Киев, Оболонская набережная, 1","1 Obolonska Embankment, Kyiv")}</strong><span>${hours}</span><a href="mailto:evlineukraine@gmail.com">evlineukraine@gmail.com</a></div>
  <div>${ext(tr("/byd","/ru/byd","/en/byd/"),program+" BYD")}${ext(tr("/lynk-co-09/","/ru/lynk-co-09/","/en/lynk-co-09/"), "Lynk & Co 09")}</div>
  <div>${ext(index===2?"/en/in-stock/":"/v-nayavnosti/",stock)}${ext(tr("/privacy/","/ru/privacy/","/en/privacy/"),tr("Конфіденційність","Конфиденциальность","Privacy"))}</div>
</div>
</footer>
${topics.map(([, [title,body]],i)=>`<dialog class="topic" id="topic${i}" aria-labelledby="label${i}"><div class="dialog-head"><h2 id="label${i}">${title}</h2><button class="close" aria-label="${close}">${icon("X")}</button></div><p>${body}</p></dialog>`).join("")}
<dialog id="quote" aria-labelledby="heading">
  <div class="dialog-head"><h2 id="heading">${tr("Підбір запчастин","Подбор запчастей","Find a part")}</h2><button aria-label="${close}" class="close">${icon("X")}</button></div>
  <form method="dialog">
    <label>${tr("Марка та модель","Марка и модель","Make and model")}<input id="car" autocomplete="off" placeholder="Zeekr 001, 2024" required maxlength="100" pattern=".*\\S.*"></label>
    <div id="model-options" hidden></div>
    <label>${tr("Що шукаєте?","Что ищете?","Which part do you need?")}<input id="part" placeholder="${names[0]}, ${names[1].toLowerCase()}" maxlength="300"></label>
    <div id="side" hidden>
      <label for="position">${tr("Сторона за напрямком руху","Сторона по ходу движения","Side facing forward")}</label>
      <select id="position"><option value="">${tr("Не впевнений","Не знаю","Not sure")}</option><option>${tr("Ліва","Левая","Left")}</option><option>${tr("Права","Правая","Right")}</option><option>${tr("Обидві","Обе","Both")}</option></select>
    </div>
    <div class="extras">
      <button type="button" id="show-vin" aria-expanded="false" aria-controls="vin">${icon("Plus")} VIN</button>
      <button type="button" class="upload">${icon("Paperclip")} ${upload}</button>
      <input hidden type="file" multiple id="photo" accept="image/*">
    </div>
    <input hidden id="vin" maxlength="17" minlength="17" pattern="[a-hj-npr-zA-HJ-NPR-Z0-9]{17}" aria-label="VIN" placeholder="VIN · 17 ${tr("символів","символов","characters")}">
    <div class="selected" hidden><span></span><button type="button" aria-label="${tr("Видалити фото","Удалить фото","Remove photo")}">${icon("Trash2")}</button></div>
    <div class="via"><label for="via">${tr("Як з вами зв’язатися?","Как с вами связаться?","How should we reply?")}</label>
      <span class="reply-row">
        <select id="via" aria-label="${tr("Спосіб зв’язку","Способ связи","Contact method")}">${channels.map(x=>`<option>${x}</option>`).join("")}</select>
        <input id="reply" required maxlength="110" aria-label="${channels[0]}" type="tel">
      </span>
    </div>
    <button type="submit" class="primary">${quote}${icon("ArrowRight")}</button>
    <small>${demo}</small>
  </form>
  <div class="complete" hidden>
    ${icon("CircleCheck")}<h3>${tr("Тест завершено","Тест завершён","Preview complete")}</h3>
    <p></p><p>${tr("Це демоверсія. Заявка не надіслана менеджеру.","Это демоверсия. Заявка не отправлена менеджеру.","This is a preview. No request was sent to the team.")}</p>
    <button class="primary">${tr("Готово","Готово","Done")}</button>
  </div>
</dialog>
<dialog id="chats" aria-labelledby="choose">
  <div class="dialog-head"><h2 id="choose">${tr("Написати в EVLine","Написать в EVLine","Message EVLine")}</h2><button class="close" aria-label="${close}">${icon("X")}</button></div>
  ${[["Telegram","https://t.me/evline_support"],["WhatsApp","https://wa.me/380935251024"],["Viber","viber://chat?number=%2B380935251024"]].map(([label,href])=>`<a href="${href}" target="_blank" rel="noopener noreferrer"><img src="/assets/icons/${label.toLowerCase()}.svg" width="26" height="26" alt="">${label}${icon("ArrowUpRight")}</a>`).join("")}
</dialog>
<div class="dock" hidden>${order}${chat}${phone}</div>
</body>
</html>
`;
}
