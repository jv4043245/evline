import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { JSDOM } from "jsdom";

const read = name => readFile(new URL("../" + name, import.meta.url), "utf8");
const main = await read("assets/js/main.js");
const paths = [
  ["uk", "/lynk-co-09/", "index.html", "byd.html", "zapchastyny-lynk-co/index.html"],
  ["ru", "/ru/lynk-co-09/", "ru/index.html", "ru/byd.html", "ru/zapchasti-lynk-co/index.html"],
  ["en", "/en/lynk-co-09/", "en/index.html", "en/byd/index.html", "en/parts/lynk-co/index.html"],
];

for (const [lang, route, ...entryPages] of paths) {
  test(`Lynk & Co 09 (${lang}) is discoverable and uses the programming inbox`, async () => {
    for (const file of entryPages) assert.ok((await read(file)).includes(`href="${route}"`), file);
    const html = await read(route.slice(1) + "index.html");
    const dom = new JSDOM(html, { url: "https://evline.com.ua" + route, runScripts: "outside-only" });
    const { window } = dom;
    const { document } = window;
    try {
      assert.equal(document.documentElement.lang, lang);
      assert.match(document.querySelector("h1").textContent, /Lynk & Co 09/);
      assert.equal(document.querySelector(".hero-price strong").textContent.replace(/[^0-9]/g, ""), "19000");
      const photos = [...document.querySelectorAll("main img")];
      assert.deepEqual(photos.map(img => img.src.split("/").pop()), ["instrument-map-v2.jpg", "hud-navigation.jpg"]);
      for (const img of photos) {
        assert.match(img.alt, /Lynk & Co 09/);
        assert.equal(img.closest("a").href, img.src);
        await readFile(new URL(".." + img.getAttribute("src"), import.meta.url));
      }
      assert.equal(document.querySelector('meta[property="og:image"]').content, photos[0].src);
      assert.equal(photos[0].getAttribute("fetchpriority"), "high");
      assert.equal(photos[1].getAttribute("loading"), "lazy");
      const schema = JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent);
      const { offers } = schema["@graph"].find(item => item["@type"] === "Service");
      assert.equal(offers.price, 19000);
      assert.equal(offers.priceCurrency, "UAH");
      assert.equal(document.querySelector('link[rel=canonical]').href, window.location.href);
      assert.equal(document.querySelectorAll(".feature").length, 3);
      const faq = schema["@graph"].find(item => item["@type"] === "FAQPage");
      const questions = [...document.querySelectorAll(".faq details")];
      assert.equal(questions.length, 7);
      assert.ok(questions.some(el => /YouTube.*Telegram.*Viber/.test(el.querySelector("summary").textContent)));
      assert.deepEqual(faq.mainEntity.map(q => [q.name, q.acceptedAnswer.text]),
        questions.map(el => [el.querySelector("summary").textContent, el.querySelector("p").textContent]));
      const price = document.querySelector(".hero-price strong").textContent;
      const description = document.querySelector('meta[name="description"]').content;
      assert.ok(description.includes(price) && questions.some(el => el.textContent.includes(price)));
      assert.equal(document.querySelector('meta[property="og:description"]').content, description);
      assert.equal(document.querySelectorAll("h1").length, 1);
      assert.match(document.title, /Lynk & Co 09.*(Києві|Киеве|Kyiv)/);
      assert.match(document.querySelector(".hero-actions a[data-contact-intent=byd]").href, /^https:\/\/t\.me\/evline_tech\?/);
      assert.match(document.querySelector('meta[name="robots"]').content, /^index,follow/);
      const sitemap = new JSDOM(await read("sitemap.xml"), { contentType: "text/xml" }).window.document;
      const entry = [...sitemap.querySelectorAll("url")].find(el => el.querySelector("loc").textContent === window.location.href);
      const imageUrls = entry.getElementsByTagNameNS("http://www.google.com/schemas/sitemap-image/1.1", "loc");
      assert.deepEqual(Array.from(imageUrls, node => node.textContent), photos.map(img => img.src));
      const page = schema["@graph"].find(item => item["@type"] === "WebPage");
      assert.equal(page.primaryImageOfPage.contentUrl, photos[0].src);
      assert.equal(page.primaryImageOfPage.caption, photos[0].alt);
      const alternates = { "uk-UA": paths[0][1], "ru-UA": paths[1][1], en: paths[2][1], "x-default": paths[0][1] };
      for (const [locale, path] of Object.entries(alternates)) {
        const selector = `[rel="alternate"][hreflang="${locale}"]`;
        assert.equal(document.querySelector(selector).href, window.location.origin + path);
        assert.equal(entry.querySelector(selector).getAttribute("href"), window.location.origin + path);
      }
      assert.match(document.querySelector(".apps").textContent, /Waze.*Google Maps.*Telegram.*Viber.*YouTube.*ChatGPT.*Claude/s);
      assert.deepEqual(schema["@graph"].find(item => item["@type"] === "Service").image, photos.map(img => img.src));
      const sent = [];
      window.fetch = async (url, options) => {
        sent.push([url, JSON.parse(options.body)]);
        return { ok: true, json: async () => ({ ok: true, lead_id: "preview-only" }) };
      };
      window.eval(main);
      const form = document.querySelector("form[data-lead-form]");
      form.elements.phone.value = "+380000000001";
      form.elements.message.value = "Preview only: 2024, Kyiv, Waze";
      form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(sent.length, 1);
      assert.equal(sent[0][0], "/api/leads");
      assert.equal(sent[0][1].type, "byd");
      assert.equal(sent[0][1].topic, "programming-lynk-co-09");
      assert.equal(sent[0][1].car, "Lynk & Co 09");
      assert.equal(sent[0][1].message, "Preview only: 2024, Kyiv, Waze");
    } finally {
      window.close();
    }
  });
}
