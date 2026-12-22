import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as c from '../calc.js';

// Made-up rates with easy numbers.
const rates = {
  USD: { unit: 1, buy: 4.1, mid: 4.15, sell: 4.2 },
  CNY: { unit: 100, buy: 61, mid: 62, sell: 63 },
  JPY: { unit: 100, buy: 2.5, mid: 2.55, sell: 2.6 },
  IDR: { unit: 100, buy: 0.022, mid: 0.0225, sell: 0.023 },
};
const d = o => c.deal({ rates, ...o });

test('customer sells foreign: the bank uses Buying', () => {
  assert.equal(d({ from: 'USD', to: 'MYR', amount: 1000 }).get, 4100);
  assert.equal(d({ from: 'CNY', to: 'MYR', amount: 5000 }).get, 3050);
  assert.equal(d({ from: 'IDR', to: 'MYR', amount: 1000000 }).get, 220);
});
test('customer buys foreign: the bank uses Selling', () => {
  assert.equal(d({ from: 'MYR', to: 'USD', amount: 4200 }).get, 1000);
  assert.equal(d({ from: 'MYR', to: 'CNY', amount: 630 }).get, 1000);
  assert.equal(d({ from: 'MYR', to: 'JPY', amount: 1000 }).get, 38462);
});
test('typing the amount wanted works backwards', () => {
  assert.equal(d({ from: 'MYR', to: 'USD', amount: 1000, typed: 'get' }).give, 4200);
  assert.equal(d({ from: 'USD', to: 'MYR', amount: 4100, typed: 'get' }).give, 1000);
});
test('two foreign currencies go through ringgit: Buying then Selling', () => {
  const r = d({ from: 'USD', to: 'CNY', amount: 1000 });
  assert.equal(r.get, 6507.94); // 1000 x 4.1 = 4100.00; / 0.63
  assert.equal(r.ringgit, 4100);
  assert.deepEqual(r.legs.map(l => l.side), ['buy', 'sell']);
});
test('margin against the middle rate', () => {
  assert.equal(d({ from: 'USD', to: 'MYR', amount: 1000 }).margin, 50);
  assert.equal(d({ from: 'MYR', to: 'USD', amount: 4200 }).margin, 50);
  assert.equal(d({ from: 'USD', to: 'MYR', amount: 1000, basis: 'middle' }).margin, 0);
});
test('special rate, fee and 5 sen rounding', () => {
  assert.equal(d({ from: 'USD', to: 'MYR', amount: 1000, special: { buy: 4.12 } }).get, 4120);
  assert.equal(d({ from: 'USD', to: 'MYR', amount: 1000, fee: 10 }).receives, 4090);
  assert.equal(d({ from: 'MYR', to: 'USD', amount: 4200, fee: 10 }).pays, 4210);
  assert.equal(d({ from: 'USD', to: 'CNY', amount: 1000, fee: 10 }).feeSeparate, true);
  assert.equal(d({ from: 'USD', to: 'MYR', amount: 33.04, cash: true }).get, 135.45); // 135.464
  assert.deepEqual([1.02, 1.03, 1.07, 1.08, 2.675].map(c.roundCash), [1, 1.05, 1.05, 1.1, 2.7]);
});
test('rounding has no binary noise', () => {
  assert.deepEqual([c.round(1.005), c.round(8.345), c.round(1.255), c.round(-1.005)], [1.01, 8.35, 1.26, -1.01]);
});
test('reading typed amounts', () => {
  assert.deepEqual(['1,250.50', 'RM 1 250', '10k', '1.5m', '.5'].map(c.parseAmount), [1250.5, 1250, 10000, 1500000, 0.5]);
  assert.deepEqual(['', 'abc', '1.2.3', '-5'].map(c.parseAmount), [null, null, null, null]);
});
test('own rates follow Bank Negara with a margin', () => {
  const bnm = { unit: 1, buy: 4.182, mid: 4.1835, sell: 4.185 };
  assert.deepEqual(c.ownRate({ mode: 'auto', type: 'amount', buy: 0.05, sell: 0.05 }, bnm), { unit: 1, buy: 4.1335, sell: 4.2335, mid: 4.1835 });
  assert.deepEqual(c.ownRate({ mode: 'auto', type: 'percent', buy: 1, sell: 2 }, bnm), { unit: 1, buy: 4.1417, sell: 4.2672, mid: 4.1835 });
  assert.equal(c.ownRate({ mode: 'fixed', unit: 1, buy: 4, sell: null }, bnm), null);
});
test('warnings', () => {
  const bnm = { unit: 1, buy: 4.182, mid: 4.1835, sell: 4.185 };
  assert.equal(c.checkRate({ unit: 1, buy: 4.13, mid: 4.18, sell: 4.24 }, bnm), null);
  assert.equal(c.checkRate({ unit: 1, buy: 4.3, mid: 4.25, sell: 4.2 }, bnm).level, 'bad');
  assert.match(c.checkRate({ unit: 1, buy: 41.3, mid: 41.8, sell: 42.4 }, bnm).text, /unit/);
  assert.match(c.checkRate({ unit: 1, buy: 4.19, mid: 4.2, sell: 4.24 }, bnm).text, /above the Bank Negara middle/);
});
test('pasting a rate sheet', () => {
  const r = c.parsePasted('USD 4.1 4.15 4.2\nChina\tCNY\tMYR\t61.25\t62.25\t63.25\nEUR 4.42 4.51\nhello', ['USD', 'CNY', 'EUR']);
  assert.deepEqual(r.found, [{ code: 'USD', buy: 4.1, mid: 4.15, sell: 4.2 }, { code: 'CNY', buy: 61.25, mid: 62.25, sell: 63.25 }, { code: 'EUR', buy: 4.42, mid: null, sell: 4.51 }]);
  assert.deepEqual(r.skipped, ['hello']);
});
test('every live Bank Negara row converts cleanly', async () => {
  const { sessions } = JSON.parse(await readFile(new URL('../data/latest.json', import.meta.url), 'utf8'));
  for (const s of Object.values(sessions)) for (const [code, row] of Object.entries(s.rates)) {
    const r = c.fromBnm(row);
    assert.ok(r.buy <= r.mid && r.mid <= r.sell, code);
    const back = c.deal({ from: code, to: 'MYR', amount: 1e6, rates: { [code]: r } });
    assert.ok(Math.abs(back.get - 1e6 * row[1] / row[0]) < 0.011, code);
  }
});
