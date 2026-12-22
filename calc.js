// Pure exchange maths. No page code here, so it can be tested on its own (test/calc.test.mjs).
// A rate is { unit, buy, mid, sell }: ringgit for `unit` of the foreign currency.
// "buy" and "sell" are always from the bank's side of the counter.

export const HOME = 'MYR';
const HOME_RATE = { unit: 1, buy: 1, mid: 1, sell: 1 };
const NO_CENTS = new Set(['JPY', 'KRW', 'IDR', 'VND']);
export const decimalsOf = code => (NO_CENTS.has(code) ? 0 : 2);

export const isRate = n => typeof n === 'number' && Number.isFinite(n) && n > 0;

/** Round half up, without binary noise (1.005 -> 1.01). */
export function round(n, d = 2) {
  if (!Number.isFinite(n)) return NaN;
  const p = 10 ** d, x = Math.abs(n) * p;
  return (Math.sign(n) * Math.round(Number(x.toPrecision(15)))) / p || 0;
}
/** Malaysian cash rounding to the nearest 5 sen. */
export const roundCash = n => round(Math.round(Number((Math.abs(n) * 20).toPrecision(15))) / 20 * Math.sign(n), 2) || 0;

/** Read what a person types: "1,250.50", "RM 1 250", "10k", "1.5m". Empty or unreadable gives null. */
export function parseAmount(text) {
  const t = String(text ?? '').trim().toLowerCase().replace(/^(rm|myr)/, '').replace(/[\s,_]/g, '');
  const m = /^(\d+\.?\d*|\.\d+)([km])?$/.exec(t);
  if (!m) return null;
  const n = Number(m[1]) * ({ k: 1e3, m: 1e6 }[m[2]] ?? 1);
  return n <= 1e13 ? n : null;
}

/** Turn a BNM row [unit, buy, mid|null, sell] into a rate shown per `unit`. */
export function fromBnm(row, unit = row?.[0]) {
  if (!row) return null;
  const k = unit / row[0], f = n => round(n * k, 6);
  return { unit, buy: f(row[1]), mid: f(row[2] ?? (row[1] + row[3]) / 2), sell: f(row[3]) };
}

/**
 * The bank's own rate for one currency.
 * rule: { mode: 'auto', type: 'amount' | 'percent', buy, sell, dp }   follows the BNM middle rate, less / plus a margin
 *       { mode: 'fixed', buy, mid|null, sell }                         typed by hand
 */
export function ownRate(rule, bnm) {
  if (!rule) return null;
  if (rule.mode === 'fixed') {
    if (!isRate(rule.buy) || !isRate(rule.sell)) return null;
    return { unit: rule.unit, buy: rule.buy, sell: rule.sell, mid: isRate(rule.mid) ? rule.mid : round((rule.buy + rule.sell) / 2, 6) };
  }
  if (!bnm || !Number.isFinite(rule.buy) || !Number.isFinite(rule.sell)) return null;
  const gap = m => (rule.type === 'percent' ? bnm.mid * m / 100 : m), dp = rule.dp ?? 4;
  const buy = round(bnm.mid - gap(rule.buy), dp), sell = round(bnm.mid + gap(rule.sell), dp);
  return buy > 0 && sell > 0 ? { unit: bnm.unit, buy, sell, mid: round(bnm.mid, Math.max(dp, 4)) } : null;
}

/**
 * Work out a deal. The customer gives `from` and receives `to`.
 *   foreign -> RM       the bank buys:  uses Buying
 *   RM -> foreign       the bank sells: uses Selling
 *   foreign -> foreign  goes through ringgit: Buying on the first, Selling on the second
 * `typed` says which box holds `amount`: 'give' or 'get'. `special` can replace the board rate on a leg.
 */
export function deal({ from, to, amount, typed = 'give', rates, basis = 'board', special = {}, fee = 0, cash = false }) {
  const rateOf = c => (c === HOME ? HOME_RATE : rates[c]);
  const a = rateOf(from), b = rateOf(to);
  if (!a || !b || from === to || amount == null || !(amount >= 0)) return null;
  const pick = (r, side) => (basis === 'middle' ? r.mid : r[side]);
  const legs = [];
  let inRate = 1, outRate = 1;
  if (from !== HOME) {
    const board = pick(a, 'buy'), used = isRate(special.buy) ? special.buy : board;
    legs.push({ side: 'buy', code: from, unit: a.unit, board, used, mid: a.mid }); inRate = used / a.unit;
  }
  if (to !== HOME) {
    const board = pick(b, 'sell'), used = isRate(special.sell) ? special.sell : board;
    legs.push({ side: 'sell', code: to, unit: b.unit, board, used, mid: b.mid }); outRate = used / b.unit;
  }
  if (!isRate(inRate) || !isRate(outRate)) return null;
  const tidy = (n, code) => (code === HOME && cash ? roundCash(n) : round(n, decimalsOf(code)));
  const give = typed === 'give' ? amount : tidy(amount * outRate / inRate, from);
  const get = typed === 'get' ? amount : tidy(amount * inRate / outRate, to);
  const ringgit = round(typed === 'give' ? give * inRate : get * outRate, 2);
  // What the bank keeps against the middle rate, before any fee.
  const margin = round(give * (from === HOME ? 1 : a.mid / a.unit) - get * (to === HOME ? 1 : b.mid / b.unit), 2);
  fee = fee > 0 ? fee : 0;
  // A fee is always in ringgit: added when the customer pays ringgit, taken off when they receive it, else collected separately.
  const pays = from === HOME ? tidy(give + fee, HOME) : give;
  const receives = to === HOME ? tidy(get - fee, HOME) : get;
  return { from, to, give, get, legs, ringgit, margin, fee, pays, receives, feeSeparate: fee > 0 && from !== HOME && to !== HOME, perUnit: inRate / outRate };
}

/** Problems worth telling the banker about before a rate goes live. */
export function checkRate(own, bnm, limitPercent = 5) {
  if (!own) return null;
  const base = bnm ? bnm.mid / bnm.unit : null;
  if (base) for (const [name, side] of [['Middle', 'mid'], ['Buying', 'buy'], ['Selling', 'sell']]) {
    const off = (own[side] / own.unit / base - 1) * 100, far = Math.abs(off);
    if (far >= limitPercent) return { level: 'bad', text: `${far > 60 ? 'Check the unit or typing: ' : ''}${name} is ${far.toFixed(1)}% ${off > 0 ? 'above' : 'below'} Bank Negara` };
  }
  if (own.buy > own.sell) return { level: 'bad', text: 'Buying is higher than Selling' };
  if (own.mid < own.buy || own.mid > own.sell) return { level: 'bad', text: 'Middle is outside Buying and Selling' };
  if (!base) return null;
  if (own.buy / own.unit > bnm.mid / bnm.unit) return { level: 'warn', text: 'Buying is above the Bank Negara middle' };
  if (own.sell / own.unit < bnm.mid / bnm.unit) return { level: 'warn', text: 'Selling is below the Bank Negara middle' };
  return null;
}

/** Read pasted lines such as "USD 4.10 4.15 4.20" or "CNY<tab>MYR<tab>61.25<tab>62.25<tab>63.25". */
export function parsePasted(text, known) {
  const found = [], skipped = [];
  for (const line of String(text).split(/\r?\n/)) {
    if (!line.trim()) continue;
    const code = (line.toUpperCase().match(/\b[A-Z]{3}\b/g) ?? []).find(c => c !== HOME && known.includes(c));
    const nums = (line.replace(/(\d),(?=\d{3}\b)/g, '$1').match(/\d*\.\d+|\d+/g) ?? []).map(Number).filter(isRate);
    if (!code || nums.length < 2) { skipped.push(line.trim()); continue; }
    const [buy, x, y] = nums.length >= 3 ? nums.slice(-3) : [nums[0], null, nums[1]];
    found.push({ code, buy, mid: x, sell: y });
  }
  return { found, skipped };
}
