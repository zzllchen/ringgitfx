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

/** Turn a Bank Negara row [unit, buy, middle|null, sell] into a rate, shown per `unit`. */
export function fromBnm(row, unit = row?.[0]) {
  if (!row) return null;
  const per = n => round(n * unit / row[0], 6);
  return { unit, buy: per(row[1]), mid: per(row[2] ?? (row[1] + row[3]) / 2), sell: per(row[3]) };
}

/** Customer gives ringgit: the bank sells foreign, so Selling. Customer gives foreign: the bank buys it, so Buying. */
export const sideFor = givesRinggit => (givesRinggit ? 'sell' : 'buy');

/** What the customer gets, rounded once at the end. */
export function convert({ amount, code, unit, rate, givesRinggit }) {
  if (amount == null || !(amount >= 0) || !isRate(rate) || !isRate(unit)) return null;
  return givesRinggit ? round(amount * unit / rate, decimalsOf(code)) : round(amount * rate / unit, 2);
}

/** One press of + or -: 4.1850 moves by 0.001, 0.6239 by 0.0001. Small is a tenth of that, big is five times. */
export const stepOf = (rate, size = 'normal') => round(10 ** (Math.floor(Math.log10(rate)) - 3) * { small: 0.1, normal: 1, big: 5 }[size], 6);

/** A typed rate more than 5% away from Bank Negara is probably a typing mistake. */
export const looksWrong = (rate, bank) => Math.abs(rate / bank - 1) > 0.05;

/** Decimals shown for a live rate. Very small ones (rupiah, dong) need more to show any movement. */
export const liveDecimals = rate => (rate < 0.1 ? 6 : 4);

/** Live ringgit for `unit` of a currency, from rates per US dollar. Rounded to what is shown, so a calculator agrees. */
export function liveRate(perDollar, code, unit = 1, bankMiddle = null) {
  const r = unit * perDollar?.MYR / perDollar?.[code];
  if (!isRate(r) || (bankMiddle && Math.abs(r / bankMiddle - 1) > 0.1)) return null; // over 10% away from Bank Negara: bad data
  return round(r, liveDecimals(r));
}
