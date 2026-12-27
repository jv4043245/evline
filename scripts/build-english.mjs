import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "node-html-parser";
import { parse as parseJs } from "acorn";
import { leadTrackingVersion as revision, withFooterContacts } from "./lib/footer-contacts.mjs";
import { withSellerIdentity } from "./lib/seller-identity.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const origin = "https://evline.com.ua";
const collect = process.argv.includes("--collect");
const cyrillic = /\p{Script=Cyrillic}/u;
const strings = new Set();
const missing = new Set();
const dictionary = collect ? {} : {
  ...JSON.parse(await read("scripts/english-copy.json")),
  ...JSON.parse(await read("scripts/english-copy-reviewed.json")),
};
const required = new Map();
const sitemap = await read("sitemap.xml");
const records = [...sitemap.matchAll(/<url>[\s\S]*?<\/url>/g)].map(([block]) => ({
  block, route: new URL(block.match(/<loc>([^<]+)<\/loc>/)[1]).pathname,
}));
const byRoute = new Map(records.map(record => [record.route, record]));

function read(file) { return readFile(path.join(root, file), "utf8"); }
async function write(file, contents) {
  const target = path.join(root, file);
  if (await read(file).catch(error => { if (error.code !== "ENOENT") throw error; }) === contents) return;
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, contents);
}
function fileFor(route) {
  return route.endsWith("/") ? route.slice(1) + "index.html" : route.slice(1) + ".html";
}
const escapeText = value => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const escapeAttr = value => escapeText(value).replaceAll('"', "&quot;");
const serviceSlugs = {
  "adas-byd-kamery-datchyky": "adas-cameras-and-sensors", "akumulyator-12v-byd": "12v-battery",
  "blok-byd-ne-vidpovidaye": "unresponsive-control-module", "bms-byd-batareya": "battery-management",
  "byd-ne-zaryadzhayetsya": "charging-problems", "byd-vtrachaye-zapas-hodu": "range-loss",
  "byd-yide-ryvkamy": "jerky-driving", "carplay-android-auto-byd": "carplay-android-auto",
  "diagnostyka-byd": "diagnostics", "kalibruvannya-byd": "calibration",
  "klimat-byd-ne-pratsyuye": "climate-control", "multymedia-byd": "infotainment",
  "onovlennya-byd": "software-updates", "pomylky-elektroniky-byd": "electrical-faults",
  "problemy-byd-atto-3": "atto-3", "problemy-byd-dolphin": "dolphin",
  "problemy-byd-song-plus": "song-plus", "ukrainizatsiya-byd": "ukrainian-language",
};
const specialSlugs = {
  "/": "/en/", "/byd": "/en/byd/", "/privacy/": "/en/privacy/",
  "/spivpratsya-sto/": "/en/workshops/", "/zapchastyny-kytajskyh-avto/": "/en/parts/",
  "/zapchastyny-pislya-dtp/": "/en/parts/collision-repair/", "/v-nayavnosti/umovy/": "/en/in-stock/terms/",
  "/zeekr-9x-8x/": "/en/zeekr-9x-8x/",
  "/lynk-co-09/": "/en/lynk-co-09/",
};
function englishRoute(uk) {
  if (specialSlugs[uk]) return specialSlugs[uk];
  if (uk.startsWith("/v-nayavnosti/")) return uk.replace("/v-nayavnosti/", "/en/in-stock/");
  if (uk.startsWith("/zapchastyny-")) {
    return uk.replace("/zapchastyny-", "/en/parts/")
      .replace("/fary-sklo/", "/lights-and-glass/")
      .replace("/kuzovni-detali/", "/body-parts/")
      .replace("/pidviska-kermove/", "/suspension-and-steering/");
  }
  const slug = serviceSlugs[uk.split("/")[1]];
  if (slug) return `/en/byd/${slug}/`;
  throw new Error(`No English route for ${uk}`);
}
function group(uk, ru, ro, indexable) { return { uk, ru, ro, en: englishRoute(uk), indexable }; }
const groups = records.filter(({ route }) => !/^\/(ru|ro|en)\//.test(route)).map(({ route, block }) =>
  group(route, block.match(/hreflang="ru-UA" href="https:\/\/evline\.com\.ua([^"]+)"/)?.[1], null, true));
groups.push(group("/privacy/", "/ru/privacy/"), group("/zeekr-9x-8x/", "/ru/zeekr-9x-8x/", "/ro/zeekr-9x-8x/"));
const routeMap = new Map(groups.flatMap(entry => [entry.uk, entry.ru, entry.ro, entry.en].filter(Boolean).map(route => [route, entry])));
const englishFallback = new Map([
  ["/zeekr", "/en/zeekr-9x-8x/"],
  ["/%D0%B7%D0%B0%D0%BF%D1%87%D0%B0%D1%81%D1%82%D0%B8%D0%BD%D0%B8-%D0%B7-%D0%BA%D0%B8%D1%82%D0%B0%D1%8E/", "/en/"],
]);
const urlAttributes = ["href", "src", "action", "poster", "data-src", "data-img", "data-image", "data-link"];
const copyAttributes = ["alt", "title", "aria-label", "placeholder", "data-caption", "data-lead-success", "data-title", "data-error", "data-topic"];

function localize(value) {
  if (!cyrillic.test(value)) return value;
  const text = value.trim();
  strings.add(text);
  if (!required.has(text)) required.set(text, currentRoute);
  if (collect) return value;
  if (!Object.hasOwn(dictionary, text)) {
    missing.add(text);
    return value;
  }
  return value.replace(text, () => dictionary[text]);
}

function localUrl(value, source, translateRoute = true) {
  if (!value || /^(?:#|\?|data:|blob:|mailto:|tel:|viber:|javascript:)/i.test(value)) return value;
  const url = new URL(value, origin + source);
  if (url.origin !== origin) return value;
  const pathname = url.pathname.replace(/\/index\.html$/, "/").replace(/\.html$/, "");
  const entry = routeMap.get(pathname) || routeMap.get(pathname + "/");
  const result = (translateRoute ? entry?.en || englishFallback.get(pathname) : null) || url.pathname;
  return (/^https?:\/\//.test(value) ? origin : "") + result + url.search + url.hash;
}

function localizedJson(value, source) {
  if (typeof value === "string") {
    if (/^https?:\/\//.test(value)) return localUrl(value, source);
    if (value === "uk-UA" || value === "uk") return "en";
    return localize(value);
  }
  if (Array.isArray(value)) return value.map(item => localizedJson(item, source));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, value]) => [key, localizedJson(value, source)]));
  return value;
}

function inlineScript(source, route) {
  const tree = parseJs(source, { ecmaVersion: "latest", sourceType: "module" });
  const edits = [];
  function scan(node) {
    if (!node || typeof node !== "object") return;
    if (node.type === "Literal" && typeof node.value === "string" && cyrillic.test(node.value)) {
      edits.push([node.start, node.end, JSON.stringify(localize(node.value)).replace(/<\//g, "<\\/")]);
    } else if (node.type === "TemplateElement" && node.value.cooked && cyrillic.test(node.value.cooked)) {
      const text = localize(node.value.cooked).replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${");
      edits.push([node.start, node.end, text]);
    } else if (node.type === "Literal" && typeof node.value === "string" && /^\/(?:zap|ru\/|privacy\/|spiv|byd)/.test(node.value)) {
      const next = localUrl(node.value, route);
      if (next !== node.value) edits.push([node.start, node.end, JSON.stringify(next)]);
    }
    for (const [key, child] of Object.entries(node)) {
      if (key === "arguments" && node.type === "NewExpression" && node.callee.name === "Option") {
        child.slice(0, 1).forEach(scan);
      } else if (Array.isArray(child)) child.forEach(scan);
      else if (child?.type) scan(child);
    }
  }
  scan(tree);
  for (const [start, end, text] of edits.sort((a, b) => b[0] - a[0])) source = source.slice(0, start) + text + source.slice(end);
  return source;
}

function translateDocument(html, entry) {
  const document = parse(html, { comment: true });
  document.querySelectorAll('link[hreflang]').forEach(node => node.remove());
  const locale = document.querySelector("html");
  locale.setAttribute("lang", "en");
  for (const node of document.querySelectorAll("*")) {
    if (node.closest(".language-switch")) continue;
    if (node.tagName === "OPTION" && !node.hasAttribute("value") && cyrillic.test(node.text)) {
      node.setAttribute("value", escapeAttr(node.text.trim()));
    }
    for (const key of copyAttributes) if (node.hasAttribute(key)) node.setAttribute(key, escapeAttr(localize(node.getAttribute(key))));
    if (node.hasAttribute("data-lang")) node.setAttribute("data-lang", "en");
    for (const key of urlAttributes) if (node.hasAttribute(key)) node.setAttribute(key, escapeAttr(localUrl(node.getAttribute(key), entry.uk)));
    if (node.hasAttribute("srcset") && !node.getAttribute("srcset").includes("data:")) {
      const alternatives = node.getAttribute("srcset").split(",").map(item =>
        item.trim().replace(/^\S+/, url => localUrl(url, entry.uk, false)));
      node.setAttribute("srcset", escapeAttr(alternatives.join(", ")));
    }
    if (node.tagName === "META" && node.hasAttribute("content")) {
      const key = node.getAttribute("property") || node.getAttribute("name") || "";
      const value = node.getAttribute("content");
      if (key === "og:locale") node.setAttribute("content", "en_US");
      else if (["description", "og:title", "og:description", "twitter:title", "twitter:description"].includes(key)) node.setAttribute("content", escapeAttr(localize(value)));
      else if (key === "og:url" || key === "twitter:url") node.setAttribute("content", origin + entry.en);
    }
    if (node.tagName === "SCRIPT" && !node.hasAttribute("src")) {
      const type = node.getAttribute("type");
      if (type === "application/ld+json") {
        node.set_content(JSON.stringify(localizedJson(JSON.parse(node.innerHTML), entry.uk)).replace(/</g, "\\u003c"));
      } else if (!type || type === "module" || type === "text/javascript") {
        node.set_content(inlineScript(node.innerHTML, entry.uk));
      }
      continue;
    }
    if (node.tagName === "STYLE") {
      node.set_content(node.innerHTML.replace(/url\((['"]?)([^)'"]+)\1\)/g, (full, quote, value) => `url(${quote}${localUrl(value, entry.uk, false)}${quote})`));
      continue;
    }
    for (const child of node.childNodes) if (child.nodeType === 3 && cyrillic.test(child.text)) child.rawText = escapeText(localize(child.text));
  }
  for (const card of document.querySelectorAll(".stock-card[data-search]")) {
    const title = card.querySelector("h3")?.text.trim();
    if (title) card.setAttribute("data-search", escapeAttr(`${card.getAttribute("data-search")} ${title}`));
  }
  document.querySelector('link[rel="canonical"]').setAttribute("href", origin + entry.en);
  let translated = withFooterContacts(withSellerIdentity(document.toString()));
  translated = translated.replace(/(\/assets\/js\/(?:main|meta-tracking|contact-tracking|lead-next-steps|stock-card|zeekr-9x-8x)\.js)(?:\?[^"']*)?(?=["'])/g, `$1?v=${revision}`);
  return translated.replace(/[ \t]+$/gm, "");
}

const labels = { uk: "Українська", ru: "Русский", ro: "Română", en: "English" };
const switchLabels = { uk: "Змінити мову", ru: "Выбрать язык", ro: "Schimbă limba", en: "Choose language" };
const globe = '<svg class="language-switch__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c4.8 5 4.8 13 0 18-4.8-5-4.8-13 0-18z"/></svg>';
function navigation(html, entry, language) {
  const active = html.match(/<details class="language-switch"[^>]*>[\s\S]*?<\/details>/);
  const managed = active?.[0].includes("data-english-language");
  const links = ["uk", "ru", "ro", "en"].filter(key => entry[key]).map(key =>
    `<a href="${entry[key]}" lang="${key}" hreflang="${key}"${key === language ? ' aria-current="page"' : ""}>${labels[key]}</a>`).join("");
  // Keep the original switch and label on existing pages; append only the English link.
  if (active && !managed && language !== "en") {
    if (active[0].includes('lang="en"')) return html;
    return html.replace(active[0], active[0].replace(/<\/div>(\s*)<\/details>$/, `<a href="${entry.en}" lang="en" hreflang="en">English</a></div>$1</details>`));
  }
  const widget = `<details class="language-switch"${active && !managed ? "" : ' data-english-language'}><summary aria-label="${switchLabels[language]}">${globe}</summary><div class="language-switch__menu">${links}</div></details>`;
  if (active) return html.replace(active[0], widget);
  const header = html.match(/<header\b[^>]*>[\s\S]*?<\/header>/i)?.[0];
  if (!header) throw new Error(`Cannot place language switch on ${entry[language]}`);
  const updatedHeader = /<nav\b[^>]*>[\s\S]*?<\/nav>/.test(header)
    ? header.replace("</nav>", widget + "</nav>")
    : header.replace(/<a class="lang"[^>]*>[\s\S]*?<\/a>/, widget);
  if (header === updatedHeader) throw new Error(`No language switch mount for ${entry[language]}`);
  const stylesheet = '<link rel="stylesheet" href="/assets/css/english-language.css" data-english-language-style>';
  const result = html.replace(header, updatedHeader);
  return result.includes("data-english-language-style") ? result : result.replace("</head>", `  ${stylesheet}\n</head>`);
}

function alternates(entry) {
  return [["uk-UA", entry.uk], ["ru-UA", entry.ru], ["en", entry.en], ["x-default", entry.uk]].filter(([, url]) => url);
}
function updateAlternateLinks(html, entry) {
  if (html.includes('hreflang="en"') && /<link[^>]+hreflang="en"/.test(html)) return html;
  const existing = /<link\b[^>]+rel="alternate"[^>]+hreflang="[^"]+"[^>]*>/g;
  if (existing.test(html)) return html.replace(/(<link[^>]+hreflang="x-default"[^>]*>)/, `<link rel="alternate" hreflang="en" href="${origin + entry.en}">\n    $1`);
  const markup = alternates(entry).map(([lang, url]) => `  <link rel="alternate" hreflang="${lang}" href="${origin + url}">`).join("\n");
  return html.replace("</head>", markup + "\n</head>");
}
function updatedSitemap() {
  const alternatesXml = entry => alternates(entry).map(([lang, url]) =>
    `    <xhtml:link rel="alternate" hreflang="${lang}" href="${origin + url}" />`).join("\n");
  const newRecords = [];
  let xml = sitemap.replace(/\n?  <url>[\s\S]*?  <\/url>/g, block => {
    const route = new URL(block.match(/<loc>([^<]+)<\/loc>/)[1]).pathname;
    const entry = routeMap.get(route);
    if (route.startsWith("/en/")) return "";
    if (!entry?.indexable) return block;
    const updated = block.replace(/\n    <xhtml:link[^>]+>/g, "").replace(/<\/loc>/, `</loc>\n${alternatesXml(entry)}`);
    if (route === entry.uk) {
      const existing = byRoute.get(entry.en)?.block.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1];
      const source = updated.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1];
      const lastmod = [existing, source].filter(Boolean).sort().at(-1);
      newRecords.push(updated.replace(`<loc>${origin + route}</loc>`, `<loc>${origin + entry.en}</loc>`)
        .replace(/<lastmod>[^<]+<\/lastmod>/, `<lastmod>${lastmod}</lastmod>`));
    }
    return updated;
  });
  return xml.replace("</urlset>", newRecords.map(block => "  " + block.trimStart()).join("\n") + "\n</urlset>");
}

let currentRoute;
const outputs = new Map();
for (const entry of groups) {
  if (entry.uk === "/lynk-co-09/") continue; // Built from reviewed locale copy by build-lynk-09.mjs.
  // These pages have their own edited translations and shared layout.
  if (entry.en.startsWith("/en/parts/") && (await read(fileFor(entry.uk))).includes("data-quote method=")) continue;
  currentRoute = entry.uk;
  let html = translateDocument(await read(fileFor(entry.uk)), entry);
  if (entry.indexable) html = updateAlternateLinks(html, entry);
  outputs.set(fileFor(entry.en), navigation(html, entry, "en"));
  if (collect) continue;
  for (const lang of ["uk", "ru", "ro"]) if (entry[lang]) {
    const file = fileFor(entry[lang]);
    let source = await read(file);
    if (entry.indexable && byRoute.has(entry[lang])) source = updateAlternateLinks(source, entry);
    outputs.set(file, navigation(source, entry, lang));
  }
}
if (collect) {
  process.stdout.write(JSON.stringify([...strings].map(text => [text, required.get(text)])));
} else {
  if (missing.size) throw new Error(`Missing ${missing.size} translations: ${JSON.stringify([...missing].slice(0, 20))}`);
  for (const [file, html] of outputs) await write(file, html);
  await write("sitemap.xml", updatedSitemap());
  console.log(`Built ${groups.length} English pages and synchronized their language links.`);
}
