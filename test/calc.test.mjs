import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as c from '../public/calc.js';
import { tidy } from '../bnm.js';

// Made-up rates with easy numbers.
const go = (amount, code, unit, rate, givesRinggit) => c.convert({ amount, code, unit, rate, givesRinggit });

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
test('Selling when the customer gives ringgit, Buying when they give foreign', () => {
  assert.deepEqual([c.sideFor(true), c.sideFor(false)], ['sell', 'buy']);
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
  assert.deepEqual([c.liveRate(d, 'GBP'), c.liveRate(null, 'USD'), c.liveRate(d, 'USD', 1, 4.7), c.liveRate(d, 'USD', 1, 4.3)], [null, null, null, 4.2]);
});
test('every saved Bank Negara row is in order', async () => {
  const { sessions } = JSON.parse(await readFile(new URL('../public/data/latest.json', import.meta.url), 'utf8'));
  for (const s of Object.values(sessions)) for (const [code, row] of Object.entries(s.rates)) { const r = c.fromBnm(row); assert.ok(r.buy <= r.mid && r.mid <= r.sell, code); }
});
