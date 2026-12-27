// Run after generating or editing the catalogue. Default to a read-only check.
import { readFile, writeFile } from 'node:fs/promises';
import { parse } from 'node-html-parser';

const root = new URL('../', import.meta.url);
const sitemap = await readFile(new URL('sitemap.xml', root), 'utf8');
const write = process.argv.includes('--write');
let changed = 0, checked = 0;

for (const [, address] of sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)) {
  const route = new URL(address).pathname;
  if (!/^\/(?:zapchastyny-|ru\/zapchasti-|en\/parts\/)/.test(route)) continue;
  const file = new URL(route.slice(1) + 'index.html', root);
  const source = await readFile(file, 'utf8');
  const page = parse(source);
  const items = page.querySelectorAll('.parts-faq__grid article, .quote-faq details');
  if (!items.length) continue;
  const pairs = items.map(item => {
    const name = item.querySelector('h3,summary')?.text.trim();
    const text = item.querySelector('p')?.text.trim();
    if (!name || !text) throw new Error('Incomplete FAQ in ' + route);
    return { '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text } };
  });
  const records = page.querySelectorAll('script[type="application/ld+json"]').flatMap(script => {
    const data = JSON.parse(script.innerHTML);
    return (data['@graph'] ?? [data]).filter(node => node['@type'] === 'FAQPage')
      .map(faq => ({ script, data, faq }));
  });
  if (records.length !== 1) throw new Error('Expected one FAQPage in ' + route);
  const [{ script, data, faq }] = records;
  checked++;
  if (JSON.stringify(faq.mainEntity) === JSON.stringify(pairs)) continue;
  changed++;
  if (!write) {
    console.error('FAQ differs from visible text on ' + route);
    process.exitCode = 1;
    continue;
  }
  faq.mainEntity = pairs;
  const json = JSON.stringify(data).replaceAll('<', '\\u003c');
  await writeFile(file, source.replace(script.innerHTML, () => json));
}
console.log({ checked, [write ? 'updated' : 'mismatches']: changed });
