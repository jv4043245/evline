import test from 'node:test';
import assert from 'node:assert/strict';
import {cashSell} from '../functions/_lib/cash-rates.js';

const now=new Date('2026-12-25T12:00:00Z');
const html=`<h2>НБУ</h2><table><tr><td>CNY</td><td>6,00</td></tr></table>
<h2>Средний курс юаня в обменных пунктах </h2>
Обновлено 25.12.2026, 13:00
<table><tr><th>Покупка</th><th>Продажа</th></tr>
<tr><td><a>CNY</a></td><td><div type="exchanger">6,65</div></td>
<td><div type="exchanger">7,00</div></td></tr></table>`;
test('Only cash sell rates qualify, with the exchange time',()=>{
  assert.deepEqual(cashSell(html,'CNY',now),{rate:7,date:'25.12.2026',time:'13:00'});
  assert.throws(()=>cashSell(html,'USD',now));
  for(const invalid of [html.replace('25.12','21.12'),html.replace('7,00','6,40'),html.replace('в обменных пунктах','в банках')]){
    assert.throws(()=>cashSell(invalid,'CNY',now));
  }
});

import {prepareCash,pair,chatPrices} from '../supplier/prices.js';
test('Both portals show yuan first and distinguish the booked currency',async()=>{
  assert.equal(pair(120),'¥ 120.00');
  assert.equal(chatPrices('120元'),'120元');
  await prepareCash(async()=>({cny:{rate:6,date:'25.12.2026'},usd:{rate:40,date:'25.12.2026'}}));
  assert.equal(pair(120),'¥ 120.00 / ≈$18.00');
  assert.equal(pair(18,'USD'),'≈¥ 120.00 / $18.00');
  assert.equal(pair(720,'UAH'),'≈¥ 120.00 / ≈$18.00 · 720.00 ₴');
  assert.equal(pair(130.50),'¥ 130.50 / ≈$19.58');
});

test('Chat equivalents in either direction without changing IDs or doubling amounts',async()=>{
  await prepareCash(async()=>({cny:{rate:6},usd:{rate:40}}));
  for(const [raw,want] of [
    ['车门120元，运费15美元','车门120元 (≈$18.00)，运费15美元 (≈¥100.00)'],
    ['￥１００元 / 件','￥１００元 (≈$15.00) / 件'],
    ['USD 15.00, ¥100','USD 15.00 (≈¥100.00), ¥100 (≈$15.00)'],
    ['1 250,50 юаней, 3 шт.','1 250,50 юаней (≈$187.58), 3 шт.'],
    ['1,200.00 RMB','1,200.00 RMB (≈$180.00)'],
    ['30美金','30美金 (≈¥200.00)'],
    ['150$','150$ (≈¥1000.00)'],
    ['5 долларов США','5 долларов США (≈¥33.33)'],
    ['300 CNY','300 CNY (≈$45.00)'],
    ['人民币80','人民币80 (≈$12.00)']
  ]){
    assert.equal(chatPrices(raw),want);
    assert.equal(chatPrices(want),want);
  }
  for(const keep of ['¥ 120.00 / ≈$18.00','120元 / $18','BYD 元UP 2025 123456789','VIN: LC0CE4DC7S4391370','200日元 / HK$100','https://example.org/$120','SR-1108 • 2 шт.','USDT 123','100 USD/15 CNY']){
    assert.equal(chatPrices(keep),keep);
  }
  assert.equal(chatPrices('Цена 100','100元'),'Цена 100\n100元 (≈$15.00)');
  assert.equal(chatPrices('100 юаней','100元'),'100 юаней (≈$15.00)');
});
