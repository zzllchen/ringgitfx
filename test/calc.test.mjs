import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as c from '../public/calc.js';
import { tidy } from '../bnm.js';

// Made-up rates with easy numbers.
const go = (amount, code, unit, rate, givesRinggit) => c.convert({ amount, gets: givesRinggit ? code : 'MYR', unit, rate, divide: givesRinggit });

test('customer gives ringgit', () => {
  assert.equal(go(100000, 'USD', 1, 4.2, true), 23809.52);
  assert.equal(go(630, 'CNY', 100, 63, true), 1000);
  assert.equal(go(1000, 'JPY', 100, 2.6, true), 38462); // yen has no cents
});
test('customer gives foreign', () => {
  assert.equal(go(1000, 'USD', 1, 4.1, false), 4100);
  assert.equal(go(1000000, 'IDR', 100, 0.022, false), 220);
});
test('a better rate gives the customer more, either way round', () => {
  assert.ok(go(100000, 'USD', 1, 4.18, true) > go(100000, 'USD', 1, 4.2, true));
  assert.ok(go(100000, 'USD', 1, 4.12, false) > go(100000, 'USD', 1, 4.1, false));
});
test('nothing to work out', () => {
  assert.equal(go(null, 'USD', 1, 4.2, true), null);
  assert.equal(go(100, 'USD', 1, null, true), null);
  assert.equal(go(100, 'USD', undefined, 4.2, true), null);
  assert.equal(go(0, 'USD', 1, 4.2, true), 0);
});
test('pairs are quoted the way the market does it, either way round', () => {
  const name = (a, b) => { const p = c.pairOf(a, b); return `${p.one}/${p.other}${p.divide ? ' divide' : ''}`; };
  assert.deepEqual([name('MYR', 'USD'), name('USD', 'MYR'), name('SGD', 'USD'), name('USD', 'SGD'), name('EUR', 'USD'), name('JPY', 'AUD')], ['USD/MYR divide', 'USD/MYR', 'USD/SGD divide', 'USD/SGD', 'EUR/USD', 'AUD/JPY divide']);
});
test('two foreign currencies go through ringgit: buying for one, selling for the other', () => {
  const usd = { unit: 1, buy: 4.1, mid: 4.15, sell: 4.2 }, sgd = { unit: 1, buy: 3, mid: 3.1, sell: 3.2 }, jpy = { unit: 100, buy: 2.5, mid: 2.6, sell: 2.7 };
  assert.equal(c.crossBank(usd, sgd, true), 1.4); // gives SGD, gets USD: 4.2 / 3
  assert.equal(c.crossBank(usd, sgd, false), 1.2813); // gives USD, gets SGD: 4.1 / 3.2
  assert.equal(c.crossBank(usd, jpy, false), 151.8519);
  assert.equal(c.crossBank(usd, null, false), null);
  assert.equal(c.convert({ amount: 1400, gets: 'USD', unit: 1, rate: 1.4, divide: true }), 1000);
  assert.equal(c.convert({ amount: 100, gets: 'JPY', unit: 1, rate: 151.8519, divide: false }), 15185);
});
test('rounding has no binary noise', () => {
  assert.deepEqual([c.round(1.005), c.round(8.345), c.round(1.255), c.round(-1.005)], [1.01, 8.35, 1.26, -1.01]);
});
test('reading typed amounts', () => {
  assert.deepEqual(['1,250.50', 'RM 1 250', '100k', '1.5m', '.5'].map(c.parseAmount), [1250.5, 1250, 100000, 1500000, 0.5]);
  assert.deepEqual(['', 'abc', '1.2.3', '-5'].map(c.parseAmount), [null, null, null, null]);
});
test('+ and - steps, and the typing check', () => {
  assert.deepEqual([4.185, 0.6239, 12.25, 0.0227].map(r => c.stepOf(r)), [0.001, 0.0001, 0.01, 0.00001]);
  assert.deepEqual([4.185, 62.26, 0.0227].flatMap(r => [c.stepOf(r, 'small'), c.stepOf(r, 'big')]), [0.0001, 0.005, 0.001, 0.05, 0.000001, 0.00005]);
  assert.deepEqual([c.looksWrong(4.15, 4.185), c.looksWrong(41.5, 4.185), c.looksWrong(0.415, 4.185)], [false, true, true]);
});
test('newest release: date first, then time of day', () => {
  const s = (date) => ({ date, rates: {} });
  assert.equal(c.newest({ '0900': s('2026-01-02'), 1200: s('2026-01-02'), 1700: s('2026-01-01') }).key, '1200');
  assert.equal(c.newest({ '0900': s('2026-01-02'), 1200: s('2026-01-01'), 1700: s('2026-01-01') }).key, '0900');
  assert.equal(c.newest(null), null);
});
test('Bank Negara answers are tidied', () => {
  const row = (currency_code, unit, b, m, s) => ({ currency_code, unit, rate: { date: '2026-01-02', buying_rate: b, middle_rate: m, selling_rate: s } });
  assert.deepEqual(tidy({ data: [row('USD', 1, 4.1, 4.15, 4.2), row('EUR', 1, 5, null, 5.2), row('SDR', 1, 5, 5, 5), row('XXX', 1, null, 1, 1)] }), { date: '2026-01-02', updated: null, rates: { USD: [1, 4.1, 4.15, 4.2], EUR: [1, 5, null, 5.2] } });
  assert.equal(tidy({ data: [] }), null);
  assert.equal(c.fromBnm([1, 5, null, 5.2]).mid, 5.1);
  assert.deepEqual(c.fromBnm([1, 0.61, 0.62, 0.63], 100), { unit: 100, buy: 61, mid: 62, sell: 63 });
});
test('live rates cross through the dollar', () => {
  const d = { USD: '1', MYR: '4.2', EUR: '0.8', JPY: '160', IDR: '16800' };
  assert.deepEqual([c.liveRate(d, 'USD'), c.liveRate(d, 'EUR'), c.liveRate(d, 'JPY', 100), c.liveRate(d, 'IDR', 100)], [4.2, 5.25, 2.625, 0.025]);
  assert.deepEqual([c.crossLive(d, 'EUR', 'USD'), c.crossLive(d, 'USD', 'JPY'), c.crossLive(d, 'EUR', 'IDR'), c.crossLive(d, 'GBP', 'USD')], [1.25, 160, 21000, null]);
  assert.deepEqual([0.0227, 0.66, 4.1755, 161.43, 1839.2, 18392].map(c.liveDecimals), [6, 4, 4, 4, 3, 2]);
  assert.deepEqual([c.liveRate(d, 'GBP'), c.liveRate(null, 'USD'), c.liveRate(d, 'USD', 1, 4.7), c.liveRate(d, 'USD', 1, 4.3)], [null, null, null, 4.2]);
});
test('every saved Bank Negara row is in order', async () => {
  const { sessions } = JSON.parse(await readFile(new URL('../public/data/latest.json', import.meta.url), 'utf8'));
  for (const s of Object.values(sessions)) for (const [code, row] of Object.entries(s.rates)) { const r = c.fromBnm(row); assert.ok(r.buy <= r.mid && r.mid <= r.sell, code); }
});

test('the middle rate fills itself in, sitting where it did before', () => {
  assert.equal(c.middleOf(2, 3), 2.5);
  assert.equal(c.middleOf(2.61, 2.7), 2.655);
  assert.equal(c.middleOf(2.6011, 2.6912), 2.6462);
  assert.equal(c.middleOf(4.1, 4.2, [4, 4.05, 4.1]), 4.15);
  assert.equal(c.middleOf(60.2, 62.2, [60, 60.9, 62]), 61.1); // not halfway the day before either
  assert.equal(c.middleOf(0.0221, 0.0235, [0.022, 0.0227, 0.0234]), 0.0228);
  assert.equal(c.middleOf(50.1, 52.1, [50.3, 51.27, 52.3]), 51.07); // short figures still give a full middle
  assert.equal(c.middleOf(0.0221, 0.0235, [0.0221, 0.0228, 0.0234]), 0.0228); // a rounded halfway is still halfway
  assert.equal(c.middleOf(4.1, 4.2, [4.1, 4.16, 4.2]), 4.16); // unchanged
  assert.equal(c.middleOf(2, 3, [5, 9, 6]), 2.5); // nonsense before: halfway
});
