// Pure exchange maths, tested in test/calc.test.mjs.
// A rate is { unit, buy, mid, sell }: ringgit for `unit` of the foreign currency, seen from the bank's side.
const NO_CENTS = new Set(['JPY', 'KRW', 'IDR', 'VND']);
export const decimalsOf = code => (NO_CENTS.has(code) ? 0 : 2);
export const isRate = n => typeof n === 'number' && Number.isFinite(n) && n > 0;

/** Round half up, without binary noise (1.005 -> 1.01). */
export function round(n, d = 2) {
  if (!Number.isFinite(n)) return NaN;
  const p = 10 ** d, x = Math.abs(n) * p;
  return (Math.sign(n) * Math.round(Number(x.toPrecision(15)))) / p || 0;
}

/** Read what a person types: "1,250.50", "RM 1 250", "100k", "1.5m". Empty or unreadable gives null. */
export function parseAmount(text) {
  const t = String(text ?? '').trim().toLowerCase().replace(/^(rm|myr)/, '').replace(/[\s,_]/g, '');
  const m = /^(\d+\.?\d*|\.\d+)([km])?$/.exec(t);
  if (!m) return null;
  const n = round(Number(m[1]) * ({ k: 1e3, m: 1e6 }[m[2]] ?? 1), 6);
  return n <= 1e13 ? n : null;
}

/** The newest release: latest date first, then the later time of day. */
export function newest(sessions) {
  let best = null;
  for (const key of ['0900', '1200', '1700']) { const s = sessions?.[key]; if (s && (!best || s.date >= best.date)) best = { key, ...s }; }
  return best;
}

/** Turn a Bank Negara row [unit, buy, middle|null, sell] into a rate. */
export const fromBnm = row => (row ? { unit: row[0], buy: row[1], mid: row[2] ?? round((row[1] + row[3]) / 2, 6), sell: row[3] } : null);

/** Customer gives ringgit: the bank sells foreign, so Selling. Customer gives foreign: the bank buys it, so Buying. */
export const sideFor = givesRinggit => (givesRinggit ? 'sell' : 'buy');

/** What the customer gets, rounded once at the end. */
export function convert({ amount, code, unit, rate, givesRinggit }) {
  if (amount == null || !(amount >= 0) || !isRate(rate) || !isRate(unit)) return null;
  return givesRinggit ? round(amount * unit / rate, decimalsOf(code)) : round(amount * rate / unit, 2);
}

/** One press of + or -: 4.1850 moves by 0.001, 0.6239 by 0.0001. */
export const stepOf = rate => 10 ** (Math.floor(Math.log10(rate)) - 3);

/** A typed rate more than 5% away from Bank Negara is probably a typing mistake. */
export const looksWrong = (rate, bank) => Math.abs(rate / bank - 1) > 0.05;
