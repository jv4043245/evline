import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import test from 'node:test';
import { parse } from 'node-html-parser';

const root = new URL('../', import.meta.url);
const read = file => readFile(new URL(file, root), 'utf8');
const doc = async route => parse(await read(route.slice(1) + 'index.html'));

for (const [avatr, zeekr, collision] of [
  ['/zapchastyny-avatr/', '/zapchastyny-zeekr/', '/zapchastyny-pislya-dtp/'],
  ['/ru/zapchasti-avatr/', '/ru/zapchasti-zeekr/', '/ru/zapchasti-posle-dtp/'],
  ['/en/parts/avatr/', '/en/parts/zeekr/', '/en/parts/collision-repair/'],
]) {
  test(avatr + ' connects real buyer questions to the right models and language', async () => {
    const hub = await doc(avatr);
    const tips = hub.querySelectorAll('.quote-parts .specific p').map(p => p.text.trim());
    assert.equal(new Set(tips).size, 5);
    const landing = await doc(collision);
    for (const route of [avatr + '11/', avatr + '12/', zeekr + '7x/']) {
      const model = await doc(route);
      assert.ok(landing.querySelector('.dtp-more a[href="' + route + '"]'));
      assert.ok(model.querySelector('main a[href="' + collision + '"]'));
      if (route === avatr + '12/') assert.ok(!model.toString().includes('/seo-photos/avatr.jpg'));
      const schema = JSON.parse(model.querySelector('script[type="application/ld+json"]').text);
      const faq = schema['@graph'].find(item => item['@type'] === 'FAQPage');
      const answers = model.querySelectorAll('.parts-faq__grid p').map(p => p.text.trim());
      assert.deepEqual(faq.mainEntity.map(item => item.acceptedAnswer.text), answers);
    }
  });
}

test('all responsive files exist at the byte sizes recorded in the manifest', async () => {
  for (const item of JSON.parse(await read('assets/responsive/manifest.json'))) {
    assert.equal((await stat(new URL(item.output, root))).size, item.bytes, item.output);
  }
});
