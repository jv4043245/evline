// Концепт EVLine 3.0. Пересобрать все страницы: node scripts/render-v3.mjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { withFooterContacts } from "./lib/footer-contacts.mjs";
import { withSellerIdentity } from "./lib/seller-identity.mjs";
import { protectEmailLinks } from "./lib/email-protection.mjs";
import { PARTS, MODELS, BRANDS, GUIDES, STOCK_NAMES, PHOTOS } from "./v3-data.mjs";

const stock = JSON.parse(readFileSync(new URL("stock-catalog.json", import.meta.url), "utf8"))
  .filter(p => p.inStock && STOCK_NAMES[p.sku]);
const V = "20261222-2";
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const slugify = s => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const seo = n => `/assets/images/seo-photos/${n}.jpg`;

for (const lang of ["uk", "ru"]) build(lang);
console.log("v3: готово");

function build(lang) {
  const ru = lang === "ru";
  const t = (uk, r) => (ru ? r : uk);
  const base = ru ? "/v3/ru/" : "/v3/";
  const carUrl = slug => `${base}avto/${slug}/`;
  const uah = n => n.toLocaleString("uk-UA", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const partName = key => PARTS.find(p => p[0] === key)[ru ? 2 : 1];
  const icon = id => `<svg class="i" aria-hidden="true"><use href="/v3/icons.svg?v=${V}#${id}"/></svg>`;

  const cars = [
    ...MODELS.map(([slug, brand, model, img, parts, alias]) => ({ slug, brand, model, name: `${brand} ${model}`, img, parts: parts.split(" ").filter(Boolean), alias })),
    ...BRANDS.map(([brand, model, img, alias]) => ({ slug: slugify(brand), brand, model: "", name: brand, img: seo(img), shown: model, parts: [], alias })),
  ];
  const stockItems = stock.map(p => {
    const [car, part, ruName] = STOCK_NAMES[p.sku];
    return { car, part, sku: p.sku, name: t(p.name, ruName), price: uah(p.price), img: p.thumbnail, carName: `${p.brand} ${p.model}`,
      href: `/v-nayavnosti/${p.brand}/${p.model}/${p.sku}/`.toLowerCase() };
  });
  const data = {
    lang,
    parts: PARTS.map(p => ({ k: p[0], n: p[ru ? 2 : 1], o: p[ru ? 4 : 3] })),
    cars: cars.map(c => ({ s: c.slug, n: c.name, a: c.alias, p: c.parts })),
    guides: GUIDES.map(([car, part, usd, uk, r]) => ({ car, part, usd, n: t(uk, r) })),
    stock: stockItems.map(({ car, part, name, price, href }) => ({ car, part, name, price, href })),
  };

  // Боковой силуэт. Каждая зона добавляет деталь в заявку; с клавиатуры то же делают кнопки в форме.
  const zone = (part, opt, d) => `<path class="z" data-part="${part}"${opt === "" ? "" : ` data-opt="${opt}"`} d="${d}"/>`;
  const wheel = (x, i) => {
    const spokes = [0, 72, 144, 216, 288].map(a => {
      const r = a * Math.PI / 180;
      return `M${x} 172L${(x + 28 * Math.sin(r)).toFixed(1)} ${(172 - 28 * Math.cos(r)).toFixed(1)}`;
    }).join("");
    return `<g class="z wheel" data-part="suspension" data-opt="${i}"><circle cx="${x}" cy="172" r="41"/><circle class="rim" cx="${x}" cy="172" r="30"/><path class="spoke" d="${spokes}"/><circle class="hub" cx="${x}" cy="172" r="6"/></g>`;
  };
  const drawing = `<svg class="car" viewBox="0 0 640 226" role="img" aria-label="${t("Схема авто: торкніться деталі, щоб додати її в запит", "Схема авто: коснитесь детали, чтобы добавить её в заявку")}">
    <ellipse class="shade" cx="322" cy="211" rx="290" ry="9"/>
    <path class="under" d="M54 172H592L586 186H56Z"/>
    <path class="body" d="M54 172C44 156 42 136 50 117L64 101C102 88 150 79 208 75L284 27C328 9 412 9 466 27C510 41 544 58 572 79L596 85C606 101 606 130 598 158L588 172H540A48 48 0 0 0 444 172H198A48 48 0 0 0 102 172Z"/>
    ${zone("hood", "", "M66 100C104 87 152 79 208 75L220 83C184 86 150 92 122 99C100 99 82 101 66 100Z")}
    ${zone("bumper", 0, "M49 119L104 124L109 146C104 154 102 163 102 172H54C43 156 42 136 49 119Z")}
    ${zone("fender", "", "M124 100C152 93 186 88 218 86L214 172H198A48 48 0 0 0 110 145L106 123Z")}
    ${zone("headlight", "", "M64 103C84 102 102 102 121 101L104 121L51 116Z")}
    ${zone("glass", 0, "M214 75L287 29L302 24L232 81L222 82Z")}
    ${zone("glass", 1, "M238 81L306 33C324 26 344 23 362 22L364 80Z")}
    ${zone("glass", 1, "M371 80L369 22C410 21 446 26 474 36L514 73C506 77 496 79 484 79Z")}
    ${zone("door", 0, "M222 88L364 84V172H219Z")}
    ${zone("door", 2, "M371 84L484 83C496 83 507 81 516 78L508 106C502 120 480 125 462 134A48 48 0 0 0 444 172H371Z")}
    ${zone("glass", 2, "M480 36C514 47 543 62 568 79L520 75Z")}
    ${zone("fender", "", "M522 79L552 82L548 118L526 137A48 48 0 0 0 464 133C482 124 505 119 511 105Z")}
    ${zone("trunk", "", "M556 82L572 82L596 88L600 97L562 95Z")}
    ${zone("taillight", "", "M558 98L601 100C604 107 604 113 604 119L553 116Z")}
    ${zone("bumper", 1, "M551 119L604 123C604 136 602 148 598 158L588 172H540A48 48 0 0 0 528 140Z")}
    <path class="line" d="M330 106H350M456 104H476"/>
    ${zone("mirror", "", "M226 71C238 65 252 66 256 73L252 83L232 84C226 81 224 75 226 71Z")}
    <path class="under" d="M102 186V172A48 48 0 0 1 198 172V186ZM444 186V172A48 48 0 0 1 540 172V186Z"/>
    ${wheel(150, 0)}${wheel(492, 1)}
  </svg>`;

  const tool = car => `<form class="ask" id="ask" data-lead-form data-demo-form novalidate${car ? ` data-car="${car.slug}"` : ""}>
    <div class="fill" id="fill">
      <div class="f combo">
        <label for="car">Машина</label>
        <input id="car" name="car" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="false" aria-controls="car-list" aria-autocomplete="list" placeholder="${t("Song Plus, Zeekr 001 або VIN", "Song Plus, Zeekr 001 или VIN")}"${car ? ` value="${esc(car.name)}"` : ""}>
        <ul id="car-list" role="listbox" aria-label="${t("Моделі", "Модели")}" hidden></ul>
        <p class="note" id="car-note" aria-live="polite" hidden></p>
      </div>
      <div class="f">
        <label for="need">${t("Що потрібно", "Что нужно")}</label>
        <ul id="picked" aria-label="${t("Обрані деталі", "Выбранные детали")}"></ul>
        <div class="need"><input id="need" name="need" autocomplete="off" placeholder="${t("Назва або артикул", "Название или артикул")}">
          <label class="cam" title="${t("Додати фото", "Добавить фото")}">${icon("cam")}<span class="vh">${t("Додати фото", "Добавить фото")}</span><input type="file" id="photo" accept="image/*" multiple></label></div>
        <p class="note" id="photo-note" aria-live="polite" hidden></p>
        <div class="chips" id="chips"></div>
        <p class="hint" id="hint" aria-live="polite" hidden></p>
      </div>
      <div class="f">
        <label for="phone">Телефон</label>
        <input id="phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+380">
        <p class="err" id="phone-err" role="alert" hidden></p>
      </div>
      <button class="go" type="submit">${t("Дізнатися ціну і строк", "Узнать цену и срок")}</button>
      <p class="live" id="live"></p>
    </div>
    <div class="done" id="done" tabindex="-1" hidden>
      <h2>${t("Запит готовий", "Заявка готова")}</h2>
      <p class="demo">${t("Це демоверсія: менеджеру нічого не надіслано.", "Это демоверсия: менеджеру ничего не отправлено.")}</p>
      <dl id="slip"></dl>
      <div id="more"><label for="vin">${t("Додайте VIN, і ціна буде точнішою", "Добавьте VIN, и цена будет точнее")}</label>
        <div class="need"><input id="vin" autocomplete="off" spellcheck="false" maxlength="20" placeholder="${t("17 символів з техпаспорта", "17 символов из техпаспорта")}"><button type="button" id="vin-add">${t("Додати", "Добавить")}</button></div>
        <p class="note" id="vin-note" aria-live="polite" hidden></p></div>
      <p class="q">${t("Куди надіслати розрахунок?", "Куда прислать расчёт?")}</p>
      <div class="way" id="way" role="group">${["Telegram", "Viber", "WhatsApp", t("Дзвінок", "Звонок")].map(n => `<button type="button" aria-pressed="false">${n}</button>`).join("")}</div>
      <p class="note" id="way-note" aria-live="polite" hidden></p>
      <button type="button" class="back" id="back">${t("Змінити запит", "Изменить заявку")}</button>
    </div>
  </form>`;

  const messengers = `<div class="msg"><span>${t("Або напишіть:", "Или напишите:")}</span>${[["Telegram", "https://t.me/evline_support"], ["Viber", "viber://chat?number=%2B380935251024"], ["WhatsApp", "https://wa.me/380935251024"]].map(([n, h]) => `<a href="${h}"${h.startsWith("https") ? ' target="_blank" rel="noopener noreferrer"' : ""}><img src="/assets/icons/${n.toLowerCase()}.svg" width="22" height="22" alt="">${n}</a>`).join("")}</div>`;
  const hero = (h1, sub, car) => `<section class="hero"><div class="wrap">
    <div class="say"><h1>${h1}</h1><p>${sub}</p>${messengers}</div>
    <div class="draw">${drawing}<p>${t("Торкніться деталі на авто, і вона з'явиться в запиті", "Коснитесь детали на авто, и она появится в заявке")}</p></div>
    ${tool(car)}
  </div></section>`;

  const links = list => list.map(([h, n]) => `<a href="${h}">${esc(n)}</a>`).join("");
  const byd = [t("/byd", "/ru/byd"), t("Програмування BYD", "Программирование BYD")];
  const nav = [
    [`${base}#avto`, "Марки"], [`${base}#ceny`, t("Ціни", "Цены")], ["/v-nayavnosti/", t("В наявності", "В наличии")],
    [`${base}dostavka/`, "Доставка"], [`${base}oplata/`, t("Оплата і гарантія", "Оплата и гарантия")],
    [`${base}zakazy/`, t("Фото замовлень", "Фото заказов")], byd,
  ];

  function page(path, title, desc, main, withTool = false) {
    const other = ru ? `/v3/${path}` : `/v3/ru/${path}`;
    const html = `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex,nofollow,noarchive">
<meta name="theme-color" content="#1d5a2d">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="icon" href="/assets/logo.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fira+Sans+Condensed:wght@800&amp;family=Fira+Sans:wght@400;600;700&amp;display=swap">
<link rel="stylesheet" href="/v3/style.css?v=${V}">
</head>
<body>
<a class="skip" href="#main">${t("До змісту", "К содержанию")}</a>
<header><div class="wrap">
  <a class="logo" href="${base}"><img src="/assets/logo.svg" width="118" height="48" alt="EVLine"></a>
  <nav id="nav" aria-label="Меню">${links(nav)}</nav>
  <a class="tel" href="tel:+380935251024" aria-label="${t("Подзвонити", "Позвонить")} +38 (093) 525-10-24">${icon("tel")}<span>093 525-10-24</span></a>
  <a class="lng" href="${other}" hreflang="${ru ? "uk" : "ru"}" title="${ru ? "Українська" : "Русский"}">${icon("globe")}<span>${ru ? "Українською" : "Мова"}</span></a>
  <button class="menu" type="button" aria-expanded="false" aria-controls="nav" aria-label="Меню">${icon("menu")}</button>
</div></header>
<main id="main">
${main}
</main>
<footer><div class="wrap foot">
  <div class="me"><b>EVLine</b><p><a href="tel:+380935251024">+38 (093) 525-10-24</a><br>Пн–Пт, 10:00–18:00</p><p><a href="mailto:evlineukraine@gmail.com">evlineukraine@gmail.com</a><br>${t("м. Київ, Оболонська набережна, 1", "г. Киев, Оболонская набережная, 1")}</p></div>
  <div><b>${t("Запчастини", "Запчасти")}</b>${links([[`${base}#avto`, t("Усі марки", "Все марки")], ["/v-nayavnosti/", t("В наявності в Києві", "В наличии в Киеве")], [t("/zapchastyny-pislya-dtp/", "/ru/zapchasti-posle-dtp/"), t("Після ДТП", "После ДТП")], [t("/spivpratsya-sto/", "/ru/sotrudnichestvo-sto/"), "Для СТО"]])}</div>
  <div><b>${t("Умови", "Условия")}</b>${links([[`${base}dostavka/`, "Доставка"], [`${base}oplata/`, t("Оплата і гарантія", "Оплата и гарантия")], [`${base}zakazy/`, t("Фото замовлень", "Фото заказов")], [t("/privacy/", "/ru/privacy/"), t("Конфіденційність", "Конфиденциальность")]])}</div>
  <div><b>${t("Електроніка авто", "Электроника авто")}</b>${links([byd, [t("/lynk-co-09/", "/ru/lynk-co-09/"), t("Мультимедіа Lynk & Co 09", "Мультимедиа Lynk & Co 09")]])}</div>
</div></footer>
<div class="dock" id="dock"><a class="go" href="${withTool ? "#ask" : `${base}#ask`}" id="dock-go">${t("Дізнатися ціну", "Узнать цену")}<i id="dock-n" hidden></i></a><a href="https://t.me/evline_support" target="_blank" rel="noopener noreferrer" aria-label="Telegram"><img src="/assets/icons/telegram.svg" width="26" height="26" alt=""></a><a href="tel:+380935251024" aria-label="${t("Подзвонити", "Позвонить")}">${icon("tel")}</a></div>
${withTool ? `<script type="application/json" id="data">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>` : ""}
<script src="/v3/app.js?v=${V}" defer></script>
</body>
</html>
`;
    const folder = new URL(`..${base}${path}`, import.meta.url);
    mkdirSync(folder, { recursive: true });
    writeFileSync(new URL("index.html", folder), protectEmailLinks(withFooterContacts(withSellerIdentity(html))));
  }

  const tile = (brand, img, cls = "") => {
    const models = MODELS.filter(m => m[1] === brand);
    const first = carUrl(models[0][0]);
    return `<article class="tile ${cls}"><a class="pic" href="${first}" tabindex="-1" aria-hidden="true"><img src="${img}" alt="" loading="lazy"></a><div><h3>${esc(brand)}</h3><p>${links(models.map(m => [carUrl(m[0]), m[2]]))}</p></div></article>`;
  };
  const opt0 = part => (part === "bumper" || part === "glass" ? ' data-opt="0"' : "");
  const guideRow = g => `<button type="button" class="row" data-add="${g[1]}" data-for="${g[0]}"${opt0(g[1])}><span><b>${t(g[3], g[4])}</b>${esc(cars.find(c => c.slug === g[0]).name)}</span><strong>${t("від", "от")} $${g[2]}</strong></button>`;
  const stockCard = p => `<a class="item" href="${p.href}"><img src="${p.img}" alt="" loading="lazy"><span><b>${esc(p.name)}</b>${esc(p.carName)}, <span class="sku">${p.sku}</span></span><strong>${p.price} грн</strong></a>`;
  const brief = [
    [t("Скільки чекати?", "Сколько ждать?"), t("Літаком від 20 днів, морем близько 60.", "Самолётом от 20 дней, морем около 60."), "dostavka/", t("Порівняти доставку", "Сравнить доставку")],
    [t("Як платити?", "Как платить?"), t("На рахунок ФОП за договором. Після оплати сума не змінюється.", "На счёт ФОП по договору. После оплаты сумма не меняется."), "oplata/", t("Умови оплати", "Условия оплаты")],
    [t("А якщо не підійде?", "А если не подойдёт?"), t("Помилилися ми при підборі за VIN: вирішимо за свій рахунок.", "Ошиблись мы при подборе по VIN: решим за свой счёт."), "oplata/#ne-podoshlo", t("Гарантії", "Гарантии")],
  ];

  page("", t("Запчастини для авто з Китаю: ціна за 30 хвилин | EVLine", "Запчасти для авто из Китая: цена за 30 минут | EVLine"),
    t("Запчастини для BYD, Zeekr, Xiaomi та інших авто з Китаю. Ціна з доставкою і розмитненням.", "Запчасти для BYD, Zeekr, Xiaomi и других авто из Китая. Цена с доставкой и растаможкой."),
    `${hero(t("Запчастини для BYD, Zeekr та інших авто з Китаю", "Запчасти для BYD, Zeekr и других авто из Китая"), t("Назвіть машину і деталь. Порахуємо ціну з доставкою в Україну та розмитненням.", "Назовите машину и деталь. Посчитаем цену с доставкой в Украину и растаможкой."))}
<section class="wrap sec" id="avto"><h2>${t("Знайдіть свою машину", "Найдите свою машину")}</h2>
  <div class="tiles">${tile("BYD", seo("byd"), "big")}${tile("Zeekr", seo("zeekr"))}${tile("Xiaomi", seo("xiaomi"))}${tile("AVATR", seo("avatr"))}${tile("Li Auto", seo("li-auto"))}</div>
  <details class="rest" id="rest" open><summary>${t("Інші марки", "Другие марки")}</summary><p class="brands">${links([["Denza", "denza-n7"], ["Lynk & Co", "lynk-co-09"], ["Volkswagen ID", "volkswagen-id-4"], ["Audi Q5 e-tron", "audi-q5-e-tron"], ...BRANDS.map(b => [b[0], slugify(b[0])])].map(([n, s]) => [carUrl(s), n]))}</p></details>
</section>
<section class="band" id="ceny"><div class="wrap sec two">
  <div><h2>${t("Під замовлення з Китаю", "Под заказ из Китая")}</h2><p>${t("Орієнтир уже з доставкою і розмитненням. Натисніть на рядок, щоб порахувати точно.", "Ориентир уже с доставкой и растаможкой. Нажмите на строку, чтобы посчитать точно.")}</p>${GUIDES.map(guideRow).join("")}</div>
  <div><h2>${t("Є в Києві", "Есть в Киеве")}</h2><p>${t("Нові оригінальні деталі. Відправка наступного робочого дня.", "Новые оригинальные детали. Отправка на следующий рабочий день.")}</p>${stockItems.map(stockCard).join("")}</div>
</div></section>
<section class="wrap sec"><div class="brief">${brief.map(([q, a, h, l]) => `<div><h3>${q}</h3><p>${a}</p><a href="${base}${h}">${l}</a></div>`).join("")}</div></section>
<section class="strip"><div>${PHOTOS.slice(0, 6).map(([f, uk, r]) => `<img src="/assets/thumbs/${f}.webp" alt="${esc(t(uk, r))}" loading="lazy">`).join("")}</div>
  <p class="wrap"><b>${t("Перед відправкою з Китаю надсилаємо фото вашої деталі.", "Перед отправкой из Китая присылаем фото вашей детали.")}</b> <a href="${base}zakazy/">${t("Подивитися, що вже привезли", "Посмотреть, что уже привезли")}</a></p></section>`, true);

  for (const c of cars) {
    const own = stockItems.filter(s => s.car === c.slug);
    const guides = GUIDES.filter(g => g[0] === c.slug);
    const siblings = MODELS.filter(m => m[1] === c.brand && m[0] !== c.slug);
    const list = c.parts.length ? c.parts : ["bumper", "headlight", "door", "fender", "suspension", "glass"];
    const shown = !c.shown ? c.name : c.shown.includes(c.brand) || c.brand.includes(",") || c.brand === "GAC Aion" || c.brand === "MG" ? c.shown : `${c.brand} ${c.shown}`;
    page(`avto/${c.slug}/`, t(`Запчастини ${c.name} під замовлення з Китаю | EVLine`, `Запчасти ${c.name} под заказ из Китая | EVLine`),
      t(`Запчастини для ${c.name}: ціна з доставкою і розмитненням.`, `Запчасти для ${c.name}: цена с доставкой и растаможкой.`),
      `${hero(t(`Запчастини ${esc(c.name)}`, `Запчасти ${esc(c.name)}`), t("Машину вже вказали. Оберіть деталь, і порахуємо ціну з доставкою та розмитненням.", "Машину уже указали. Выберите деталь, и посчитаем цену с доставкой и растаможкой."), c)}
<section class="wrap sec two model">
  <div><h2>${c.parts.length ? t("Що запитують для цієї моделі", "Что запрашивают для этой модели") : t("Що можна замовити", "Что можно заказать")}</h2>
    ${own.map(stockCard).join("")}${guides.map(guideRow).join("")}
    ${list.filter(k => !guides.some(g => g[1] === k)).map(k => `<button type="button" class="row" data-add="${k}" data-for="${c.slug}"><span><b>${partName(k)}</b></span><em>${t("Додати в запит", "Добавить в заявку")}</em></button>`).join("")}</div>
  <div>${c.img ? `<figure${c.img.endsWith(".png") ? ' class="cut"' : ""}><img src="${c.img}" alt="${esc(shown)}" loading="lazy"><figcaption>${esc(shown)}</figcaption></figure>` : ""}
    <h2>${t("Навіщо просимо VIN", "Зачем просим VIN")}</h2><p>${t("В однієї моделі бувають різні фари, бампери, датчики й блоки. За VIN бачимо комплектацію саме вашої машини. Без нього теж порахуємо, але орієнтовно.", "У одной модели бывают разные фары, бамперы, датчики и блоки. По VIN видим комплектацию именно вашей машины. Без него тоже посчитаем, но ориентировочно.")}</p>
    ${siblings.length ? `<h3>${t("Інші моделі", "Другие модели")} ${esc(c.brand)}</h3><p class="brands">${links(siblings.map(m => [carUrl(m[0]), m[2]]))}</p>` : ""}</div>
</section>`, true);
  }

  const intro = (h, p) => `<section class="top"><div class="wrap"><h1>${h}</h1><p>${p}</p></div></section>`;
  const cta = `<section class="end"><div class="wrap"><h2>${t("Порахуємо для вашої машини", "Посчитаем для вашей машины")}</h2><a class="go" href="${base}#ask">${t("Дізнатися ціну і строк", "Узнать цену и срок")}</a></div></section>`;

  const steps = [
    ["День 1", t("Підбираємо деталь за VIN або фото.", "Подбираем деталь по VIN или фото.")],
    ["День 2", t("Погоджуємо ціну і строк, оформлюємо договір.", "Согласуем цену и срок, оформляем договор.")],
    [t("Дні 3–4", "Дни 3–4"), t("Викуповуємо, перевіряємо, надсилаємо вам фото.", "Выкупаем, проверяем, присылаем вам фото.")],
    ["Дорога", t("Даємо трек-номер. Митницю беремо на себе.", "Даём трек-номер. Таможню берём на себя.")],
    [t("Видача", "Выдача"), t("Нова пошта по Україні або Київ.", "Новая почта по Украине или Киев.")],
  ];
  page("dostavka/", t("Доставка запчастин з Китаю | EVLine", "Доставка запчастей из Китая | EVLine"), t("Авіа або море: строк і вартість доставки.", "Авиа или море: срок и стоимость доставки."),
    `${intro(t("Літаком швидше, морем дешевше", "Самолётом быстрее, морем дешевле"), t("У ціні «під ключ» доставка вже врахована. Тут видно, який спосіб вигідніший для вашої деталі.", "В цене «под ключ» доставка уже учтена. Здесь видно, какой способ выгоднее для вашей детали."))}
<section class="wrap sec calc" id="calc" data-from="${t("від", "от")}"><label for="kg">${t("Вага деталі з упаковкою", "Вес детали с упаковкой")} <output id="kg-out" for="kg">5 кг</output></label><input type="range" id="kg" min="1" max="100" value="5">
  <div class="race"><div><b>${t("Літак", "Самолёт")}</b><span class="bar" style="--w:34%">${t("від 20 днів", "от 20 дней")}</span><strong id="air">${t("від", "от")} $78</strong></div><div><b>Море</b><span class="bar sea" style="--w:100%">${t("близько 60 днів", "около 60 дней")}</span><strong id="sea">${t("від", "от")} $28</strong></div></div>
  <p class="small">${t("Тариф: літак від $15,5/кг, море від $5,6/кг. Від 30 кг: літак від $11,3/кг, море від $2,5/кг. Для великих деталей важливий і розмір коробки, тому точну суму назвемо в розрахунку.", "Тариф: самолёт от $15,5/кг, море от $5,6/кг. От 30 кг: самолёт от $11,3/кг, море от $2,5/кг. Для крупных деталей важен и размер коробки, поэтому точную сумму назовём в расчёте.")}</p></section>
<section class="band"><div class="wrap sec"><h2>${t("Що відбувається із замовленням", "Что происходит с заказом")}</h2><ol class="steps">${steps.map(([a, b]) => `<li><b>${a}</b>${b}</li>`).join("")}</ol></div></section>${cta}`);

  const faq = [
    ["", t("Як відбувається оплата?", "Как проходит оплата?"), t("На рахунок ФОП, якого можна перевірити у відкритих реєстрах. Ви отримуєте рахунок, договір зі специфікацією та квитанцію. Працюємо з фізичними і юридичними особами.", "На счёт ФОП, которого можно проверить в открытых реестрах. Вы получаете счёт, договор со спецификацией и квитанцию. Работаем с физическими и юридическими лицами.")],
    ["", t("Яка передоплата?", "Какая предоплата?"), t("Розмір передоплати вказуємо в рахунку і договорі до того, як ви щось сплатите.", "Размер предоплаты указываем в счёте и договоре до того, как вы что-то заплатите.")],
    ["ne-podoshlo", t("Що буде, якщо деталь не підійде?", "Что будет, если деталь не подойдёт?"), t("Якщо помилилися ми при підборі за VIN, вирішуємо за свій рахунок. Якщо замовляли без перевірки VIN, допоможемо перепродати деталь або підібрати правильну.", "Если ошиблись мы при подборе по VIN, решаем за свой счёт. Если заказывали без проверки VIN, поможем перепродать деталь или подобрать правильную.")],
    ["", t("Оригінал чи аналог?", "Оригинал или аналог?"), t("Деталі нові. Якщо є вибір, покажемо обидві ціни: оригінал і якісний аналог. Вирішуєте ви.", "Детали новые. Если есть выбор, покажем обе цены: оригинал и качественный аналог. Решаете вы.")],
    ["", t("Чи є гарантія?", "Есть ли гарантия?"), t("Так, на заводський брак. Умови для конкретної деталі менеджер підтверджує до оплати.", "Да, на заводской брак. Условия для конкретной детали менеджер подтверждает до оплаты.")],
    ["", t("Чи можна повернути деталь зі складу в Києві?", "Можно ли вернуть деталь со склада в Киеве?"), t("Протягом 14 днів, якщо її не встановлювали, а упаковка та маркування цілі. Зворотну доставку сплачує покупець. Якщо помилилися ми, повернення за наш рахунок.", "В течение 14 дней, если её не устанавливали, а упаковка и маркировка целы. Обратную доставку оплачивает покупатель. Если ошиблись мы, возврат за наш счёт.")],
  ];
  page("oplata/", t("Оплата і гарантія | EVLine", "Оплата и гарантия | EVLine"), t("Договір, рахунок ФОП, гарантія та повернення.", "Договор, счёт ФОП, гарантия и возврат."),
    `${intro(t("Спочатку договір, потім оплата", "Сначала договор, потом оплата"), t("У договорі вказані деталь, повна сума і строк. Після оплати сума не змінюється.", "В договоре указаны деталь, полная сумма и срок. После оплаты сумма не меняется."))}
<section class="wrap sec faq">${faq.map(([id, q, a]) => `<div${id ? ` id="${id}"` : ""}><h2>${q}</h2><p>${a}</p></div>`).join("")}</section>${cta}`);

  page("zakazy/", t("Фото замовлень | EVLine", "Фото заказов | EVLine"), t("Реальні фото деталей, які ми привезли.", "Реальные фото деталей, которые мы привезли."),
    `${intro(t("Що ми вже привезли", "Что мы уже привезли"), t("Фото вашої деталі, маркування та упаковки надішлемо до того, як вона виїде з Китаю.", "Фото вашей детали, маркировки и упаковки пришлём до того, как она выедет из Китая."))}
<section class="wrap sec"><div class="photos">${PHOTOS.map(([f, uk, r]) => `<figure><img src="/assets/thumbs/${f}.webp" alt="" loading="lazy"><figcaption>${esc(t(uk, r))}</figcaption></figure>`).join("")}</div></section>${cta}`);
}
