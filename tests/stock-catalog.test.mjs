import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { JSDOM } from "jsdom";

const root = new URL("../", import.meta.url);
const read = (path) => readFile(new URL(path, root), "utf8");
const allStock = JSON.parse(await read("scripts/stock-catalog.json"));
const stock = allStock.filter(({ price }) => price != null);
const feedStock = stock.filter(({ shippingCost }) => shippingCost !== null);
const script = await read("assets/js/main.js");
const sitemap = await read("sitemap.xml");
const denza = await read("zapchastyny-denza/index.html");
const catalog = "/v-nayavnosti/";
const site = "https://evline.com.ua";
const money = (price) => new Intl.NumberFormat("uk-UA", {
  minimumFractionDigits: Number.isInteger(price) ? 0 : 2, maximumFractionDigits: 2,
}).format(price) + " грн";
const pathFor = ({ brand, model, sku }) => `${catalog}${brand.toLowerCase()}/${model.toLowerCase()}/${sku.toLowerCase()}/`;
const pathHtml = (path) => read(`.${path}index.html`);

test("catalog is reachable only from the homepage footer and lists every product", async () => {
  const homepage = await read("index.html");
  const catalogHtml = await pathHtml(catalog);
  const { window } = new JSDOM(homepage);
  try {
    const links = [...window.document.querySelectorAll(`a[href="${catalog}"]`)];
    assert.equal(links.length, 1);
    assert.ok(links[0].closest("footer"));
  } finally { window.close(); }
  assert.ok(sitemap.includes(`<loc>${site + catalog}</loc>`));
  for (const item of allStock) {
    assert.ok(catalogHtml.includes(`href="${pathFor(item)}"`));
    assert.ok(catalogHtml.includes(item.price == null ? "Ціна за запитом" : money(item.price)));
    if (item.thumbnail) assert.ok(catalogHtml.includes(`src="${item.thumbnail}"`));
  }
});

test("Kyiv lamp has a priced offer, factory code, crawlable links and no estimated shipping charge", async () => {
  const item = allStock.find(({ sku }) => sku === "6608238787");
  const path = pathFor(item);
  const { window } = new JSDOM(await pathHtml(path));
  try {
    const { document } = window;
    assert.equal(document.querySelector(".stock-order .stock-badge").textContent, "В наявності в Києві");
    assert.equal(document.querySelector(".stock-total").textContent, money(149500));
    assert.deepEqual([...document.querySelectorAll(".stock-badges .stock-badge--attribute")].map(badge => badge.textContent), ["Оригінал", "Нова"]);
    assert.equal(document.querySelector('link[rel="canonical"]').href, site + path);
    assert.equal(document.querySelector(".stock-checkout summary").textContent, "Купити");
    assert.ok(document.querySelector('script[src="/assets/js/main.js?v=20261207-en"]'));
    assert.match(document.querySelector(".stock-sticky").textContent, /В наявності в Києві/);
    const { "@graph": nodes } = JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent);
    const product = nodes.find(node => node["@type"] === "Product");
    assert.equal(product.offers.price, "149500.00");
    assert.equal(product.offers.shippingDetails, undefined);
    assert.ok(product.additionalProperty.some(property => property.name === "Код на етикетці" && property.value === "017.999-00"));
    assert.match(document.querySelector(".stock-terms").textContent, /за тарифами Нової пошти/);
    assert.match(document.querySelector(".stock-fit").textContent, /не підтверджені заміни/);
    assert.equal(document.querySelector(".stock-vehicle img").alt, "Zeekr 9X");
    assert.equal(document.querySelector(".stock-brand-logo").alt, "Zeekr");
    assert.ok(document.querySelector(".stock-placement .car-tailgate.is-active"));
    assert.ok(sitemap.includes(`<loc>${site + path}</loc>`));
    assert.ok(sitemap.includes(`<image:loc>${site + item.image}</image:loc>`));
    assert.ok(sitemap.includes(`<image:loc>${site + item.marking.src}</image:loc>`));
    for (const brandPath of ["/zapchastyny-zeekr/", "/ru/zapchasti-zeekr/"]) {
      assert.ok((await pathHtml(brandPath)).includes(`href="${path}"`));
    }
  } finally { window.close(); }
  const catalogDom = new JSDOM(await pathHtml(catalog));
  try {
    const card = catalogDom.window.document.querySelector('.stock-card[data-search*="6608238787"]');
    assert.match(card.querySelector(".stock-card-facts").textContent, /Нова/);
  } finally { catalogDom.window.close(); }
  const feed = new JSDOM(await read("merchant-feed.xml"), { contentType: "text/xml" });
  try {
    const entry = [...feed.window.document.getElementsByTagName("item")].find(node => node.getElementsByTagName("g:id")[0]?.textContent === item.sku);
    assert.ok(entry);
    const field = name => entry.getElementsByTagName(`g:${name}`)[0]?.textContent;
    assert.equal(field("link"), site + path);
    assert.equal(field("mpn"), item.sku);
    assert.equal(field("price"), "149500.00 UAH");
    assert.equal(field("availability"), "in_stock");
    assert.equal(field("shipping_label"), "evline_carrier_quote_ua");
    assert.equal(field("shipping"), undefined);
    assert.equal(field("included_destination"), "Free_listings");
    assert.equal(field("excluded_destination"), "Shopping_ads");
    assert.match(field("description"), /не підтверджені заміни/);
  } finally { feed.window.close(); }
});

for (const item of stock) {
  test(`${item.sku}: visible offer matches structured data and canonical URL`, async () => {
    const path = pathFor(item);
    const dom = new JSDOM(await pathHtml(path));
    try {
      const document = dom.window.document;
      const data = JSON.parse(document.querySelector("script[type='application/ld+json']").textContent);
      const product = data["@graph"].find((node) => node["@type"] === "Product");
      assert.equal(product.mpn, item.sku);
      assert.ok(document.title.includes(item.sku));
      const summary = document.querySelector('meta[name="description"]').content;
      assert.ok(summary.includes(item.sku));
      assert.ok(summary.includes(item.cross));
      assert.ok(summary.includes(money(item.price)));
      assert.equal(product.additionalProperty.find((p) => p.name === (item.labelCode ? "Номери для звірки" : "Крос-номер"))?.value, item.cross);
      assert.equal(product.offers.priceCurrency, "UAH");
      assert.equal(product.offers.price, item.price.toFixed(2));
      assert.equal(product.offers.availability, `https://schema.org/${item.inStock ? "InStock" : "OutOfStock"}`);
      assert.equal(product.offers.itemCondition, item.isNew ? "https://schema.org/NewCondition" : undefined);
      const badges = [...document.querySelectorAll(".stock-badges .stock-badge--attribute")].map((badge) => badge.textContent);
      assert.deepEqual(badges, [item.isGenuine && "Оригінал", item.isNew && "Нова"].filter(Boolean));
      if (item.isGenuine && item.partBrand) {
        const logo = document.querySelector(".stock-fact .stock-brand-logo");
        if (logo) {
          assert.equal(logo.getAttribute("alt"), item.partBrand);
          await readFile(new URL(`.${logo.getAttribute("src")}`, root));
        } else {
          assert.equal(document.querySelector(".stock-fact .stock-brand-text")?.textContent, item.partBrand);
        }
        assert.doesNotMatch(document.querySelector(".stock-badges").textContent, /заводська деталь/);
      }
      assert.equal(document.querySelector(".stock-placement strong").textContent, item.position);
      const activeWheels = document.querySelectorAll(".stock-placement-car .car-wheel.is-active").length;
      assert.equal(activeWheels, item.placement?.side === "both" ? 2 : item.placement?.side ? 1 : 0);
      const copies = [...document.querySelectorAll(".stock-numbers [data-copy]")].map((b) => b.dataset.copy);
      assert.deepEqual(copies, [item.sku, item.cross, item.labelCode].filter(Boolean));
      const fit = [...document.querySelectorAll(".stock-fit li strong")].map((li) => li.textContent);
      assert.deepEqual(fit, [`${item.brand} ${item.model}`, ...(item.alsoListedFor || [])]);
      assert.ok(document.querySelector(".stock-about p").textContent.includes(item.description));
      assert.ok(document.querySelector('script[src^="/assets/js/stock-card.js"]'));
      if (item.image) {
        assert.equal(product.image, site + item.image);
        assert.equal(document.querySelector("meta[property='og:image']").content, product.image);
        assert.equal(document.querySelector(".stock-stage a").getAttribute("href"), item.image);
        assert.equal(document.querySelector(".stock-stage .stock-image").getAttribute("src"), item.image);
        assert.notEqual(document.querySelector(".stock-vehicle img")?.getAttribute("src"), item.image);
        // Phones get a light WebP copy; the original stays the fallback and the lightbox/feed image.
        const srcset = document.querySelector(".stock-stage .stock-image").getAttribute("srcset");
        const display = item.displayImage || item.image;
        const webp1080 = display.replace(/\.(png|jpe?g|webp)$/i, "-1080.webp"), webpFull = display.replace(/\.(png|jpe?g|webp)$/i, ".webp");
        assert.ok(srcset.includes(`${webp1080} 1080w`), `${item.sku} has a 1080w WebP`);
        assert.ok(srcset.includes(`${webpFull} 1440w`), `${item.sku} has a 1440w WebP`);
        for (const path of [webp1080, webpFull]) {
          const image = await readFile(new URL(`.${path}`, root));
          assert.equal(image.subarray(0, 4).toString(), "RIFF"); assert.equal(image.subarray(8, 12).toString(), "WEBP");
          assert.ok(image.length < 250_000, `${path} stays light`);
        }
        for (const path of [item.image, item.thumbnail].filter(Boolean)) {
          const image = await readFile(new URL(`.${path}`, root));
          if (path.endsWith(".png")) {
            assert.equal(image.subarray(1, 4).toString(), "PNG");
            assert.equal(image[25], 6, "product image has an alpha channel");
          } else if (path.endsWith(".webp")) {
            assert.equal(image.subarray(8, 12).toString(), "WEBP");
          } else {
            assert.equal(image.readUInt16BE(0), 0xffd8);
          }
        }
        const markingImage = document.querySelector(".stock-marking img");
        assert.equal(markingImage?.getAttribute("src"), item.marking?.src);
        if (item.marking) {
          assert.equal(markingImage.alt, item.marking.alt);
          assert.equal(markingImage.closest("a").getAttribute("href"), item.marking.src);
          assert.equal(markingImage.closest("a").classList.contains("stock-marking-crop"), Boolean(item.marking.tightCrop));
          // The real photo sits in a corner of the main photo, not in a separate tile.
          assert.ok(markingImage.closest(".stock-stage"), "marking photo is pinned to the main photo");
          assert.equal(markingImage.closest("a").classList.contains("stock-marking-right"), item.marking.corner === "right");
          assert.equal(document.querySelectorAll(".stock-tiles > *").length, 1, "only the fits tile stays under the photo");
          const jpg = await readFile(new URL(`.${item.marking.src}`, root));
          assert.equal(jpg.readUInt16BE(0), 0xffd8);
        }
      }
      const inStock = item.stockCity ? `В наявності в ${item.stockCity}` : "В наявності";
      assert.equal(document.querySelector(".stock-badge").textContent, item.inStock ? inStock : "Немає в наявності");
      assert.equal(document.querySelector(".stock-total").textContent, money(item.price));
      assert.ok(document.querySelector("dl").textContent.includes(item.cross));
      assert.equal(document.querySelector('link[rel="canonical"]').href, site + path);
      const sitemapEntry = [...sitemap.matchAll(/<url>[\s\S]*?<\/url>/g)]
        .find(([block]) => block.includes(`<loc>${site + path}</loc>`))?.[0];
      assert.ok(sitemapEntry);
      if (item.image) assert.ok(sitemapEntry.includes(`<image:loc>${site + item.image}</image:loc>`));
      if (item.brand === "Denza") assert.ok(denza.includes(`href="${path}"`));
      assert.equal(product.brand?.name, item.partBrand);
      assert.equal(product.isAccessoryOrSparePartFor?.name, `${item.brand} ${item.model}`);
      assert.match(document.querySelector(".stock-h1-code").textContent, new RegExp(item.sku));
      for (const key of item.demandPages || []) {
        const demand = { "song-l": "zapchastyny-byd/song-l/index.html", suspension: "zapchastyny-byd/pidviska-kermove/index.html" }[key];
        assert.ok((await read(demand)).includes(`href="${path}"`), `${key} links ${item.sku}`);
      }
    } finally { dom.window.close(); }
  });
  if (!item.inStock) continue;
  test(`${item.sku}: buy-now checkout sends item and delivery details without VIN`, async () => {
    const path = pathFor(item);
    const { window } = new JSDOM(await pathHtml(path), { url: site + path, runScripts: "outside-only" });
    try {
      const requests = [];
      window.fetch = async (url, options) => {
        requests.push({ url, payload: JSON.parse(options.body) });
        return { ok: true, json: async () => ({ ok: true, lead_id: "mock-stock-lead" }) };
      };
      window.eval(script);
      const checkout = window.document.querySelector(".stock-checkout");
      assert.equal(checkout.open, false);
      assert.equal(checkout.querySelector("summary").textContent, "Купити");
      // Mobile bottom bar is always there (like the homepage): call + price + buy.
      const sticky = window.document.querySelector(".stock-sticky");
      assert.equal(sticky.hidden, false);
      assert.equal(sticky.querySelector("[data-open-checkout]").getAttribute("href"), "#buy");
      assert.equal(sticky.querySelector(".stock-sticky-call").getAttribute("href"), "tel:+380935251024");
      assert.ok(sticky.textContent.includes(money(item.price)));
      const terms = window.document.querySelector(".stock-terms");
      assert.match(terms.textContent, /Доставка по всій Україні/);
      assert.match(terms.textContent, /Відправлення наступного робочого дня/);
      assert.doesNotMatch(terms.textContent, /завтра/);
      assert.match(terms.textContent, /фізичними та юридичними особами/);
      assert.doesNotMatch(terms.textContent, /Оплата|Рахунок/);
      const call = terms.querySelector(".stock-call");
      assert.equal(call.getAttribute("href"), "tel:+380935251024");
      assert.match(call.getAttribute("aria-label"), /Зателефонувати/);
      assert.equal(call.textContent.trim(), "");
      const form = checkout.querySelector("form[data-lead-form]");
      assert.equal(form.elements.namedItem("vin"), null);
      assert.equal(form.elements.name.required, true);
      assert.equal(form.elements.phone.required, true);
      assert.equal(form.elements.message.required, false);
      form.elements.name.value = "Тест";
      form.elements.phone.value = "+380000000000";
      form.elements.message.value = "Львів, відділення № 12";
      form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
      assert.doesNotMatch(form.querySelector("[data-form-message]").textContent, /Замовлення прийнято/);
      await new Promise((resolve) => setImmediate(resolve));
      assert.equal(requests.length, 1);
      const [{ url, payload }] = requests;
      assert.equal(url, "/api/leads");
      assert.equal(payload.type, "parts");
      assert.equal(payload.car, `${item.brand} ${item.model}`);
      assert.equal(payload.part, `${item.name} · ${item.sku}`);
      assert.equal(payload.form_name, `Склад: ${item.sku}`);
      assert.equal(payload.name, "Тест");
      assert.equal(payload.message, "Львів, відділення № 12");
      assert.equal(payload.vin, undefined);
      assert.match(form.querySelector("[data-form-message]").textContent, /Замовлення прийнято.*доставку/);
    } finally { window.close(); }
  });
}

test("terms page, return policy and Merchant Center feed match the stock data", async () => {
  const termsHtml = await pathHtml(`${catalog}umovy/`);
  assert.match(termsHtml, /Новою поштою/);
  assert.match(termsHtml, /Накладений платіж/);
  assert.match(termsHtml, /протягом 14 днів/);
  assert.ok(sitemap.includes(`<loc>${site}${catalog}umovy/</loc>`));
  assert.match(termsHtml, /class="stock-sticky stock-sticky--contact"/);
  const feed = await read("merchant-feed.xml");
  const { window } = new JSDOM(feed, { contentType: "text/xml" });
  try {
    const items = [...window.document.getElementsByTagName("item")];
    assert.equal(items.length, feedStock.length + 1);
    for (const item of feedStock) {
      const node = items.find((el) => el.getElementsByTagName("g:id")[0].textContent === item.sku);
      const field = (name) => node.getElementsByTagName("g:" + name)[0]?.textContent;
      assert.equal(field("link"), site + pathFor(item));
      assert.equal(field("price"), `${item.price.toFixed(2)} UAH`);
      assert.equal(field("shipping_label"), "evline_fixed_ua");
      assert.equal(node.getElementsByTagName("g:shipping")[0].getElementsByTagName("g:price")[0].textContent, `${(item.shippingCost ?? 200).toFixed(2)} UAH`);
      assert.equal(field("availability"), item.inStock ? "in_stock" : "out_of_stock");
      assert.equal(field("mpn"), item.sku);
      if (item.image) assert.equal(field("image_link"), site + item.image);
      const html = await pathHtml(pathFor(item));
      assert.ok(html.includes(`href="${catalog}umovy/"`));
      const product = JSON.parse(html.match(/ld\+json">(.*?)<\/script>/s)[1])["@graph"].find((n) => n["@type"] === "Product");
      assert.equal(product.offers.hasMerchantReturnPolicy.merchantReturnDays, 14);
      assert.equal(product.offers.hasMerchantReturnPolicy.applicableCountry, "UA");
      // Shipping in the markup (Search Console "missing shippingDetails"), same as Merchant Center.
      const shipping = product.offers.shippingDetails;
      assert.equal(shipping.shippingRate.currency, "UAH");
      assert.equal(shipping.shippingRate.value, (item.shippingCost ?? 200).toFixed(2));
      assert.equal(shipping.shippingDestination.addressCountry, "UA");
      assert.deepEqual([shipping.deliveryTime.handlingTime.minValue, shipping.deliveryTime.handlingTime.maxValue], [0, 1]);
      assert.deepEqual([shipping.deliveryTime.transitTime.minValue, shipping.deliveryTime.transitTime.maxValue], [1, 3]);
    }
  } finally { window.close(); }
});

test("catalog showcase: searchable cards, perks and a China-order fallback; product photos open in a popup", async () => {
  const catalogHtml = await pathHtml(catalog);
  const { window } = new JSDOM(catalogHtml, { url: site + catalog, runScripts: "outside-only" });
  try {
    const document = window.document;
    assert.ok(document.querySelector("[data-stock-search]"));
    assert.match(document.querySelector(".stock-perks").textContent, /Повернення 14 днів/);
    assert.ok(document.querySelector(`.stock-perks-link[href="${catalog}umovy/"]`));
    assert.ok(document.querySelector('.stock-cta a[href="/#vin-form"]'));
    // Same mobile bottom bar as the homepage: call + Telegram.
    assert.ok(document.querySelector('.stock-sticky--contact a.stock-sticky-call[href="tel:+380935251024"]'));
    assert.ok(document.querySelector('.stock-sticky--contact a.stock-sticky-tg[href="https://t.me/evline_support"]'));
    assert.equal(document.querySelectorAll(".stock-card").length, allStock.length);
    const stylesheet = document.createElement("style");
    stylesheet.textContent = await read("assets/css/stock-catalog.css");
    document.head.append(stylesheet);
    window.eval(await read("assets/js/stock-card.js"));
    const search = document.querySelector("[data-stock-search]");
    const visible = (query) => {
      search.value = query;
      search.dispatchEvent(new window.Event("input"));
      return [...document.querySelectorAll(".stock-card")].filter((card) => window.getComputedStyle(card).display !== "none").length;
    };
    for (const item of allStock) {
      assert.equal(visible(item.sku.replace("-", " ").toLowerCase()), 1, item.sku);
      assert.equal(visible(item.cross), 1, item.cross);
      for (const number of item.cross.split("/")) assert.equal(visible(number.trim()), 1, number);
    }
    assert.equal(visible("017.999-00"), 1);
    assert.equal(visible("Зікр 9Х"), 1);
    assert.equal(visible("немає-такої-деталі"), 0);
    assert.equal(document.querySelector("[data-stock-empty]").hidden, false);
    assert.equal(visible(""), allStock.length);
  } finally { window.close(); }
  for (const item of allStock.filter((entry) => entry.image)) {
    const html = await pathHtml(pathFor(item));
    assert.match(html, new RegExp(`href="${item.image}"[^>]*data-lightbox`));
    if (item.marking) assert.match(html, new RegExp(`href="${item.marking.src}"[^>]*data-lightbox`));
  }
});

test("fits tile shows every listed car with a photo; other cars ask about fitment in Telegram", async () => {
  for (const item of stock) {
    const { window } = new JSDOM(await pathHtml(pathFor(item)));
    try {
      const cars = [...window.document.querySelectorAll(".stock-vehicle-list li")];
      assert.equal(cars.length, 1 + (item.alsoListedFor || []).length, item.sku);
      assert.ok(cars[0].classList.contains("is-main"));
      for (const car of cars) {
        const src = car.querySelector("img")?.getAttribute("src");
        assert.ok(src, `${item.sku}: car photo`);
        await readFile(new URL(`.${src}`, root));
      }
      for (const car of cars.slice(1)) {
        const href = car.querySelector("a").getAttribute("href");
        assert.ok(href.startsWith("https://t.me/evline_support?text="));
        assert.ok(decodeURIComponent(href).includes(item.sku));
      }
    } finally { window.close(); }
  }
});
