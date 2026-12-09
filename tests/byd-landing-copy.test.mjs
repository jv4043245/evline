import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { JSDOM } from "jsdom";

const languages = [
  ["byd.html", "/byd", /Оновлення ПЗ BYD у Києві/, "Перевірити за VIN", /прошивки/],
  ["ru/byd.html", "/ru/byd", /Обновление ПО BYD в Киеве/, "Проверить по VIN", /прошивки/],
  ["en/byd/index.html", "/en/byd/", /BYD software updates in Kyiv/, "Check by VIN", /software update/],
];

for (const [file, route, title, cta, firmware] of languages) {
  test(`${route}: VIN offer, illustrative results and OTA answers agree across the page`, async () => {
    const markup = await readFile(new URL(`../${file}`, import.meta.url), "utf8");
    const dom = new JSDOM(markup, { url: `https://evline.com.ua${route}`, runScripts: "outside-only" });
    try {
      const { document } = dom.window;
      const hero = document.querySelector("#hero-form");
      assert.match(document.querySelector("h1").textContent, title);
      assert.equal(hero.querySelector("button[type=submit]").textContent.trim(), cta);
      assert.equal(hero.querySelector("[name=need]").required, false);
      assert.equal(document.querySelectorAll(".res article").length, 3);
      assert.ok(document.querySelector('.res a[href^="https://youtu.be/p2c6RsAryH0"]'));
      assert.equal(document.querySelectorAll(".ota-vds .card").length, 4);
      assert.equal(document.querySelectorAll(".pre-check .card").length, 3);
      assert.ok(document.querySelector(".ota-vds").compareDocumentPosition(document.querySelector(".res")) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING);
      const added = document.querySelector(".ota-vds").textContent + document.querySelector(".pre-check").textContent;
      if (route === "/ru/byd") assert.doesNotMatch(added, /[ІіЇїЄєҐґ]/u);
      if (route === "/en/byd/") assert.doesNotMatch(added, /[\u0400-\u04FF]/u);
      const faq = [...document.querySelectorAll('script[type="application/ld+json"]')].map(node => JSON.parse(node.textContent))
        .find(schema => schema["@type"] === "FAQPage");
      const questions = faq.mainEntity.filter(item => /OTA/.test(item.name) || firmware.test(item.name));
      assert.equal(questions.length, 2);
      for (const { name, acceptedAnswer } of questions) {
        const card = [...document.querySelectorAll("details")].find(node => node.querySelector("summary")?.textContent.trim() === name);
        assert.equal(card?.querySelector(".a")?.textContent.trim(), acceptedAnswer.text, name);
      }

      const sent = [];
      dom.window.open = () => null;
      dom.window.fetch = async (url, options) => {
        sent.push([url, JSON.parse(options.body)]);
        return { ok: true, json: async () => ({ ok: true, lead_id: "preview-only" }) };
      };
      for (const script of document.querySelectorAll('script:not([src]):not([type="application/ld+json"])')) dom.window.eval(script.textContent);
      hero.elements.vin.value = "LGXC74C44N0000000";
      hero.elements.contact.value = "+380000000001";
      hero.elements.need.value = "Preview only: OTA check";
      dom.window.submitLead(hero.id);
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(sent.length, 1);
      assert.equal(sent[0][0], "/api/leads");
      assert.equal(sent[0][1].type, "byd");
      assert.equal(sent[0][1].topic, "programming-byd");
      assert.equal(sent[0][1].message, "Preview only: OTA check");
      assert.equal(sent[0][1].vin, "LGXC74C44N0000000");

      const content = document.body.cloneNode(true);
      content.querySelectorAll("script, style").forEach(node => node.remove());
      assert.doesNotMatch(content.textContent, /\d\s*%/u);
    } finally {
      dom.window.close();
    }
  });
}
