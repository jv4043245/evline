import { mkdir, writeFile } from "node:fs/promises";
import { copy } from "./lib/lynk-09-copy.mjs";
import { withSellerIdentity } from "./lib/seller-identity.mjs";
import { leadTrackingVersion } from "./lib/footer-contacts.mjs";

const root = new URL("../", import.meta.url);
const site = "https://evline.com.ua";
const hero = "/assets/images/lynk-09/cockpit-left-hand-drive.jpg";
const packagePrice = 19000;
const paths = {
  uk: ["/lynk-co-09/", "/", "/byd", "/zapchastyny-lynk-co/", "/privacy/"],
  ru: ["/ru/lynk-co-09/", "/ru/", "/ru/byd", "/ru/zapchasti-lynk-co/", "/ru/privacy/"],
  en: ["/en/lynk-co-09/", "/en/", "/en/byd/", "/en/parts/lynk-co/", "/en/privacy/"],
};
const langs = { uk: "uk-UA", ru: "ru-UA", en: "en" };
const langNames = { uk: "Українська", ru: "Русский", en: "English" };
const social = { uk: "uk_UA", ru: "ru_UA", en: "en_US" };
const escape = value => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const apps = ["Waze · Google Maps", "Telegram · Viber", "YouTube", "ChatGPT · Claude"];
const icon = (paths, cls = "") => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const globe = icon('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c4.8 5 4.8 13 0 18-4.8-5-4.8-13 0-18z"/>', "globe");
const arrow = icon('<path d="M4 12h15m-6-6 6 6-6 6"/>', "arrow");
const flowIcons = [
  icon('<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>'),
  icon('<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/>'),
  icon('<path d="M3 16v-3a9 9 0 1 1 18 0v3H3Zm9-3 4-4"/>'),
  icon('<path d="M5 20 7 4h10l2 16H5Zm4-8h7m-3-3 3 3-3 3"/>'),
];
const diagrams = [
  '<div class="mock-language"><span>UA</span><span>RU</span></div><div class="mock-weather">14:26 <span>／</span> 18 °C</div>',
  '<div class="mock-apps"><span>Waze</span><span>Telegram</span><span>YouTube</span><span>ChatGPT</span></div>',
  '<svg class="mock-map" viewBox="0 0 300 108" fill="none"><path d="M0 35h300M0 77h300M40 0v108M98 0v108M185 0v108M243 0v108" stroke="#34514b" stroke-width="2"/><path d="M40 91V76h56V35h89V16" stroke="#84e5b0" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="40" cy="91" r="6" fill="#8ce9b2"/><path d="m179 23 6-8 6 8" stroke="#84e5b0" stroke-width="3" stroke-linecap="round"/></svg>',
];

function render(language) {
  const t = copy[language];
  const [route, home, byd, parts, privacy] = paths[language];
  const url = site + route;
  const amount = new Intl.NumberFormat(langs[language]).format(packagePrice);
  const priceLabel = language === "en" ? `UAH ${amount}` : `${amount} грн`;
  const description = t.description.replace("{price}", priceLabel);
  const faq = t.faq.map(([q, a]) => [q, a.replace("{price}", priceLabel)]);
  const alt = Object.entries(paths).map(([key, target]) => `  <link rel="alternate" hreflang="${langs[key]}" href="${site + target[0]}">`).join("\n");
  const telegram = `https://t.me/evline_tech?text=${encodeURIComponent(t.tgText)}`;
  const anchor = (href, label) => `<a href="${href}">${escape(label)}</a>`;
  const call = `<a href="tel:+380630630304" data-contact-intent="byd" aria-label="${t.call}: +38 (063) 063-03-04">+38 (063) 063-03-04</a>`;
  const nav = t.nav.map((label, i) => anchor(["#package", "#faq", "#contact"][i], label)).join("");
  const langsMenu = Object.keys(paths).map(key => `<a href="${paths[key][0]}" lang="${key}" hreflang="${key}"${key === language ? ' aria-current="page"' : ""}>${langNames[key]}</a>`).join("");
  const schema = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Service", "@id": url + "#service", name: t.title.split(" | ")[0], description, url, image: site + hero,
        serviceType: t.cards.map(([name]) => name), areaServed: { "@type": "Country", name: "Ukraine" },
        provider: { "@type": "Organization", name: "EVLine", url: site, telephone: "+380630630304" },
        offers: { "@type": "Offer", name: t.package, price: packagePrice, priceCurrency: "UAH", url },
      },
      { "@type": "WebPage", "@id": url, url, name: t.title, description, inLanguage: langs[language],
        mainEntity: { "@id": url + "#service" }, breadcrumb: { "@id": url + "#breadcrumbs" },
        about: { "@type": "Car", name: "Lynk & Co 09", alternateName: ["Lynk&Co 09", "Linkenco 09"] } },
      { "@type": "BreadcrumbList", "@id": url + "#breadcrumbs", itemListElement: [
        { "@type": "ListItem", position: 1, name: "EVLine", item: site + home },
        { "@type": "ListItem", position: 2, name: "Lynk & Co 09", item: url },
      ] },
      { "@type": "FAQPage", "@id": url + "#faq", isPartOf: { "@id": url }, inLanguage: langs[language], mainEntity: faq.map(([name, text]) => ({
        "@type": "Question", name, acceptedAnswer: { "@type": "Answer", text },
      })) },
    ],
  };
  return withSellerIdentity(`<!doctype html>
<html lang="${language}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#10211e">
  <meta name="robots" content="index,follow,max-image-preview:large">
  <title>${escape(t.title)}</title>
  <meta name="description" content="${escape(description)}">
  <link rel="canonical" href="${url}">
${alt}
  <link rel="alternate" hreflang="x-default" href="${site + paths.uk[0]}">
  <meta property="og:type" content="website">
  <meta property="og:locale" content="${social[language]}">
  <meta property="og:url" content="${url}">
  <meta property="og:title" content="${escape(t.title)}">
  <meta property="og:description" content="${escape(description)}">
  <meta property="og:image" content="${site + hero}">
  <meta property="og:image:alt" content="${escape(t.visual)}">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="/assets/logo.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/assets/css/lynk-09.css?v=3">
  <script type="application/ld+json">${JSON.stringify(schema).replaceAll("<", "\\u003c")}</script>
  <script defer src="/assets/js/main.js?v=${leadTrackingVersion}"></script>
</head>
<body>
  <header class="lynk-header">
    <div class="wrap header-row">
      <a href="${home}" aria-label="EVLine · ${t.home}"><img class="brand" src="/assets/logo.svg" alt="EVLine" width="144" height="46"></a>
      <nav>${nav}</nav>
      <div class="header-actions">
        ${call}
        <details class="language-switch"><summary aria-label="${t.language}">${globe}</summary><div class="language-switch__menu">${langsMenu}</div></details>
      </div>
    </div>
  </header>
  <main>
    <section class="lynk-hero">
      <picture><img src="${hero}" width="1440" height="960" alt="" fetchpriority="high" decoding="async"></picture>
      <div class="wrap hero-inner">
        <div class="hero-copy">
          <h1>Lynk &amp; Co 09 <span>${t.hero}</span></h1>
          <p>${t.lead}</p>
          <div class="hero-price"><strong>${priceLabel}</strong><span>${t.package}</span></div>
          <div class="hero-actions">
            <a class="lynk-btn" href="#contact">${t.cta}${arrow}</a>
            <a href="${telegram}" data-contact-intent="byd" target="_blank" rel="noopener noreferrer">Telegram</a>
          </div>
        </div>
        <span class="visual-note">${t.visual}</span>
      </div>
    </section>
    <section class="wrap feature-section" id="package">
      <h2>${escape(t.intro)}</h2>
      <div class="feature-grid">
        ${t.cards.map(([title, detail], i) => `<article class="feature">
          <div class="mock" aria-hidden="true">${diagrams[i]}</div>
          <div class="feature-copy"><h3>${title}</h3><p>${detail}</p></div>
        </article>`).join("\n        ")}
      </div>
      <dl class="apps">${t.appGroups.map((group, i) => `<div><dt>${group}</dt><dd>${apps[i]}${i === 3 ? " · " + ({ uk: "Браузер", ru: "Браузер", en: "Browser" })[language] : ""}</dd></div>`).join("")}</dl>
    </section>
    <section class="journey">
      <div class="wrap">
        <h2>${t.journey}</h2>
        <p>${t.journeyText}</p>
        <ol class="flow">${t.devices.map(([device, action], i) => `<li><strong>${flowIcons[i]}${escape(device)}</strong>${escape(action)}</li>`).join("")}</ol>
      </div>
    </section>
    <section class="wrap faq" id="faq">
      <h2>${escape(t.faqTitle)}</h2>
      ${faq.map(([q, a]) => `<details><summary>${escape(q)}</summary><p>${escape(a)}</p></details>`).join("\n      ")}
    </section>
    <section class="lead-band" id="contact">
      <div class="wrap lead-grid">
        <div><h2>${escape(t.formTitle)}</h2><p>${t.formCopy}</p>
          <div class="lead-links"><a href="${telegram}" data-contact-intent="byd" target="_blank" rel="noopener noreferrer">${t.telegram}</a>${call}</div>
        </div>
        <form data-lead-form data-form-name="Lynk &amp; Co 09 multimedia" data-lang="${language}">
          <input type="hidden" name="type" value="byd">
          <input type="hidden" name="topic" value="programming-lynk-co-09">
          <input type="hidden" name="car" value="Lynk &amp; Co 09">
          <label for="lynk-phone">${t.phone}</label><input id="lynk-phone" name="phone" type="tel" autocomplete="tel" placeholder="+380…" required maxlength="35">
          <label for="lynk-message">${t.year}. ${t.message}</label><textarea id="lynk-message" name="message" rows="3" placeholder="${escape(t.example + "\n" + t.hint)}" maxlength="700"></textarea>
          <button class="lynk-btn" type="submit">${t.send}${arrow}</button>
          ${anchor(privacy, t.privacy)}
        </form>
      </div>
    </section>
  </main>
  <footer data-footer-contact-intent="byd">
    <div class="wrap footer-row">${anchor(home, t.home)}${anchor(byd, t.byd)}${anchor(parts, t.parts)}${call}
      <a href="https://t.me/evline_tech" data-contact-intent="byd" target="_blank" rel="noopener noreferrer">Telegram</a>
      <button type="button" data-evline-consent-settings>${t.cookies}</button>
    </div>
  </footer>
</body>
</html>
`);
}

for (const [language, [route]] of Object.entries(paths)) {
  const dir = new URL(route.slice(1), root);
  await mkdir(dir, { recursive: true });
  await writeFile(new URL("index.html", dir), render(language));
}
