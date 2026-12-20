import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { parse } from 'node-html-parser';

const routes = [
  '/zapchastyny-xiaomi/su7/',
  '/zapchastyny-xiaomi/yu7/',
  '/zapchastyny-byd/yuan-up/', '/ru/zapchasti-byd/yuan-up/', '/en/parts/byd/yuan-up/',
  '/zapchastyny-zeekr/7x/', '/ru/zapchasti-zeekr/7x/', '/en/parts/zeekr/7x/',
  '/zapchastyny-byd/song-plus/', '/ru/zapchasti-byd/song-plus/', '/en/parts/byd/song-plus/',
  '/zapchastyny-byd/song-l/',
  '/zapchastyny-zeekr/x/',
];
const root = new URL('../', import.meta.url);
const read = file => readFile(new URL(file, root), 'utf8');
const sitemap = await read('sitemap.xml');

for (const route of routes) {
  test(`${route} keeps its canonical URL and FAQ markup aligned with public answers`, async () => {
    const doc = parse(await read(`${route.slice(1)}index.html`));
    const url = `https://evline.com.ua${route}`;
    assert.deepEqual(doc.querySelectorAll('link[rel="canonical"]').map(e => e.getAttribute('href')), [url]);
    assert.ok(sitemap.includes(`<loc>${url}</loc>`));
    assert.equal(doc.querySelectorAll('h1').length, 1);
    const data = JSON.parse(doc.querySelector('script[type="application/ld+json"]').text);
    const faq = data['@graph'].find(node => node['@type'] === 'FAQPage');
    const visible = doc.querySelectorAll('.parts-faq__grid article').map(e => [
      e.querySelector('h3').text.trim(),
      e.querySelector('p').text.trim(),
    ]);
    assert.ok(visible.length > 0);
    assert.deepEqual(faq.mainEntity.map(e => [e.name, e.acceptedAnswer.text]), visible);
  });
}

test('the Ukrainian Song L buyer guidance matches the generator source', async () => {
  const config = JSON.parse(await read('scripts/parts-demand-pages.json'));
  const { uk } = config.pages.find(p => p.key === 'song-l');
  const doc = parse(await read('zapchastyny-byd/song-l/index.html'));
  const proof = doc.querySelector('.brand-seo-proof__text');
  assert.equal(proof.querySelector('h2').text, uk.proofTitle);
  assert.equal(proof.querySelector('p').text, uk.proofText);
  const bumper = doc.querySelector('.brand-seo-section--soft .parts-section-head');
  assert.equal(bumper.querySelector('h2').text, uk.secondaryTitle);
  assert.equal(bumper.querySelector('p').text, uk.secondaryIntro);
});

for (const route of routes.filter(path => /\/(yuan-up|song-plus|7x)\/$/.test(path))) {
  test(`${route} has model-specific photos and three complete buyer tips`, async () => {
    const doc = parse(await read(`${route.slice(1)}index.html`));
    assert.doesNotMatch(doc.querySelector('main').text, /\b(?:undefined|NaN|null)\b|\{\{/);
    const cards = doc.querySelectorAll('.brand-seo-cards article');
    assert.equal(cards.length, 3);
    for (const card of cards) {
      const heading = card.querySelector('h3').text.trim();
      assert.ok(heading.length && heading.length < card.querySelector('p').text.trim().length);
    }
    const model = route.split('/').at(-2);
    const photo = doc.querySelector('img.model-photo');
    assert.ok(photo.getAttribute('src').includes(model));
    assert.equal(photo.getAttribute('fetchpriority'), 'high');
    for (const img of [photo, doc.querySelector('.brand-seo-proof__media img')]) {
      assert.ok(img.getAttribute('alt').trim());
      assert.ok(img.getAttribute('srcset').includes('640w'));
    }
  });
}
