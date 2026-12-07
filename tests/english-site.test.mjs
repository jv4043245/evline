import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parse } from "node-html-parser";

const origin = "https://evline.com.ua";
const read = file => readFileSync(new URL("../" + file, import.meta.url), "utf8");
const sitemap = new Map([...read("sitemap.xml").matchAll(/<url>\s*<loc>([^<]+)<\/loc>([\s\S]*?)<\/url>/g)]
  .map(([, url, block]) => [url, [...block.matchAll(/hreflang="([^"]+)" href="([^"]+)"/g)].map(([, lang, href]) => [lang, href])]));
const page = url => {
  const route = new URL(url, origin).pathname.slice(1);
  return parse(read(route.endsWith("/") || route === "" ? route + "index.html" : route + ".html"));
};
const controls = document => document.querySelectorAll("form").map(form => ({
  action: form.getAttribute("action"),
  method: form.getAttribute("method"),
  names: form.querySelectorAll("[name]").map(field => field.getAttribute("name")),
  values: form.querySelectorAll("select option, input[type=hidden][value]").map(field => field.getAttribute("value") ?? field.text.trim()),
}));
const alternates = document => document.querySelectorAll("head link[hreflang]").map(link => [link.getAttribute("hreflang"), link.getAttribute("href")]).sort();

test("every indexable Ukrainian page has a complete, reciprocal English equivalent", () => {
  const en = [...sitemap.keys()].filter(url => new URL(url).pathname.startsWith("/en/"));
  const uk = [...sitemap.keys()].filter(url => !/^\/(?:ru|ro|en)\//.test(new URL(url).pathname));
  assert.equal(en.length, uk.length);
  assert.ok(en.length >= 72);
  for (const url of en) {
    const links = sitemap.get(url).sort();
    const versions = new Map(links);
    assert.equal(versions.get("en"), url);
    assert.equal(versions.get("x-default"), versions.get("uk-UA"));
    const document = page(url);
    assert.equal(document.querySelector("html").getAttribute("lang"), "en", url);
    assert.equal(document.querySelector('link[rel="canonical"]').getAttribute("href"), url);
    assert.doesNotMatch(document.querySelector('meta[name="robots"]')?.getAttribute("content") || "", /noindex/i, url);
    for (const item of document.querySelectorAll("title, h1, meta[name=description]")) {
      const text = item.getAttribute("content") || item.textContent;
      assert.ok(text.trim());
      assert.doesNotMatch(text, /\p{Script=Cyrillic}/u, url);
    }
    assert.deepEqual(alternates(document), links, url);
    const original = page(versions.get("uk-UA"));
    assert.deepEqual(controls(document), controls(original), url);
    for (const [lang, target] of versions) {
      if (lang === "x-default") continue;
      const localized = page(target);
      assert.deepEqual(sitemap.get(target)?.sort(), links, target);
      assert.deepEqual(alternates(localized), links, target);
      assert.equal(localized.querySelector('.language-switch a[lang="en"]').getAttribute("href"), new URL(url).pathname, target);
    }
    const menu = document.querySelector(".language-switch");
    assert.equal(menu.querySelector('a[aria-current="page"]').getAttribute("lang"), "en", url);
    assert.equal(menu.querySelector('a[lang="uk"]').getAttribute("href"), new URL(versions.get("uk-UA")).pathname, url);
  }
});

test("English stock cards keep their product numbers, price, availability and return terms", () => {
  const urls = [...sitemap.keys()].filter(url => /\/en\/in-stock\/.+\/.+\/.+\//.test(url));
  assert.ok(urls.length >= 3);
  for (const url of urls) {
    const product = candidate => page(candidate).querySelectorAll('script[type="application/ld+json"]')
      .flatMap(script => { const schema = JSON.parse(script.textContent); return schema["@graph"] || [schema]; })
      .find(node => node["@type"] === "Product");
    const original = product(new Map(sitemap.get(url)).get("uk-UA"));
    const english = product(url);
    for (const key of ["sku", "mpn", "image"]) assert.deepEqual(english[key], original[key], url);
    for (const key of ["price", "priceCurrency", "availability", "itemCondition", "shippingDetails"]) {
      assert.deepEqual(english.offers[key], original.offers[key], url);
    }
    assert.equal(english.offers.hasMerchantReturnPolicy.merchantReturnDays, original.offers.hasMerchantReturnPolicy.merchantReturnDays, url);
  }
});

test("privacy and the separate Zeekr service support English without changing indexing rules", () => {
  const privacy = page("/en/privacy/");
  assert.match(privacy.querySelector("main").textContent, /not a separate legal entity/);
  assert.ok(privacy.querySelector('a[href="mailto:evlineukraine@gmail.com"]'));
  const zeekr = page("/en/zeekr-9x-8x/");
  assert.equal(zeekr.querySelector('meta[name="robots"]').getAttribute("content"), "noindex,nofollow");
  assert.ok(zeekr.querySelector('.language-switch a[lang="ro"][href="/ro/zeekr-9x-8x/"]'));
  assert.ok(zeekr.querySelector('a[href="tel:+380630630304"]'));
  assert.ok(!sitemap.has(origin + "/en/zeekr-9x-8x/"));
});
