// Rebuild the common layout using each page's own localized copy, FAQs and links.
// Keep the original head (including structured data), contact section and footer.
import { readFile, writeFile } from "node:fs/promises";
import { parse } from "node-html-parser";

import { quoteScriptVersion } from "./lib/footer-contacts.mjs";
const root = new URL("../", import.meta.url);
const read = file => readFile(new URL(file, root), "utf8");
const photos = JSON.parse(await read("assets/images/models/credits.json"));
const escape = text => text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
const languages = ["uk", "ru", "en"];
const menus = [
  ["Модель", "VIN, якщо є", "Яка деталь потрібна?", "Телефон", "Отримати ціну та строк", "Надіслати фото в Telegram", "Виберіть модель або впишіть свою", "Фото автомобілів"],
  ["Модель", "VIN, если есть", "Какая деталь нужна?", "Телефон", "Получить цену и срок", "Отправить фото в Telegram", "Выберите модель или впишите свою", "Фотографии автомобилей"],
  ["Model", "VIN (optional)", "Which part do you need?", "Phone", "Get a price and delivery estimate", "Send a photo on Telegram", "Select a model or enter your own", "Vehicle photos"],
];

function render(html, home, slug, language) {
  const doc = parse(html,{comment:true});
  const get = selector => doc.querySelector(selector);
  const all = selector => doc.querySelectorAll(selector);
  const t = (...items) => items[language];
  const [car,vin,part,phone,cta,send,choose,credits] = menus[language];
  const brand = get(".brand-seo-breadcrumb strong").textContent.trim();
  const customLinks = all(".brand-seo-hero p a, .quote-related a").map(a=>a.outerHTML);
  const models = all(".brand-seo-tags span, .model-more button").map(el => el.textContent.trim());
  const menu = new Map(photos[slug].map(pic => [pic.label, pic]));
  const extra = models.filter(model => !menu.has(model));
  const fullName = label => {
    if (/^(MG[45]|Deepal |Omoda |Jaecoo |Tank |Wey |Ora |Haval |Hyper )/.test(label)) return label;
    if (label.startsWith("Tiggo")) return "Chery " + label;
    return ({"audi-q5-etron":"Audi","volkswagen-id":"Volkswagen","volvo-ex30":"Volvo","gac-aion":"GAC"}[slug] || brand) + " " + label;
  };
  const row = [...menu].map(([label,pic]) => {
    const name = escape(fullName(label));
    return `<button type="button" data-model="${name}" aria-pressed="false" aria-label="${name}"><img width="${pic.width}" height="${pic.height}" src="/assets/images/models/${pic.file}" alt="${name}"><span>${escape(label)}</span></button>`;
  }).join("\n          ");
  const others = extra.map(label => `<button type="button" data-model="${escape(fullName(label))}" aria-pressed="false">${escape(label)}</button>`).join("");
  const attribution = [...menu.values()].map(pic => `<li><a href="${escape(pic.source)}" target="_blank" rel="noopener">${escape(pic.title)}</a> · ${escape(pic.author)} · <a href="${escape(pic.url)}" target="_blank" rel="noopener">${escape(pic.license)}</a></li>`).join("\n");
  const prices = home.querySelectorAll(".price-table tr").map(tr=>tr.querySelectorAll("td").map(td=>td.innerHTML))
    .filter(([,model]) => model?.toLowerCase().startsWith(brand.toLowerCase()+" "));
  const price = prices.length ? `<div class="quote-price">
        ${prices.map(([noun,model,cost])=>`<p>${noun} ${model} <b>${cost}</b></p>`).join("")}
        <small>${t("Орієнтовно з доставкою та розмитненням. Точну ціну підтвердимо за VIN.","Ориентир с доставкой и растаможкой. Точную цену подтвердим по VIN.","Estimate including shipping and customs clearance. We’ll confirm the price using your VIN.")}</small>
      </div>` : "";
  const review = slug === "zeekr" ? home.querySelectorAll(".rev").find(el => el.textContent.includes("Zeekr 001")) : null;
  const proof = review ? `<blockquote>${review.querySelector("p").innerHTML}<cite>${review.querySelector(".who").innerHTML}</cite></blockquote>` : "";
  const intro = slug === "avatr" ? get(".brand-seo-lead").innerHTML : t("Оригінал або OEM від наших постачальників. Перевіримо деталь і доставимо в Україну.",
    "Оригинал или OEM от наших поставщиков. Проверим деталь и доставим в Украину.",
    "We source original and OEM parts from our suppliers in China, check them and arrange delivery to Ukraine.");
  const hero = `<section class="quote-hero" id="quote">
    <div class="container quote-layout">
      <div class="quote-vehicle">
        ${get(".brand-seo-breadcrumb").outerHTML}
        ${get("h1").outerHTML}
        <p class="brand-seo-lead">${intro}</p>
        <p class="quote-pick" id="choose-model">${choose}</p>
        <div class="brand-seo-tags" role="group" aria-labelledby="choose-model">
          ${row}
        </div>
        ${others ? `<div class="model-more">${others}</div>` : ""}
      </div>
      <form class="brand-seo-form quote-form" data-telegram-parts-form data-quote method="post" action="/api/leads">
        <label>${car}<input name="car" required></label>
        <label>${vin}<input name="vin" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>
        <label class="wide">${part}<input name="part" required></label>
        <label class="wide">${phone}<input name="phone" type="tel" inputmode="tel" autocomplete="tel" required></label>
        <button type="submit" class="wide" name="type" value="parts">${cta}</button>
        <div class="wide quote-contact"><a href="tel:+380935251024">+38 (093) 525-10-24</a><a href="https://t.me/evline_support" target="_blank" rel="noopener" data-contact-intent="parts" data-contact-id="brand-photo">${send}</a></div>
        <p class="wide" data-payment-note>${t("Оплата на рахунок ФОП. Ціну фіксуємо в рахунку та договорі.","Оплата на счёт ФОП. Цену фиксируем в счёте и договоре.","Pay to the business account. We confirm the price in the invoice and agreement.")}</p>
      </form>
    </div>
  </section>`;
  const steps = [
    [16, t("Підбір за VIN","Подбор по VIN","Fitment check"), t("Немає VIN? Почнемо з фото або назви. Якщо ми помилилися з підбором, вирішимо це власним коштом.","Нет VIN? Начнём с фото или названия. Если ошибёмся с подбором, решим вопрос за свой счёт.","No VIN yet? Start with a photo or part name. If we select the wrong part, we’ll cover the cost of correcting our mistake.")],
    [11, t("Перевірка в Китаї","Проверка в Китае","Inspection in China"),t("Звіримо маркування, кріплення й комплектність. Перед відправленням покажемо фото.","Сверим маркировку, крепления и комплектность. Перед отправкой покажем фото.","We check the label, mounts and included components, then share photos before dispatch.")],
    [15, t("Доставка в Україну","Доставка в Украину","Delivery to Ukraine"),t("Авіа від 20 днів, морем від 60. Маршрут і повну вартість узгодимо до оплати.","Авиа от 20 дней, морем от 60. Маршрут и полную стоимость согласуем до оплаты.","Air from 20 days, sea from 60. We agree on the route and total cost before you pay.")],
  ];
  const front = get(".front-link");
  if (front) front.querySelector("img").setAttribute("alt", escape(front.textContent.trim().replace(" →","")));
  const process = `<section class="container quote-block">
    <h2 class="quote-steps-title">${get(".quote-steps-title, .brand-seo-process h2").innerHTML}</h2>
    <div class="quote-steps">${steps.map(([num,title,copy])=>`<article>
      <a href="/assets/gallery-${num}.jpg" target="_blank" rel="noopener"><img src="/assets/thumbs/gallery-${num}.webp" alt="EVLine · ${title}" width="100" height="100" loading="lazy"></a>
      <div><h3>${title}</h3><p>${copy}</p></div>
    </article>`).join("\n")}</div>
    <a class="quote-gallery" href="${t("/","/ru/","/en/")}#real-orders-gallery">${t("Фото замовлень EVLine","Фото заказов EVLine","See EVLine order photos")} →</a>
    ${price || proof || front ? `<div class="quote-evidence">${price}${proof}${front?.outerHTML || ""}</div>` : ""}
  </section>`;
  const faq = all(".brand-seo-faq article, .quote-faq details").map(item =>
    `<details><summary>${item.querySelector("h3,summary").innerHTML}</summary>${item.querySelector("p").outerHTML}</details>`);
  const cards = all(".brand-seo-cards article, .quote-parts > ul > li");
  const unique = new Set(cards.map(c=>c.querySelector("p")?.textContent)).size > 1;
  const categories = cards.map(c => {
    const name = c.querySelector("h3,summary,span:last-child").innerHTML;
    return unique ? `<li><details><summary>${name}</summary>${c.querySelector("p").outerHTML}</details></li>` : `<li><span>${name}</span></li>`;
  }).join("\n");
  const guide = get("[data-parts-selection]");
  const guideBlock = guide ? `<details class="quote-guide">
      <summary>${t("Що перевіримо на вашій моделі","Что проверим на вашей модели","What we check for your model")}</summary>
      ${guide.outerHTML}
    </details>` : "";
  const links = all(".brand-seo-links, .quote-links").map((block,index,blocks) => {
    const title = index === 0 && blocks.length > 1
      ? t(`Запчастини за моделями ${escape(brand)}`,`Запчасти по моделям ${escape(brand)}`,`${escape(brand)} parts by model`)
      : block.querySelector("h2").innerHTML;
    const list = block.querySelectorAll("a").map(a=>a.outerHTML).join("\n");
    return `<section class="quote-links"><h2>${title}</h2><div>${list}</div></section>`;
  });
  const vinText = get(".brand-seo-proof__text p, .quote-vin p").innerHTML;
  const htmlMain = `${hero}
  ${process}
  ${get(".glass-case") ? `<div class="container">${get(".glass-case").outerHTML}</div>` : ""}
  <div class="container quote-info">
    <section class="quote-parts">
      <h2>${get(".brand-seo-section h2, .quote-parts h2").innerHTML}</h2>
      ${get(".brand-seo-section .parts-section-head p, .quote-intro").outerHTML.replace("<p>",'<p class="quote-intro">')}
      <ul class="${unique ? "specific" : "catalogue"}">${categories}</ul>
      ${guideBlock}
      <details class="quote-vin">
        <summary>${get(".brand-seo-proof__text h2, .quote-vin summary").innerHTML}</summary>
        <p>${vinText.charAt(0).toUpperCase()+vinText.slice(1)}</p>
        ${get(".brand-seo-proof__text ul, .quote-vin ul").outerHTML}
        ${get(".brand-seo-proof__media img, .quote-vin img").outerHTML}
      </details>
    </section>
    <section class="quote-faq">
      <h2>${get(".brand-seo-faq h2, .quote-faq h2").innerHTML}</h2>
      ${faq.join("\n      ")}
    </section>
  </div>
  <div class="container quote-directory">
    ${customLinks.length ? `<div class="quote-related">${customLinks.join(" ")}</div>` : ""}
    ${links.slice(0,-1).join("\n    ")}
    <a class="quote-return" href="#quote">${cta} ↑</a>
    ${links.at(-1)}
    <details class="quote-credits"><summary>${credits}</summary><p>Wikimedia Commons · ${t("Зменшено та збережено у WebP","Уменьшено и сохранено в WebP","Resized and converted to WebP")}</p><ul>${attribution}</ul></details>
  </div>
  `;
  const first = get(".brand-seo-hero, .quote-hero");
  if (!first || !models.length || !faq.length || !cards.length || !links.length) throw Error(slug);
  const start = html.indexOf('<section class="'+first.getAttribute("class")+'"');
  const end = html.indexOf('<section class="origin-contact"');
  if (start < 0 || end < start) throw Error(slug);
  const style = '<link rel="stylesheet" href="/assets/css/brand-quote.css?v=1">';
  return (html.slice(0,start) + htmlMain.replace(/^[ \t]+$/gm,"") + html.slice(end))
    .replace(/assets\/js\/main\.js\?v=[^"]+/, `assets/js/main.js?v=${quoteScriptVersion}`)
    .replace(/<body class="parts-page brand-seo-page">/, '<body class="parts-page brand-seo-page quote-page">')
    .replace("</head>", html.includes(style) ? "</head>" : style+"\n  </head>");
}

const changes = [];
for (const [i, lang] of languages.entries()) {
  const home = parse(await read(i === 0 ? "index.html" : lang+"/index.html"));
  for (const slug of Object.keys(photos)) {
    const path = ["zapchastyny-", "ru/zapchasti-", "en/parts/"][i] + slug + "/index.html";
    const html = await read(path);
    const updated = render(html, home, slug, i);
    if (html !== updated) changes.push([path, updated]);
  }
}
if (process.argv.includes("--check")) {
  if (changes.length) throw Error("Rebuild brand pages: " + changes.map(([path]) => path).join(", "));
} else {
  for (const [path, html] of changes) await writeFile(new URL(path,root),html);
}
console.log("Changed brand pages:", changes.length);
