import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { summarizeMarketItem } from '../assets/js/market-comparison.js';

// Isolated browser regression: every admin API call is intercepted, never sent live.
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : 'playwright');
const root = path.resolve(import.meta.dirname, '..');
const output = process.env.SMOKE_OUTPUT || '/tmp/evline-admin-ux-smoke';
await mkdir(output, { recursive: true });
const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = path.join(root, pathname.endsWith('/') ? `${pathname}index.html` : pathname);
    if (!file.startsWith(`${root}/`)) throw new Error('outside root');
    const contents = await readFile(file);
    res.writeHead(200, { 'content-type': ({ '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' })[path.extname(file)] || 'application/octet-stream' });
    res.end(contents);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ headless: true, channel: process.env.SMOKE_BROWSER || 'chrome' });
const errors = [];
try {
  for (const width of [1440, 1024, 768, 390, 320]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
    const page = await context.newPage();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(() => localStorage.setItem('evline_admin_token', 'isolated-ui-test'));
    let order = { id: 'smoke-order', order_number: 'O-900001', customer_phone: '+380000000001', customer_name: 'Тест', type: 'parts', status: 'new', car: 'VW ID4 Crozz', vin: 'TESTVIN0000000001', item_name: 'Фара права', request_text: 'Фара права', created_at: new Date().toISOString(), manager_notes: '', telegram_chat_id: '123', payment_status: 'unpaid' };
    const payment = { id: 'pay', payment_number: 'P-900001', supplier_name: 'BYD', requested_amount: 9133, requested_currency: 'CNY', paid_amount: 9133, commission_amount: 273.99, charged_total_amount: 9406.99, status: 'paid', receipt_count: 2, receipts: [{ chat_id: '-100123456', message_id: '2' }, { chat_id: '-100123456', message_id: '3' }] };
    let supplierPayments = [payment];
    const detail = () => ({ order, supplier_payments: supplierPayments, events: [], notifications: [], tracking_events: [], supplier_requests: [] });
    const paymentAttempts = [];
    let failNextPayment = true;
    const item = { key: 'lamp', label: 'Фара права', query: 'VW ID4 Crozz фара права', part_numbers: ['13158405-00'] };
    const offers = [1000, 2000, 3000, 4000, 5000, 6000].map((price, i) => ({ verified_product: true, currency: 'UAH', item_key: 'lamp', title: 'Фара права 13158405-00', part_number: '13158405-00', price_uah: price, source_key: `seller-${i}`, source_name: `Продавець ${i}`, product_url: `https://example.test/product-${i}`, match_type: 'exact', availability: i < 3 ? 'in_stock' : 'order_needed', part_type: 'original', lead_time_min: i < 3 ? 0 : 90 }));
    offers.push({ ...offers[0], title: 'Фара права матрична', part_number: '', match_type: 'probable', price_uah: 99000 });
    offers.push({ ...offers[0], product_url: 'https://example.test/wrong-side', title: 'Фара ліва', part_type: 'oem', match_type: 'irrelevant', match_reason: 'Інша сторона деталі', price_uah: 100 });
    const market = { run: { id: 'run', status: 'complete', updated_at: new Date().toISOString() }, offers, summary: { items: [summarizeMarketItem(item, offers)] }, sources: [], should_refresh: false, can_search: true };
    let failSave = true;
    let saved;
    let supplierPayload;
    let marketPayload;
    let failMarket = false;
    let orderSteps = 0;
    let lookupSteps = 0;
    const pendingMarket = next => ({ ...market, run: { ...market.run, status: 'pending' }, summary: { ...market.summary, work: { version: 1, next, total: 2 } } });
    const requests = [];
    await page.route('**/api/**', async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      requests.push({ path: url.pathname, method: request.method(), query: url.search });
      let body = {};
      if (url.pathname.endsWith('/market-research')) {
        if (request.method() === 'POST' && request.postDataJSON()?.action !== 'continue') marketPayload = request.postDataJSON();
        if (failMarket && request.method() === 'POST') return route.fulfill({ status: 500, contentType: 'text/html', body: '<!DOCTYPE html><html><title>Worker exceeded resource limits</title><body>1102</body></html>' });
        if (request.method() === 'POST' && request.postDataJSON()?.action === 'continue') orderSteps++;
        body = orderSteps < 2 ? pendingMarket(orderSteps) : market;
      }
      else if (url.pathname === '/api/admin/market-feedback') {
        const payload = request.postDataJSON();
        const row = market.offers.find(row => JSON.stringify([row.item_key, row.source_key, row.product_url]) === payload.offer_key);
        row.feedback = payload.undo ? null : { rejected: true, reason: payload.reason };
        row.match_type = payload.undo ? 'exact' : 'irrelevant';
        market.summary.items = [summarizeMarketItem(item, market.offers)];
        body = market;
      }
      else if (url.pathname.endsWith('/supplier-payments') && request.method() === 'POST') {
        const payload = request.postDataJSON();
        paymentAttempts.push(payload);
        if (failNextPayment) { failNextPayment = false; return route.fulfill({ status: 503, json: { error: 'Тестова помилка Telegram' } }); }
        const created = { id: 'pay-new', payment_number: 'P-900002', supplier_name: payload.supplier_name, requested_amount: Number(payload.requested_amount), requested_currency: payload.requested_currency, status: 'requested', request_message_id: '101', request_chat_id: '-100123456', qr_photo_sent: true };
        supplierPayments = [created, ...supplierPayments];
        // An outgoing supplier payment leaves the customer status unchanged.
        body = { ok: true, order, supplier_payment: created, supplier_payments: supplierPayments };
      }
      else if(url.pathname==='/api/admin/supplier-hub')body=request.method()==='POST'?{item_name_cn:'大灯',request_text_cn:'右前大灯',manager_comment_cn:'请确认'}:{suppliers:[],counts:{}};
      else if (url.pathname.endsWith('/supplier-requests') && request.method() === 'POST') {
        supplierPayload = request.postDataJSON();
        body = { order, supplier_request: { supplier_url: 'https://example.test/supplier-access' } };
      }
      else if (url.pathname === '/api/admin/orders/smoke-order') {
        if (request.method() === 'PATCH') {
          if (failSave) { failSave = false; return route.fulfill({ status: 500, json: { error: 'Simulated save failure' } }); }
          saved = request.postDataJSON(); order = { ...order, ...saved };
        }
        body = detail();
      } else if (url.pathname === '/api/admin/orders') {
        const rows = [
          { ...order, status: 'paid', payment_status: 'unknown', supplier_payment_status: 'paid', shipping_mode: 'sea' },
          { ...order, id: 'duplicate', order_number: 'O-900002', payment_status: 'paid', supplier_payment_status: 'unpaid', shipping_mode: 'air' },
        ].filter(row => ['payment_status', 'supplier_payment_status', 'shipping_mode'].every(key => !url.searchParams.get(key) || url.searchParams.get(key) === 'all' || url.searchParams.get(key) === row[key]));
        body = { orders: rows, total: rows.length };
      }
      else if (url.pathname === '/api/admin/summary') body = { totals: {}, sources: [], campaigns: [], daily: [] };
      else if (url.pathname === '/api/admin/market-search') {
        if (request.method() === 'POST' && request.postDataJSON()?.action === 'continue') lookupSteps++;
        body = { history: [], ...(request.method() === 'POST' && lookupSteps < 2 ? pendingMarket(lookupSteps) : market) };
      }
      else if (url.pathname === '/api/admin/suppliers') body = { suppliers: [{ id: 'byd', name: 'BYD', active: 1 }] };
      else if (url.pathname === '/api/admin/shipping') body = { carriers: [{ id: 'air-test', name: 'Test Air', active: 1 }], rates: [{ id: 'air-test-rate', carrier_id: 'air-test', mode: 'air', active: 1, rate: 11.3, currency: 'USD', unit: 'kg', min_weight_kg: 30, estimated_days_min: 12, estimated_days_max: 15, updated_at: '2026-06-08' }] };
      return route.fulfill({ json: body });
    });
    await page.goto(`${origin}/admin/`);
    await page.locator('[data-open-order="smoke-order"]').first().waitFor();
    assert.equal(await page.locator('#search').isVisible(), true);
    await page.screenshot({ path: `${output}/orders-${width}.png`, fullPage: true });
    const checkFilteredRows = async (ids) => {
      await page.locator('[data-orders][aria-busy="false"]').waitFor();
      assert.deepEqual(await page.locator('[data-orders] .orders-table__open').evaluateAll(nodes => nodes.map(node => node.dataset.openOrder)), ids);
    };
    if(await page.locator('.ux-filters').isVisible())await page.locator('.ux-filters').click();
    await page.locator('[data-order-filter="payment"][value="paid"]').click();
    await checkFilteredRows(['smoke-order']);
    assert.ok(requests.at(-1).query.includes('supplier_payment_status=paid'));
    assert.ok(!requests.at(-1).query.includes('&payment_status='));
    await page.screenshot({ path: `${output}/supplier-paid-filter-${width}.png`, fullPage: true });
    await page.locator('[data-order-filter="shipping"][value="air"]').click();
    await checkFilteredRows([]);
    await page.locator('[data-order-filter="shipping"][value="sea"]').click();
    await checkFilteredRows(['smoke-order']);
    await page.locator('[data-order-filter="shipping"][value="all"]').click();
    await page.locator('[data-order-filter="payment"][value="unpaid"]').click();
    await checkFilteredRows(['duplicate']);
    await page.locator('[data-payment-source]').selectOption('customer');
    await checkFilteredRows(['smoke-order', 'duplicate']);
    await page.locator('[data-order-filter="payment"][value="paid"]').click();
    await checkFilteredRows(['duplicate']);
    assert.ok(requests.at(-1).query.includes('&payment_status=paid'));
    assert.ok(!requests.at(-1).query.includes('supplier_payment_status='));
    assert.equal(await page.locator('[data-order-filter="payment"][value="needs_review"]').isVisible(), false);
    assert.equal(await page.locator('[data-order-filter="payment"][value="refunded"]').isVisible(), true);
    await page.locator('[data-order-filters-reset]').click();
    await checkFilteredRows(['smoke-order', 'duplicate']);
    assert.equal(await page.locator('[data-payment-source]').inputValue(), 'supplier');
    const filterOverflow = await page.locator('.order-detail-filters').evaluate(root => [...root.querySelectorAll('fieldset, .order-filter-buttons')].some(el => el.scrollWidth > el.clientWidth + 2));
    assert.equal(filterOverflow, false, `${width}px filters must wrap without overflow`);
    if (process.env.SMOKE_FILTERS_ONLY === '1') {
      assert.ok(requests.every(request => request.method === 'GET'), 'Filtering must not modify orders');
      console.log(`Order filters passed at ${width}px`);
      await context.close();
      continue;
    }
    await page.locator('[data-open-order="smoke-order"]').first().click();
    const form = page.locator('[data-order-editor]');
    const checkOrderLayout = async () => {
      const issues = await form.evaluate((root) => {
        const visible = el => el.getClientRects().length > 0;
        const problems = [];
        for (const el of root.querySelectorAll('.editor-band, .order-editor__grid, .order-editor__tabs, .market-panel, .supplier-payment-card, .shipping-estimate')) {
          if (visible(el) && el.scrollWidth > el.clientWidth + 2) problems.push(`overflow: ${el.className}`);
        }
        for (const grid of root.querySelectorAll('.order-editor__grid, .supplier-payments__create, .shipping-estimate__controls')) {
          const rects = [...grid.children].filter(el => visible(el) && el.matches('label')).map(el => el.getBoundingClientRect());
          rects.forEach((a, index) => rects.slice(index + 1).forEach(b => {
            if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) problems.push('overlapping fields');
          }));
        }
        if (innerWidth <= 760) {
          for (const el of root.querySelectorAll('input:not([type="hidden"]):not([type="checkbox"]), select, textarea')) {
            if (visible(el) && (el.getBoundingClientRect().height < 44 || parseFloat(getComputedStyle(el).fontSize) < 16)) problems.push(`small phone field: ${el.name}`);
          }
          for (const el of root.querySelectorAll('.admin-btn, .order-editor__tab, .market-filter')) {
            if (visible(el) && el.getBoundingClientRect().height < 44) problems.push(`small touch target: ${el.textContent}`);
          }
        }
        return problems;
      });
      assert.deepEqual(issues, [], `${width}px order layout`);
    };
    await form.locator('[name="status"]').waitFor();
    await page.locator('[data-order-detail-panel]').evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished)));
    const tabSize = await form.locator('.order-editor__tabs').evaluate((el) => ({ scrollWidth: el.scrollWidth, width: el.clientWidth, scrollHeight: el.scrollHeight, height: el.clientHeight, columns: getComputedStyle(el).gridTemplateColumns }));
    await page.screenshot({ path: `${output}/order-${width}.png` });
    assert.equal(tabSize.scrollWidth > tabSize.width + 1 || tabSize.scrollHeight > tabSize.height + 1, false, JSON.stringify(tabSize));
    const phoneBox = await form.locator('.order-editor__identity a.orders-table__contact').boundingBox();
    assert.ok(phoneBox.height < 35 && phoneBox.width > 100, `Contact must stay readable: ${JSON.stringify(phoneBox)}`);
    const tabsBox = await form.locator('.order-editor__tabs').boundingBox();
    assert.ok(tabsBox.y + tabsBox.height < 570, 'Header must leave room for working fields');
    const emptyCells = page.locator('[data-orders] td:empty');
    if (width <= 760) for (const cell of await emptyCells.all()) assert.equal(await cell.isVisible(), false);
    assert.equal(await form.locator('.order-editor__tabs [data-order-tab]').count(), 5);
    assert.equal(await form.locator('[data-order-pane="messages"]').count(), 0);
    assert.equal(await form.locator('[data-order-documents="invoice"]').isVisible(), true);
    assert.equal(await form.locator('[data-order-documents="agreement"]').isVisible(), true);
    assert.deepEqual(await form.locator('[data-order-pane="main"] .editor-band > h3').allTextContents(), ['Робота із замовленням', 'Клієнт', 'Авто та запит']);
    const bandColors = await form.locator('[data-order-pane="main"] .editor-band').evaluateAll(nodes => nodes.map(el => getComputedStyle(el).backgroundColor));
    assert.equal(new Set(bandColors).size, 3);
    await checkOrderLayout();
    await form.locator('[name="customer_name"]').fill('Тестовий клієнт');
    await form.locator('[name="request_text"]').fill('Фара права. Уточнення менеджера.');
    await form.locator('[name="next_action_at"]').fill('2026-10-01');
    await form.evaluate(el => { el.scrollTop = el.scrollHeight; });
    const lastRequestBox = await form.locator('[name="request_text"]').boundingBox();
    const saveBox = await form.locator('[data-order-save-bar]').boundingBox();
    assert.ok(lastRequestBox.y + lastRequestBox.height <= saveBox.y + 1, 'Save bar must not cover the final field at maximum scroll');
    await form.evaluate(el => { el.scrollTop = 0; });
    await page.screenshot({ path: `${output}/order-${width}.png` });
    await form.locator('[name="manager_notes"]').fill('Незбережена нотатка');
    page.once('dialog', dialog => { assert.match(dialog.message(), /Спочатку збережіть/); return dialog.accept(); });
    await form.locator('[data-order-documents="invoice"]').click();
    assert.equal(new URL(page.url()).pathname, '/admin/');
    assert.equal(await form.locator('[name="manager_notes"]').inputValue(), 'Незбережена нотатка');
    await form.locator('[data-order-tab="market"]').click();
    await form.locator('.market-price-group').first().waitFor();
    await form.locator('[data-market-progress]').waitFor({ state: 'hidden' });
    assert.equal(orderSteps, 2);
    await form.locator('[data-market-filter-group="availability"][data-market-filter-value="in_stock"]').click();
    assert.equal(await form.locator('.market-price-group').count(), 1);
    assert.match(await form.locator('.market-price-group').innerText(), /2\s?000/);
    await form.locator('[data-copy-market-summary]').click();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    assert.match(copied, /2\s?000/);
    assert.doesNotMatch(copied, /99\s?000|6\s?000/);
    assert.equal(await form.locator('[data-order-save-bar]').isVisible(), true);
    await page.screenshot({ path: `${output}/market-${width}.png` });
    await checkOrderLayout();
    const colors = await form.locator('.market-trust-group > summary, .market-trust-group > h4').evaluateAll(nodes => nodes.map(node => getComputedStyle(node).backgroundColor));
    assert.equal(new Set(colors).size, 2, 'Visible trust groups must have distinct colors and labels');
    assert.equal(await form.locator('.market-trust-group--irrelevant, .market-chip--irrelevant, .market-offer--irrelevant').count(), 0);
    assert.doesNotMatch(await form.locator('.market-items').innerText(), /Несумісн|Фара ліва/);
    await form.locator('.market-trust-group--probable > summary').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${output}/market-groups-${width}.png` });
    await form.locator('.market-trust-group--exact .market-offer__feedback summary').first().click();
    await form.locator('.market-trust-group--exact [data-market-feedback-save]').first().click();
    await form.locator('.market-feedback-notice [data-market-feedback-undo]').waitFor();
    assert.equal(await form.locator('.market-offer--exact').count(), 2);
    assert.equal(await form.locator('.market-offer--irrelevant').count(), 0);
    await form.locator('[data-market-feedback-undo]').click();
    await page.waitForFunction(() => !document.querySelector('[data-market-feedback-undo]'));
    assert.equal(await form.locator('.market-offer--exact').count(), 3);
    await form.locator('[data-market-filter-group="partType"][data-market-filter-value="oem"]').click();
    assert.equal(await form.locator('.market-price-group').count(), 0);
    assert.equal(await form.locator('.market-offer').count(), 0);
    assert.match(await form.locator('.market-items').innerText(), /За цими фільтрами точних пропозицій немає/);
    assert.doesNotMatch(await form.locator('.market-items').innerText(), /Є лише схожі товари|Несумісн/);
    failMarket = true;
    await form.locator('.market-search-details > summary').click();
    await form.locator('[data-market-car]').fill('BYD Yuan Plus');
    await form.locator('[data-market-refresh]').click();
    await form.getByText(/Пошук перевищив ліміт ресурсів/).waitFor();
    assert.equal(marketPayload.car, 'BYD Yuan Plus');
    assert.doesNotMatch(await form.innerText(), /<!DOCTYPE|<html>|cf-wrapper/);
    const estimate = form.locator('[data-shipping-estimate-root]');
    await estimate.locator('[data-estimate-mode="air"]').click();
    await estimate.locator('[data-shipping-recommendation]').waitFor();
    assert.match(await estimate.locator('[data-shipping-recommendation]').innerText(), /Робочий орієнтир/);
    assert.match(await estimate.locator('[data-shipping-recommendation]').innerText(), /діапазон/i);
    assert.equal(await estimate.locator('[data-air-rate], [data-air-weight]').count(), 0);
    await estimate.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${output}/market-air-${width}.png` });
    await estimate.locator('[data-estimate-mode="sea"]').click();
    assert.equal(await estimate.locator('[data-air-total]').count(), 0);
    failMarket = false;
    page.once('dialog', (dialog) => dialog.dismiss());
    await page.locator('[data-close-order]').last().click();
    assert.equal(await page.locator('[data-order-detail-panel]').getAttribute('aria-hidden'), 'false');
    await form.locator('[data-order-tab="main"]').click();
    assert.equal(await form.locator('[name="manager_notes"]').inputValue(), 'Незбережена нотатка');
    await form.locator('[name="status"]').selectOption('accepted');
    assert.equal(await form.locator('[data-status-message]').isVisible(), true);
    await form.locator('[name="notify_customer"]').uncheck();
    page.once('dialog',dialog=>dialog.accept());
    await form.locator('[data-order-save-bar] button').click();
    await form.locator('[data-order-save-error]:not([hidden])').waitFor();
    assert.equal(await form.locator('[name="manager_notes"]').inputValue(), 'Незбережена нотатка');
    page.once('dialog',dialog=>dialog.accept());
    await form.locator('[data-order-save-bar] button').click();
    await page.waitForFunction(() => document.querySelector('[data-save-state]')?.textContent === 'Усі зміни збережено');
    assert.equal(saved.notify_customer, '0');
    assert.equal(saved.manager_notes, 'Незбережена нотатка');
    assert.equal(saved.customer_name, 'Тестовий клієнт');
    assert.equal(saved.request_text, 'Фара права. Уточнення менеджера.');
    assert.match(saved.next_action_at, /^2026-10-01/);
    await form.locator('[data-order-tab="payment"]').click();
    assert.equal(await form.locator('.supplier-payments__create').isVisible(), true);
    assert.equal(await form.locator('[data-create-supplier-payment]').isVisible(), true);
    assert.equal(await form.locator('[data-create-supplier-payment]').evaluate(el => Boolean(el.closest('details:not([open])'))), false);
    const createBox = await form.locator('.supplier-payments__create').boundingBox();
    const pastPaymentBox = await form.locator('.supplier-payment-card').boundingBox();
    assert.ok(createBox.y + createBox.height <= pastPaymentBox.y, 'Sending payment must precede payment history');
    assert.equal(await form.locator('.supplier-payment-card__edit').isVisible(), false);
    assert.match(await form.locator('.supplier-payment-card__main').innerText(), /9\s?133/);
    await form.locator('summary').filter({ hasText: 'Квитанції' }).click();
    assert.equal(await form.locator('.supplier-receipt-links a').count(), 2);
    await page.screenshot({ path: `${output}/payment-${width}.png` });
    await checkOrderLayout();
    await form.locator('.editor-band--finance').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${output}/finances-${width}.png` });
    await form.locator('[data-order-tab="delivery"]').click();
    await form.locator('[name="shipping_carrier_choice"]').selectOption('air-test');
    await form.locator('[name="shipping_mode"]').selectOption('air');
    await form.locator('[name="shipping_weight_kg"]').fill('40');
    await checkOrderLayout();
    await page.screenshot({ path: `${output}/order-delivery-${width}.png` });
    await form.locator('[data-order-save-bar] button').click();
    await page.waitForFunction(() => document.querySelector('[data-save-state]')?.textContent === 'Усі зміни збережено');
    assert.equal(Number(saved.shipping_weight_kg), 40);
    assert.equal(saved.shipping_mode, 'air');
    await form.locator('[data-order-tab="history"]').click();
    assert.equal(await form.locator('[data-order-save-bar]').isVisible(), false);
    await form.locator('[data-order-tab="suppliers"]').click();
    await checkOrderLayout();
    await page.screenshot({ path: `${output}/order-suppliers-${width}.png` });
    await form.locator('[data-open-supplier-payment]').click();
    assert.equal(await form.locator('[data-order-pane="payment"]').isVisible(), true);
    assert.equal(await form.locator('[data-supplier-payment-supplier]').evaluate(el => document.activeElement === el), true);
    const sendPayment = form.locator('[data-create-supplier-payment]');
    const paymentSupplier = form.locator('[data-supplier-payment-supplier]');
    const paymentAmount = form.locator('[data-supplier-payment-input="requested_amount"]');
    page.once('dialog', dialog => { assert.match(dialog.message(), /Оберіть постачальника/); return dialog.accept(); });
    await sendPayment.click();
    await paymentSupplier.selectOption('BYD');
    for (const invalid of ['', '0', '-1']) {
      await paymentAmount.fill(invalid);
      page.once('dialog', dialog => { assert.match(dialog.message(), /Вкажіть суму/); return dialog.accept(); });
      await sendPayment.click();
    }
    assert.equal(paymentAttempts.length, 0);
    await paymentSupplier.selectOption('__custom__');
    assert.equal(await form.locator('[data-supplier-payment-custom]').isVisible(), true);
    await form.locator('[data-supplier-payment-input="supplier_name_custom"]').fill('Тестовий постачальник');
    for (const supplier of ['Zeekr', 'Toyota', 'Buble', 'BYD']) {
      await paymentSupplier.selectOption(supplier);
      assert.equal(await form.locator('[data-supplier-payment-custom]').isVisible(), false);
    }
    await paymentAmount.fill('1234.56');
    await form.locator('[data-order-tab="main"]').click();
    await form.locator('[data-order-tab="payment"]').click();
    assert.equal(await paymentAmount.inputValue(), '1234.56');
    page.once('dialog', dialog => { assert.match(dialog.message(), /Тестова помилка Telegram/); return dialog.accept(); });
    await sendPayment.click();
    await page.waitForFunction(() => document.querySelector('[data-create-supplier-payment]')?.disabled === false);
    assert.equal(paymentAttempts.length, 1);
    assert.equal(await paymentAmount.inputValue(), '1234.56');
    assert.equal(await paymentSupplier.inputValue(), 'BYD');
    page.once('dialog', dialog => { assert.match(dialog.message(), /надіслано в Telegram/); return dialog.accept(); });
    await sendPayment.evaluate(el => { el.click(); el.click(); });
    await form.locator('[data-supplier-payment-card="pay-new"]').waitFor();
    assert.equal(paymentAttempts.length, 2, 'Double click must send only one request');
    assert.deepEqual(paymentAttempts[1], { supplier_name: 'BYD', requested_amount: '1234.56', requested_currency: 'CNY', notes: '' });
    assert.equal(await form.locator('[name="status"]').inputValue(), order.status);
    assert.equal(await form.locator('.supplier-payments__create').isVisible(), true);
    assert.equal(await paymentAmount.inputValue(), '', 'Successful send clears the payment fields');
    await page.screenshot({ path: `${output}/payment-sent-${width}.png` });
    supplierPayments = [];
    await page.goto(`${origin}/admin/`);
    await page.locator('[data-open-order="smoke-order"]').first().click();
    await form.locator('[data-order-tab="payment"]').click();
    assert.equal(await sendPayment.isVisible(), true);
    assert.equal(await form.locator('.supplier-payment-card').count(), 0);
    await page.screenshot({ path: `${output}/payment-first-${width}.png` });
    await form.locator('[data-order-tab="suppliers"]').click();
    await form.locator('[data-order-to-china]').click();
    const china = page.locator('[data-china-preorder-form]');
    await china.waitFor({ state: 'visible' });
    assert.equal(await china.locator('[name="order_id"]').inputValue(), order.id);
    assert.equal(await china.locator('[data-china-order-search]').getAttribute('readonly') !== null, true);
    assert.equal(await china.locator('input[type="file"]').count() > 0, true);
    await china.locator('[name="supplier_name"]').selectOption('BYD');
    await china.locator('input[type="file"]').setInputFiles({ name: 'test-part.png', mimeType: 'image/png', buffer: await readFile(path.join(root, 'assets/images/logo.png')) });
    await page.waitForFunction(() => document.querySelector('[data-china-photo-data]')?.value.startsWith('data:image/'));
    await china.locator('[type="submit"]').click();
    await page.locator('.china-hub button[type=submit]').click();
    await page.waitForFunction(() => document.querySelector('[data-china-preorder-form] a[href="https://example.test/supplier-access"]'));
    assert.match(supplierPayload.image_url, /^data:image\//);
    assert.equal(supplierPayload.supplier_name, 'BYD');
    assert.equal(supplierPayload.item_name, 'Фара права');
    assert.equal('customer_phone' in supplierPayload, false);
    await page.screenshot({ path: `${output}/supplier-${width}.png` });
    const overflow = await page.evaluate(() => ({ page: document.documentElement.scrollWidth > innerWidth + 1, panels: [...document.querySelectorAll('[aria-hidden="false"]')].filter((el) => el.getBoundingClientRect().width > 0 && el.scrollWidth > el.clientWidth + 2).map((el) => el.className) }));
    assert.deepEqual(overflow, { page: false, panels: [] });
    assert.equal(requests.some((request) => request.method !== 'GET' && !['/api/admin/supplier-hub','/api/admin/orders/smoke-order', '/api/admin/orders/smoke-order/supplier-requests', '/api/admin/orders/smoke-order/supplier-payments', '/api/admin/market-feedback', '/api/admin/orders/smoke-order/market-research'].includes(request.path)), false);
    await page.locator('[data-china-request-close]').last().click();
    await page.screenshot({ path: `${output}/china-list-${width}.png` });
    if(await page.locator('.ux-more').isVisible())await page.locator('.ux-more').click();
    await page.locator('.admin-tabs [data-admin-tab="analytics"]').click();
    assert.equal(await page.locator('[data-analytics-nav]').isVisible(), true);
    assert.equal(await page.locator('[data-google-ads-conversions]').isVisible(), false);
    await page.screenshot({ path: `${output}/analytics-${width}.png`, fullPage: true });
    await page.locator('[data-analytics-nav] [data-admin-tab="contacts"]').click();
    assert.equal(await page.locator('[data-admin-view="contacts"]').isVisible(), true);
    await page.screenshot({ path: `${output}/contacts-${width}.png`, fullPage: true });
    await page.locator('.admin-header [data-filter-menu-button]').click();
    await page.locator('.admin-header [data-admin-tab="delivery"]').click();
    assert.equal(await page.locator('[data-shipping-form]').isVisible(), false);
    await page.locator('[data-new-shipping-carrier]').click();
    assert.equal(await page.locator('[data-shipping-form]').isVisible(), true);
    await page.screenshot({ path: `${output}/shipping-settings-${width}.png`, fullPage: true });
    await page.locator('[data-close-shipping-form]').click();
    assert.equal(await page.locator('[data-shipping-form]').isVisible(), false);
    await page.locator('.admin-tabs [data-admin-tab="orders"]').click();
    await page.locator('[data-manual-order-toggle]').click();
    await page.screenshot({ path: `${output}/manual-order-${width}.png`, fullPage: true });
    await page.locator('[data-manual-order-toggle]').click();
    await page.locator('[data-market-lookup-open]').click();
    const lookup = page.locator('[data-market-lookup-panel]');
    await lookup.locator('[name="part_number"]').fill('13158405-00');
    await lookup.locator('[data-market-lookup-form] [type="submit"]').click();
    await lookup.locator('.market-item').waitFor();
    await lookup.locator('[data-market-progress]').waitFor({ state: 'hidden' });
    assert.equal(lookupSteps, 2);
    await lookup.locator('[data-market-filter-group="availability"][data-market-filter-value="in_stock"]').click();
    await lookup.locator('[data-market-filter-group="partType"][data-market-filter-value="all"]').click();
    assert.equal(await lookup.locator('.market-offer--exact').count(), 3);
    assert.doesNotMatch(await lookup.locator('.market-items').innerText(), /Несумісн|Фара ліва/);
    await lookup.locator('.market-offer--exact .market-offer__feedback summary').first().click();
    await lookup.locator('[data-market-feedback-save]').first().click();
    await lookup.locator('.market-feedback-notice [data-market-feedback-undo]').waitFor();
    assert.equal(await lookup.locator('.market-offer--exact').count(), 2);
    await lookup.locator('[data-market-feedback-undo]').click();
    await lookup.locator('.market-feedback-notice').waitFor({ state: 'detached' });
    assert.equal(await lookup.locator('.market-offer--exact').count(), 3);
    assert.equal(await lookup.locator('.market-trust-group--irrelevant, .market-chip--irrelevant, .market-offer--irrelevant').count(), 0);
    await page.screenshot({ path: `${output}/market-lookup-${width}.png` });
    order.car = '';
    order.item_name = 'Передні праві двері і переднє праве крило';
    market.summary.items = [{ key: 'door', label: 'Передні праві двері', car: '', part_numbers: [] }, { key: 'fender', label: 'Переднє праве крило', car: '', part_numbers: [] }];
    market.can_search = false;
    await page.goto(`${origin}/admin/`);
    await page.locator('[data-open-order="smoke-order"]').first().click();
    await form.locator('[data-order-tab="market"]').click();
    await form.locator('.market-item').first().waitFor();
    assert.equal(await form.locator('.market-offer').count(), 0);
    assert.equal(await form.locator('[data-market-car]').isVisible(), true);
    assert.equal(await form.locator('[data-market-car]').inputValue(), '');
    assert.match(await form.locator('.market-items').innerText(), /Уточніть модель авто або артикул/);
    await page.screenshot({ path: `${output}/market-identity-${width}.png` });
    const identityOverflow = await form.locator('.market-search').evaluate(el => el.scrollWidth > el.clientWidth + 1);
    assert.equal(identityOverflow, false);
    order.car = 'ZEEKR';
    order.item_name = 'Бампер передній';
    const brandItem = { key: 'bumper', label: 'Бампер передній', car: 'ZEEKR', part_numbers: [] };
    market.summary.items = [brandItem];
    market.summary.vehicle_lookup = { status: 'not_configured' };
    market.offers = [{ ...offers[0], item_key: 'bumper', title: 'Бампер передній ZEEKR 001', part_number: '', match_type: 'probable', match_reason: 'Модель авто не підтверджено' }];
    market.can_search = true;
    await page.goto(`${origin}/admin/`);
    await page.locator('[data-open-order="smoke-order"]').first().click();
    await form.locator('[data-order-tab="market"]').click();
    await form.locator('[data-market-vehicle]').waitFor();
    assert.match(await form.locator('[data-market-vehicle]').innerText(), /ще не підключено/);
    assert.equal(await form.locator('.market-offer--probable').count(), 1);
    assert.equal(await form.locator('.market-price-group, .market-offer--exact').count(), 0);
    await page.screenshot({ path: `${output}/market-vin-inactive-${width}.png` });
    market.summary.vehicle_lookup = { status: 'resolved', source: '17VIN', car: 'ZEEKR 001 2024' };
    market.summary.items = [{ ...brandItem, car: 'ZEEKR 001 2024' }];
    await page.goto(`${origin}/admin/`);
    await page.locator('[data-open-order="smoke-order"]').first().click();
    await form.locator('[data-order-tab="market"]').click();
    await form.locator('[data-market-vehicle]').waitFor();
    assert.match(await form.locator('[data-market-vehicle]').innerText(), /Авто за VIN: ZEEKR 001 2024/);
    assert.equal(await form.locator('.market-search-details').evaluate(el => el.open), false);
    assert.equal(await form.locator('[data-market-research-root]').evaluate(el => el.scrollWidth > el.clientWidth + 1), false);
    await page.screenshot({ path: `${output}/market-vin-resolved-${width}.png` });
    await page.goto(`${origin}/admin/`);
    await page.locator('[data-market-lookup-open]').click();
    await lookup.locator('[name="vin"]').fill('LTEST0000R0000001');
    await lookup.locator('[name="query"]').fill('Бампер передній');
    await lookup.locator('[data-market-lookup-form] [type="submit"]').click();
    await lookup.locator('[data-market-vehicle]').waitFor();
    assert.match(await lookup.locator('[data-market-vehicle]').innerText(), /ZEEKR 001 2024/);
    await page.goto(`${origin}/admin/shipping-pricelist/`);
    await page.locator('[data-profile] option').first().waitFor({ state: 'attached' });
    const calculatorBox = await page.locator('[data-shipping-calculator]').boundingBox();
    assert.ok(calculatorBox.y < 550, 'Calculator must come before methodology');
    assert.equal(await page.locator('.shipping-source-card').isVisible(), false);
    await page.screenshot({ path: `${output}/shipping-calculator-${width}.png` });
    await page.locator('[data-freight-mode="air"]').click();
    await page.locator('[data-request]').fill('Фара права');
    await page.locator('[data-shipping-recommendation]').waitFor();
    assert.equal(await page.locator('[data-air-advanced]').evaluate(el => el.open), false);
    await page.screenshot({ path: `${output}/air-guide-${width}.png`, fullPage: true });
    await page.locator('[data-air-advanced] > summary').click();
    await page.locator('[data-air-weight]').fill('20');
    assert.match(await page.locator('[data-air-total]').innerText(), /339/);
    await page.locator('[data-air-weight]').press('Tab');
    assert.match(await page.locator('[data-air-total]').innerText(), /339/);
    assert.equal(await page.locator('[data-shipping-calculator]').isVisible(), true);
    await page.locator('[data-air-weight]').fill('40.5');
    await page.locator('[data-air-weight]').press('Tab');
    assert.match(await page.locator('[data-air-total]').innerText(), /457,65/);
    const airOverflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    assert.equal(airOverflow, false);
    await page.screenshot({ path: `${output}/air-calculator-${width}.png`, fullPage: true });
    await page.locator('[data-freight-mode="sea"]').click();
    assert.equal(await page.locator('[data-shipping-calculator]').isVisible(), true);
    await context.close();
    console.log(`PASS ${width}px: navigation, market filters/copy, dirty guard, failed/successful save, payments, supplier link, overflow`);
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); await new Promise((resolve) => server.close(resolve)); }
