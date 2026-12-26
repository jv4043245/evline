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

import {prepareCash,pair} from '../supplier/prices.js';
test('Both portals show yuan first and distinguish the booked currency',async()=>{
  assert.equal(pair(120),'¥ 120.00');
  await prepareCash(async()=>({cny:{rate:6,date:'25.12.2026'},usd:{rate:40,date:'25.12.2026'}}));
  assert.equal(pair(120),'¥ 120.00 / ≈$18.00');
  assert.equal(pair(18,'USD'),'≈¥ 120.00 / $18.00');
  assert.equal(pair(720,'UAH'),'≈¥ 120.00 / ≈$18.00 · 720.00 ₴');
  assert.equal(pair(130.50),'¥ 130.50 / ≈$19.58');
});
