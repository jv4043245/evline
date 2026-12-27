import test from "node:test";
import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";
import { parse } from "node-html-parser";
import { JSDOM } from "jsdom";

const root = new URL("../", import.meta.url);
const read = path => readFile(new URL(path, root), "utf8");
const images = JSON.parse(await read("assets/images/models/credits.json"));

test("every brand has a localized quote page with model photos, sources and accessible controls", async () => {
  assert.equal(Object.keys(images).length, 25);
  for (const [slug, pictures] of Object.entries(images)) {
    assert.ok(pictures.length >= 2 && pictures.length <= 5);
    for (const pic of pictures) {
      await access(new URL("assets/images/models/" + pic.file, root));
      assert.ok(pic.author && pic.license && pic.url && pic.source);
    }
    for (const prefix of ["zapchastyny-", "ru/zapchasti-", "en/parts/"]) {
      const path = prefix + slug + "/";
      const page = parse(await read(path + "index.html"));
      assert.equal(page.querySelector('link[rel="canonical"]').getAttribute("href"), "https://evline.com.ua/" + path);
      assert.equal(page.querySelectorAll("h1").length, 1);
      assert.equal(page.querySelectorAll("link[hreflang]").length, 4);
      assert.equal(page.querySelectorAll("form[data-quote]").length, 1);
      assert.equal(page.querySelectorAll(".quote-vehicle button img").length, pictures.length);
      assert.equal(page.querySelectorAll(".quote-credits li").length, pictures.length);
      assert.equal(page.querySelectorAll(".quote-form label input").length, 4);
      assert.equal(page.querySelectorAll(".quote-form [placeholder],.quote-form [name=vin][required]").length, 0);
      assert.equal(page.querySelectorAll(".quote-form [required]").length, 3);
      assert.ok(page.querySelectorAll(".quote-faq details p").length >= 4);
      if (slug === "lynk-co") assert.equal(page.querySelectorAll(".glass-steps a").length, 4);
      for (const script of page.querySelectorAll('script[type="application/ld+json"]')) JSON.parse(script.innerHTML);
    }
  }
});

test("ZEEKR selector supports manual changes, optional VIN and an on-page confirmation", async () => {
  const dom = new JSDOM(await read("ru/zapchasti-zeekr/index.html"), {
    url:"https://evline.com.ua/ru/zapchasti-zeekr/", runScripts:"outside-only", pretendToBeVisual:true
  });
  const w = dom.window, requests = [], opened = [];
  try {
    w.matchMedia = () => ({ matches: false, addEventListener() {} });
    w.open = url => opened.push(url);
    w.fetch = async (endpoint, options) => {
      if (endpoint === "/api/leads") requests.push(JSON.parse(options.body));
      return { ok:true, json:async () => ({ok:true,lead_id:"synthetic"}) };
    };
    w.eval(await read("assets/js/main.js"));
    const form = w.document.querySelector("form[data-quote]");
    const buttons = [...w.document.querySelectorAll("[data-model]")];
    assert.deepEqual(buttons.map(b=>b.dataset.model), ["ZEEKR 001","ZEEKR 7X","ZEEKR X","ZEEKR 007","ZEEKR 009"]);
    buttons[1].click();
    assert.equal(form.elements.car.value, "ZEEKR 7X");
    form.elements.car.value = "ZEEKR 9X";
    form.elements.car.dispatchEvent(new w.Event("input"));
    assert.equal(buttons[1].getAttribute("aria-pressed"), "false");
    form.elements.part.value = "test";
    form.elements.phone.value = "+380000000000";
    form.requestSubmit();
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(requests.length, 1);
    assert.equal(requests[0].car, "ZEEKR 9X");
    assert.equal(requests[0].vin, "");
    assert.equal(opened.length, 0);
    assert.ok(form.querySelector('[role="status"]').textContent);
  } finally { w.close(); }
});
