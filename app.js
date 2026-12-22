import { HOME, deal, decimalsOf, fromBnm, ownRate, checkRate, parseAmount, parsePasted, isRate, round } from './calc.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const icon = n => `<svg aria-hidden="true"><use href="#i-${n}"/></svg>`;

/* ---------- What we know about each currency ---------- */
const INFO = {
  AUD: ['au', 'Australian dollar'], CAD: ['ca', 'Canadian dollar'], CNY: ['cn', 'Chinese yuan'], EUR: ['eu', 'Euro'], GBP: ['gb', 'British pound'],
  HKD: ['hk', 'Hong Kong dollar'], IDR: ['id', 'Indonesian rupiah'], JPY: ['jp', 'Japanese yen'], SGD: ['sg', 'Singapore dollar'], THB: ['th', 'Thai baht'], USD: ['us', 'US dollar'],
  AED: ['ae', 'UAE dirham'], BND: ['bn', 'Brunei dollar'], CHF: ['ch', 'Swiss franc'], EGP: ['eg', 'Egyptian pound'], INR: ['in', 'Indian rupee'], KHR: ['kh', 'Cambodian riel'],
  KRW: ['kr', 'South Korean won'], MMK: ['mm', 'Myanmar kyat'], NPR: ['np', 'Nepalese rupee'], NZD: ['nz', 'New Zealand dollar'], PHP: ['ph', 'Philippine peso'],
  PKR: ['pk', 'Pakistani rupee'], SAR: ['sa', 'Saudi riyal'], TWD: ['tw', 'Taiwan dollar'], VND: ['vn', 'Vietnamese dong'], MYR: ['my', 'Malaysian ringgit'],
};
const CODES = Object.keys(INFO).filter(c => c !== HOME);
const MAIN = CODES.slice(0, 11); // shown first, A to Z
const UNITS = [1, 100, 1000, 1000000];
const RELEASES = { '0900': '9:00 am', '1130': '11:30 am counter', '1200': '12:00 noon', '1700': '5:00 pm' };
const ORDER = ['0900', '1130', '1200', '1700'];
const auto = (buy, sell = buy) => ({ mode: 'auto', type: 'amount', buy, sell });
// Your own starting margins live in my-margins.json, a private file that stays on the computer and is never published.
let starting = null;
const START_UNITS = { CNY: 100 };

/* ---------- Saved on this device ---------- */
const KEY = 'rate-desk-v1';
const clone = v => JSON.parse(JSON.stringify(v));
const fresh = () => ({
  source: 'bnm', session: 'latest', setId: 'spot', sets: [{ id: 'spot', name: 'Spot', rules: {} }, { id: 'cash', name: 'Cash notes', rules: {} }],
  units: { ...START_UNITS }, theme: '', hideMargin: false, showMarket: true, slipName: '', valid: '0', log: [], quotes: [], more: false,
  calc: { from: 'USD', to: HOME, amount: 1000, typed: 'give', cash: false, middle: false }, hist: { code: 'USD', side: 1, range: 3 },
});
const num = (v, lo = 0) => (typeof v === 'number' && Number.isFinite(v) && v >= lo ? v : null);
function cleanSets(sets) {
  if (!Array.isArray(sets)) return null;
  const out = sets.slice(0, 12).map((s, i) => {
    const rules = {};
    for (const code of CODES) {
      const r = s?.rules?.[code];
      if (!r) continue;
      if (r.mode === 'fixed') rules[code] = { mode: 'fixed', unit: UNITS.includes(r.unit) ? r.unit : 1, buy: num(r.buy), mid: num(r.mid), sell: num(r.sell), at: num(r.at), ref: num(r.ref) };
      else rules[code] = { mode: 'auto', type: r.type === 'percent' ? 'percent' : 'amount', buy: num(r.buy) ?? 0, sell: num(r.sell) ?? 0 };
    }
    return { id: /^[\w-]{1,40}$/.test(s?.id) ? s.id : `set-${i}`, name: String(s?.name || 'Rates').slice(0, 24), rules };
  });
  return out.length ? out : null;
}
const cleanUnits = u => Object.fromEntries(CODES.filter(c => UNITS.includes(u?.[c])).map(c => [c, u[c]]));
function load() {
  const base = fresh();
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (!s) return starting ? { ...base, sets: clone(starting.sets), units: { ...START_UNITS, ...starting.units } } : base;
    const calc = { ...base.calc, ...s.calc };
    if (!INFO[calc.from] || !INFO[calc.to] || calc.from === calc.to) Object.assign(calc, { from: 'USD', to: HOME });
    const hist = { ...base.hist, ...s.hist };
    if (!CODES.includes(hist.code)) hist.code = 'USD';
    return { ...base, ...s, calc, hist, sets: cleanSets(s.sets) ?? base.sets, units: cleanUnits(s.units), quotes: Array.isArray(s.quotes) ? s.quotes.slice(0, 30) : [], log: Array.isArray(s.log) ? s.log.slice(0, 60) : [] };
  } catch { return base; }
}
if (['localhost', '127.0.0.1'].includes(location.hostname)) {
  try { const j = await (await fetch('my-margins.json', { cache: 'no-cache' })).json(), sets = cleanSets(j.sets); if (sets) starting = { sets, units: cleanUnits(j.units) }; } catch { /* no private file: start empty */ }
}
let state = load();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode: works, just not remembered */ } };
const activeSet = () => state.sets.find(s => s.id === state.setId) ?? state.sets[0];

/* ---------- Words and numbers ---------- */
const fmt = (n, d = 2) => n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const rate4 = n => fmt(n, 4);
const money = (n, code) => (code === HOME ? `RM ${fmt(n)}` : `${fmt(n, decimalsOf(code))} ${code}`);
const plain = n => (n == null ? '' : String(round(n, 6)));
const short = n => (n >= 1e6 ? `${n / 1e6}m` : n >= 1e5 ? `${n / 1e3}k` : fmt(n, 0));
const perText = u => (u >= 1e6 ? '1 million' : fmt(u, 0));
const KL = 'Asia/Kuala_Lumpur';
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: KL }).format(new Date());
const day = (iso, opts = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) => new Intl.DateTimeFormat('en-GB', { ...opts, timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`)).replace(',', '');
const clock = t => new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: KL }).format(t).toLowerCase();
const stamp = t => `${new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: KL }).format(t)}, ${clock(t)}`;
const flag = (code, cls = 'flag') => `<img class="${cls}" src="assets/flags/${INFO[code][0]}.svg" alt="" width="28" height="21">`;

let toastTimer;
function toast(text) { const t = $('toast'); t.textContent = text; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2600); }

/* ---------- Rates ---------- */
let latest = null, history = null, offline = false, market = null, special = { buy: null, sell: null }, fee = 0;

/** The newest release that covers every currency (the 11:30 counter release covers only seven). */
function newest() {
  let best = null;
  for (const key of ['0900', '1200', '1700']) { const s = latest?.sessions?.[key]; if (s && (!best || s.date >= best.date)) best = { key, ...s }; }
  return best;
}
const shown = () => (state.source === 'bnm' && latest?.sessions?.[state.session] ? { key: state.session, ...latest.sessions[state.session] } : newest());
const unitOf = code => state.units[code] ?? newest()?.rates[code]?.[0] ?? 1;
const bnmRate = code => fromBnm(newest()?.rates[code], unitOf(code));
const myRate = (code, set = activeSet()) => ownRate(set.rules[code], bnmRate(code));
const rateFor = code => (state.source === 'mine' ? myRate(code) : fromBnm(shown()?.rates[code], unitOf(code)));
const allRates = () => Object.fromEntries(CODES.map(c => [c, rateFor(c)]).filter(([, r]) => r));
const sourceName = () => (state.source === 'mine' ? `My rates, ${activeSet().name}` : `Bank Negara, ${RELEASES[shown().key]}, ${day(shown().date, { day: 'numeric', month: 'short', year: 'numeric' })}`);

/* ---------- Desk: source and board ---------- */
const setRadio = (box, attr, value) => box.querySelectorAll('button').forEach(b => { const on = b.dataset[attr] === String(value); b.setAttribute('aria-checked', on); b.tabIndex = on || value == null ? 0 : -1; });

function drawSource() {
  setRadio($('source'), 'source', state.source);
  const sel = $('session'), mine = state.source === 'mine';
  $('session-wrap').querySelector('span').textContent = mine ? 'Rate type' : 'Release';
  sel.setAttribute('aria-label', mine ? 'Rate type' : 'Bank Negara release');
  sel.innerHTML = mine ? state.sets.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')
    : `<option value="latest">Latest</option>${ORDER.filter(k => latest?.sessions?.[k]).map(k => `<option value="${k}">${RELEASES[k]}</option>`).join('')}`;
  sel.value = mine ? activeSet().id : state.session;
  if (!sel.value) sel.selectedIndex = 0;

  const s = shown(), box = $('status');
  if (!s) { box.innerHTML = '<b>Getting rates from Bank Negara…</b>'; return; }
  const now = today(), weekend = [0, 6].includes(new Date(`${now}T00:00:00Z`).getUTCDay());
  const late = s.date < now;
  let second;
  if (offline) second = 'No connection. Showing the last rates received.';
  else if (late) second = weekend ? 'No new rates at weekends.' : state.source === 'bnm' && state.session !== 'latest' ? 'Today’s rate for this release is not out yet.' : 'Today’s rates are not out yet.';
  else second = `${s.updated ? `Released ${clock(new Date(`${s.updated.replace(' ', 'T')}+08:00`))}. ` : ''}Updates by itself.`;
  box.classList.toggle('warn', offline || (late && !weekend));
  box.innerHTML = `<b>${mine ? 'Follows Bank Negara' : 'Bank Negara'}, ${RELEASES[s.key]}, ${day(s.date, { weekday: 'short', day: 'numeric', month: 'short', ...(s.date.slice(0, 4) === now.slice(0, 4) ? {} : { year: 'numeric' }) })}</b>${esc(second)}`;
}

function change(code) {
  const s = shown(), row = s?.rates[code];
  if (!row || !history?.rates[code] || s.key === '1130') return null; // counter rates do not compare with the noon history
  let i = history.days.length - 1;
  while (i >= 0 && history.days[i] >= s.date) i--;
  const before = history.rates[code][i];
  if (!before) return null;
  const mid = r => r[1] ?? (r[0] + r[2]) / 2;
  return { pct: (mid(row.slice(1)) / mid(before) - 1) * 100, since: history.days[i] };
}

let lastSeen = {};
function drawBoard() {
  const q = $('search').value.trim().toLowerCase(), amount = parseAmount($('board-amt').value), c = state.calc;
  const match = code => !q || code.toLowerCase().includes(q) || INFO[code][1].toLowerCase().includes(q);
  const list = (q ? CODES : state.more ? CODES : MAIN).filter(match);
  const picked = [c.from, c.to].filter(x => x !== HOME);
  const cell = (r, side) => (amount ? fmt(round(amount * r[side] / r.unit)) : rate4(r[side]));
  $('rows').innerHTML = list.map(code => {
    const r = rateFor(code), ch = change(code), name = INFO[code][1];
    const on = picked.includes(code), head = `<td><button class="cur-cell" data-pick="${code}" aria-label="Use ${name} in the calculator">${flag(code)}<span><b>${code}<span>${amount ? short(amount) : perText(r?.unit ?? unitOf(code))}</span></b><small>${name}</small></span></button></td>`;
    const move = ch ? `<span class="move">${Math.abs(ch.pct) < .005 ? 'No change' : `${ch.pct > 0 ? '▲' : '▼'} ${Math.abs(ch.pct).toFixed(2)}%`}</span>` : '<span class="none">–</span>';
    if (!r) return `<tr data-code="${code}">${head}<td class="n none" colspan="3">${state.source === 'mine' ? 'Not set in My rates' : 'Not in this release'}</td><td class="n chg">${move}</td></tr>`;
    const now = `${r.buy}/${r.sell}`, moved = lastSeen[code] && lastSeen[code] !== now; lastSeen[code] = now;
    return `<tr data-code="${code}" class="${on ? 'on' : ''}${moved ? ' flash' : ''}">${head}
      <td class="n"><button class="rate buy" data-deal="sell" data-pick="${code}" aria-pressed="${c.from === code}" aria-label="Customer sells ${code}, buying rate ${rate4(r.buy)}">${cell(r, 'buy')}</button></td>
      <td class="n mid">${cell(r, 'mid')}</td>
      <td class="n"><button class="rate sell" data-deal="buy" data-pick="${code}" aria-pressed="${c.to === code}" aria-label="Customer buys ${code}, selling rate ${rate4(r.sell)}">${cell(r, 'sell')}</button></td>
      <td class="n chg">${move}</td></tr>`;
  }).join('') || '<tr><td colspan="5" class="none" style="padding:16px 8px">No currency matches that search.</td></tr>';
  const since = change('USD')?.since;
  $('chg-label').textContent = since ? `since ${day(since, { day: 'numeric', month: 'short' })}` : 'from last day';
  $('more').hidden = !!q;
  $('more').textContent = state.more ? 'Show main currencies only' : `Show ${CODES.length - MAIN.length} more currencies`;
  $('board-note').textContent = amount ? `Ringgit for ${fmt(amount, amount % 1 ? 2 : 0)} of each currency. Clear the amount to see the rates again.`
    : state.source === 'mine' ? 'Ringgit for the number of units beside each code.'
    : shown()?.key === '1130' ? 'The best counter rates among selected commercial banks, for seven currencies. Bank Negara gives no middle rate here, so it is the halfway point.'
    : 'Ringgit for the number of units beside each code. These are interbank rates, so they are tighter than counter rates.';
}

/* ---------- Desk: calculator ---------- */
const foreign = () => (state.calc.from !== HOME ? state.calc.from : state.calc.to);
const kind = () => (state.calc.from === HOME ? 'buy' : state.calc.to === HOME ? 'sell' : 'cross');
const scaleFor = code => { const r = rateFor(code) ?? bnmRate(code), per = r ? r.mid / r.unit : 1; return per < .002 ? 10000 : per < .06 ? 100 : per < .25 ? 10 : 1; };
const options = () => { const opt = c => `<option value="${c}">${c} – ${INFO[c][1]}</option>`; return `${opt(HOME)}<optgroup label="Main">${MAIN.map(opt).join('')}</optgroup><optgroup label="More">${CODES.slice(11).map(opt).join('')}</optgroup>`; };

function currentDeal() {
  const c = state.calc;
  return deal({ from: c.from, to: c.to, amount: c.amount, typed: c.typed, rates: allRates(), basis: c.middle ? 'middle' : 'board', special, fee, cash: c.cash });
}
const sized = el => { el.classList.toggle('long', el.value.length > 11 && el.value.length <= 15); el.classList.toggle('xlong', el.value.length > 15); };

function drawCalc() {
  const c = state.calc, d = currentDeal(), k = kind(), fx = foreign();
  setRadio($('kind'), 'kind', k);
  $('from').value = c.from; $('to').value = c.to;
  for (const [side, code] of [['give', c.from], ['get', c.to]]) {
    $(`${side}-code`).textContent = code; $(`${side}-flag`).className = 'flag'; $(`${side}-flag`).src = `assets/flags/${INFO[code][0]}.svg`;
    const el = $(side);
    if (document.activeElement !== el || c.typed !== side) {
      const v = c.typed === side ? c.amount : d?.[side];
      el.value = v == null ? '' : fmt(v, c.typed === side && v % 1 === 0 ? 0 : decimalsOf(code));
    }
    sized(el);
  }
  const chipCode = c.typed === 'give' ? c.from : c.to, scale = chipCode === HOME ? 1 : scaleFor(chipCode);
  $('chips').innerHTML = [100, 500, 1000, 5000, 10000].map(n => `<button type="button" data-amt="${n * scale}">${short(n * scale)}</button>`).join('');

  drawOptions(k, c);
  const missing = [c.from, c.to].find(x => x !== HOME && !rateFor(x));
  const alert = $('calc-alert');
  const tell = (text, bad) => { alert.hidden = !text; alert.className = `alert${bad ? ' bad' : ''}`; alert.innerHTML = text ? `${icon('warn')}<span>${text}</span>` : ''; };
  for (const id of ['copy', 'share', 'print', 'save']) $(id).disabled = !d || !d.give || !d.get;
  if (!d) {
    $('lines').innerHTML = '';
    tell(!latest ? '' : missing ? `There is no ${missing} rate in ${state.source === 'mine' ? `My rates (${esc(activeSet().name)}). <a href="#mine">Set one</a>` : 'this release. Choose Latest'}.` : c.amount == null ? 'Type an amount, such as 1,250 or 10k.' : '', false);
    drawLadder(fx); return;
  }
  const lines = [], name = { buy: 'Buying rate', sell: 'Selling rate' }, ringgit = c.typed === 'give' ? 'give' : 'get';
  for (const l of d.legs) {
    const changed = l.used !== l.board;
    lines.push([c.middle && !changed ? 'Middle rate' : changed ? `Special ${name[l.side].toLowerCase()}` : name[l.side], `${changed ? `<span class="struck">${rate4(l.board)}</span>` : ''}${perText(l.unit)} ${l.code} = RM ${l.used === round(l.used, 4) ? rate4(l.used) : l.used}`, working(d, l, ringgit)]);
  }
  if (k === 'cross') lines.push(['Cross rate', d.perUnit >= .01 ? `1 ${c.from} = ${fmt(d.perUnit, d.perUnit >= 100 ? 2 : 4)} ${c.to}` : `1 ${c.to} = ${fmt(1 / d.perUnit, 4)} ${c.from}`]);
  if (d.fee) {
    lines.push(['Fee', money(d.fee, HOME), d.feeSeparate ? 'collected separately' : '']);
    if (k === 'buy') lines.push(['Customer pays', money(d.pays, HOME), '', 'total']);
    if (k === 'sell') lines.push(['Customer receives', money(d.receives, HOME), '', 'total']);
  }
  if (!state.hideMargin) {
    const base = d.ringgit || 1;
    if (!c.middle || d.margin) lines.push([`Our margin <button class="eye" id="eye" type="button" aria-label="Hide our margin">${icon('eye')}</button>`, `RM ${fmt(d.margin)}`, `${fmt(d.margin / base * 100)}% against the middle rate`]);
    const live = k !== 'cross' && marketRate(fx);
    if (live) { const mid = rateFor(fx), gap = (live / mid.mid - 1) * 100; lines.push(['Market guide', rate4(live), `${Math.abs(gap).toFixed(2)}% ${gap >= 0 ? 'above' : 'below'} our middle, ${clock(market.at)}`]); }
  }
  $('lines').innerHTML = lines.map(([t, v, s, cls]) => `<div class="${cls ?? ''}"><dt>${t}</dt><dd>${v}${s ? `<small>${s}</small>` : ''}</dd></div>`).join('');

  const used = d.legs.map(l => ({ l, bad: checkRate({ unit: l.unit, buy: l.side === 'buy' ? l.used : rateFor(l.code).buy, mid: rateFor(l.code).mid, sell: l.side === 'sell' ? l.used : rateFor(l.code).sell }, bnmRate(l.code)) })).find(x => x.bad && (state.source === 'mine' || x.l.used !== x.l.board));
  const rough = d.legs.find(l => ['IDR', 'VND'].includes(l.code) && newest().rates[l.code] && d.ringgit >= 1000);
  if (d.receives < 0) tell('The fee is more than the customer receives.', true);
  else if (used) tell(`${used.l.code}: ${esc(used.bad.text)}.`, used.bad.level === 'bad');
  else if (rough) tell(`Bank Negara gives ${rough.code} to only four decimals per 100, so large amounts can be off by about ${rough.code === 'VND' ? '0.3' : '0.2'}%. Use a special rate for a big deal.`);
  else tell('');
  drawLadder(fx);
}
function working(d, l, typed) {
  const per = l.unit > 1 ? perText(l.unit) : '', r = l.used === round(l.used, 4) ? rate4(l.used) : l.used;
  const amt = l.side === 'buy' ? d.give : d.get, rm = l.side === 'buy' ? (d.to === HOME ? d.get : d.ringgit) : (d.from === HOME ? d.give : d.ringgit);
  const forward = (l.side === 'buy') === (typed === 'give');
  return forward ? `${money(amt, l.code)}${per ? ` ÷ ${per}` : ''} × ${r} = ${money(rm, HOME)}` : `${money(rm, HOME)} ÷ ${r}${per ? ` × ${per}` : ''} = ${money(amt, l.code)}`;
}
function drawOptions(k, c) {
  for (const side of ['buy', 'sell']) {
    const code = side === 'buy' ? c.from : c.to, on = code !== HOME, r = on && rateFor(code), el = $(`sp-${side}`);
    $(`sp-${side}-wrap`).hidden = !on;
    if (!on) continue;
    $(`sp-${side}-label`).textContent = `Special ${side === 'buy' ? 'buying' : 'selling'}, ${perText(r?.unit ?? 1)} ${code}`;
    el.placeholder = r ? rate4(r[side]) : '';
    if (document.activeElement !== el) el.value = plain(special[side]);
  }
  if (document.activeElement !== $('fee')) $('fee').value = fee ? fmt(fee) : '';
  $('cash').checked = c.cash; $('middle').checked = c.middle;
}
function drawLadder(code) {
  const r = rateFor(code); $('ladder-wrap').hidden = !r;
  if (!r) return;
  const k = scaleFor(code);
  $('ladder-title').textContent = `Quick table for ${code}`;
  $('ladder-head').innerHTML = `<tr><th scope="col">${code}</th><th scope="col">We pay (RM)</th><th scope="col">We collect (RM)</th></tr>`;
  $('ladder').innerHTML = [1, 5, 10, 20, 50, 100, 500, 1000, 5000, 10000].map(n => n * k).map(n => `<tr><td>${fmt(n, 0)}</td><td class="c-buy">${fmt(round(n * r.buy / r.unit))}</td><td class="c-sell">${fmt(round(n * r.sell / r.unit))}</td></tr>`).join('');
}
function drawQuotes() {
  $('quotes-wrap').hidden = !state.quotes.length;
  $('quotes').innerHTML = state.quotes.map((q, i) => `<li><span><b>${esc(q.title)}</b><small>${esc(q.when)}, ${esc(q.rate)}</small></span><button class="link" type="button" data-copy="${i}" aria-label="Copy quote: ${esc(q.title)}">Copy</button><button class="icon-btn" type="button" data-drop="${i}" aria-label="Remove quote: ${esc(q.title)}">${icon('x')}</button></li>`).join('');
}
const drawDesk = () => { drawSource(); drawBoard(); drawCalc(); };

function setCalc(patch) { // a new pair clears one-off special rates
  const was = `${state.calc.from}${state.calc.to}`;
  Object.assign(state.calc, patch);
  if (`${state.calc.from}${state.calc.to}` !== was) special = { buy: null, sell: null };
  save(); drawBoard(); drawCalc();
}
function setKind(k, code = foreign()) {
  const c = state.calc, fxAmount = kind() === 'cross' || (c.typed === 'give') === (c.from !== HOME) ? c.amount : null;
  const rescaled = fxAmount != null && scaleFor(code) !== scaleFor(foreign()) ? 1000 * scaleFor(code) : fxAmount ?? 1000 * scaleFor(code);
  if (k === 'sell') setCalc({ from: code, to: HOME, typed: 'give', amount: rescaled });
  else if (k === 'buy') setCalc({ from: HOME, to: code, typed: 'get', amount: rescaled });
  else setCalc({ from: code, to: ['USD', 'SGD', 'CNY'].find(x => x !== code && rateFor(x)) ?? (code === 'USD' ? 'EUR' : 'USD'), typed: 'give', amount: rescaled });
}

/** Keep thousands commas in place while typing, without the cursor jumping. */
function regroup(el) {
  const raw = el.value.replace(/,/g, '');
  if (!/^\d*\.?\d*$/.test(raw) || !raw) return;
  const right = el.value.slice(el.selectionStart).replace(/,/g, '').length;
  const [whole, ...rest] = raw.split('.');
  el.value = whole.replace(/\B(?=(\d{3})+$)/g, ',') + (rest.length ? `.${rest[0]}` : '');
  let at = el.value.length, left = right;
  while (left > 0 && at > 0) if (el.value[--at] !== ',') left--;
  el.setSelectionRange(at, at);
}

/* ---------- Quotes ---------- */
function quote() {
  const d = currentDeal(), t = new Date(), k = kind();
  const rows = [['Customer gives', money(d.give, d.from)], ['Customer gets', money(d.get, d.to)],
    ...d.legs.map(l => [l.side === 'buy' ? 'Buying rate' : 'Selling rate', `${perText(l.unit)} ${l.code} = RM ${l.used === round(l.used, 4) ? rate4(l.used) : l.used}`])];
  if (d.fee) rows.push(['Fee', money(d.fee, HOME)]);
  if (d.fee && k === 'buy') rows.push(['Customer pays', money(d.pays, HOME)]);
  if (d.fee && k === 'sell') rows.push(['Customer receives', money(d.receives, HOME)]);
  const special_ = d.legs.some(l => l.used !== l.board), till = state.valid === 'day' ? 'Valid today only. ' : +state.valid ? `Valid until ${clock(new Date(+t + state.valid * 60e3))}. ` : '';
  const end = `${till}Indicative only. The rate can change until the deal is booked.`;
  // A quote goes to the customer, so it never says "my rates" or shows the margin.
  const from = state.source === 'mine' || special_ ? '' : `Rates: ${sourceName()}`;
  return { title: `${money(d.give, d.from)} to ${money(d.get, d.to)}`, when: stamp(t), rate: rows.filter(r => r[0].endsWith('rate')).map(r => r[1]).join(', '), rows, from, end,
    text: [`Exchange quote, ${stamp(t)}`, ...rows.map(r => `${r[0]}: ${r[1]}`), from, end].filter(Boolean).join('\n') };
}
async function copyText(text, done = 'Quote copied') {
  try { await navigator.clipboard.writeText(text); }
  catch { const a = document.createElement('textarea'); a.value = text; document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); if (!ok) return toast('Could not copy. Check the browser’s clipboard permission.'); }
  toast(done);
}

/* ---------- Live market guide ---------- */
const marketRate = code => { const r = market?.rates; if (!state.showMarket || !r || Date.now() - market.at > 15 * 60e3 || !isRate(+r[code]) || !isRate(+r.MYR)) return null; const v = r.MYR / r[code] * unitOf(code), mid = bnmRate(code)?.mid; return mid && Math.abs(v / mid - 1) < .05 ? round(v, 4) : null; };
async function getMarket() {
  if (!state.showMarket || document.hidden) return;
  try { const j = await (await fetch('https://api.coinbase.com/v2/exchange-rates?currency=USD', { signal: AbortSignal.timeout(8000), credentials: 'omit', referrerPolicy: 'no-referrer' })).json(); market = { at: Date.now(), rates: j.data.rates }; drawCalc(); } catch { /* only a guide: stay quiet */ }
}

/* ---------- History ---------- */
const histUnit = (code, v) => (v == null ? null : round(v * unitOf(code) / history.units[code], 6));
function histRows() {
  const { code, range } = state.hist, end = new Date(`${history.days.at(-1)}T00:00:00Z`);
  end.setUTCMonth(end.getUTCMonth() - range);
  const from = end.toISOString().slice(0, 10);
  return history.days.map((d, i) => [d, history.rates[code]?.[i]]).filter(([d, r]) => r && d >= from).map(([d, r]) => [d, ...[r[0], r[1] ?? (r[0] + r[2]) / 2, r[2]].map(v => histUnit(code, v))]);
}
function drawHistory() {
  const h = state.hist;
  setRadio($('h-side'), 'v', h.side); setRadio($('h-range'), 'v', h.range);
  $('h-code').value = h.code; $('h-flag').className = 'flag'; $('h-flag').src = `assets/flags/${INFO[h.code][0]}.svg`;
  if (!history) { $('h-stats').innerHTML = '<div><span>History</span><b>Loading…</b></div>'; return; }
  const rows = histRows(), side = +h.side + 1;
  if (!rows.length) { $('h-stats').innerHTML = '<div><span>History</span><b>None for this currency</b></div>'; $('chart').innerHTML = ''; $('h-rows').innerHTML = ''; return; }
  const v = rows.map(r => r[side]), hi = v.indexOf(Math.max(...v)), lo = v.indexOf(Math.min(...v)), move = (v.at(-1) / v[0] - 1) * 100;
  const d = iso => day(iso, { day: 'numeric', month: 'short', year: 'numeric' });
  $('h-stats').innerHTML = [[`${perText(unitOf(h.code))} ${h.code}, ${d(rows.at(-1)[0])}`, rate4(v.at(-1))], ['Change over the period', `${move > 0 ? '+' : move < 0 ? '−' : ''}${Math.abs(move).toFixed(2)}%`], [`Highest, ${d(rows[hi][0])}`, rate4(v[hi])], [`Lowest, ${d(rows[lo][0])}`, rate4(v[lo])]].map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('');
  $('h-rows').innerHTML = rows.toReversed().map(r => `<tr><td>${day(r[0])}</td>${r.slice(1).map(x => `<td class="n">${rate4(x)}</td>`).join('')}</tr>`).join('');
  drawChart(rows, side); drawDay();
}
let plot = null;
function drawChart(rows, side) {
  const box = $('chart'), W = box.clientWidth, H = box.clientHeight;
  if (!W || rows.length < 2) return;
  const v = rows.map(r => r[side]), min = Math.min(...v), max = Math.max(...v), pad = (max - min || max * .01) * .12, y0 = min - pad, y1 = max + pad;
  const L = 0, R = W - 64, T = 10, B = H - 30, x = i => L + (R - L) * i / (rows.length - 1), y = n => B - (B - T) * (n - y0) / (y1 - y0);
  const raw = (y1 - y0) / 4, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(s => s * mag).find(s => s >= raw), ticks = [];
  for (let t = Math.ceil(y0 / step) * step; t <= y1; t += step) ticks.push(t);
  const dp = Math.min(4, Math.max(0, Math.ceil(-Math.log10(step)) + (/^25|^2\.5/.test(String(step / mag)) ? 1 : 0)));
  const marks = []; let lastX = -99;
  if (state.hist.range === 1) for (let i = 0; i < rows.length; i += 5) marks.push([x(i), day(rows[i][0], { day: 'numeric', month: 'short' })]);
  else rows.forEach((r, i) => { if (i && r[0].slice(0, 7) !== rows[i - 1][0].slice(0, 7) && x(i) - lastX > 62) { marks.push([x(i), day(r[0], { month: 'short', ...(r[0].slice(5, 7) === '01' ? { year: 'numeric' } : {}) })]); lastX = x(i); } });
  const path = v.map((n, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(n).toFixed(1)}`).join('');
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${ticks.map(t => `<line x1="${L}" x2="${R}" y1="${y(t)}" y2="${y(t)}" stroke="var(--line)"/><text x="${W}" y="${y(t) + 4}" text-anchor="end">${fmt(t, dp)}</text>`).join('')}
    ${marks.filter(m => m[0] < R - 24).map(m => `<text x="${m[0]}" y="${H - 6}">${m[1]}</text>`).join('')}
    <path d="${path}L${x(rows.length - 1)} ${B}L${L} ${B}Z" fill="var(--buy-soft)" opacity=".7"/><path d="${path}" fill="none" stroke="var(--buy)" stroke-width="2" stroke-linejoin="round"/>
    <line id="cross" y1="${T}" y2="${B}" stroke="var(--edge)" visibility="hidden"/><circle id="dot" r="5" fill="var(--buy)" stroke="var(--bg)" stroke-width="2" cx="${x(rows.length - 1)}" cy="${y(v.at(-1))}"/></svg>`;
  box.setAttribute('aria-label', `${state.hist.code} against ringgit from ${day(rows[0][0])} to ${day(rows.at(-1)[0])}. Lowest ${rate4(min)}, highest ${rate4(max)}, latest ${rate4(v.at(-1))}. Use the arrow keys to read each day.`);
  plot = { rows, side, x, y, L, R, W, at: rows.length - 1 };
}
function point(i) {
  if (!plot) return;
  const tip = $('tip'), show = i != null;
  if (show) plot.at = i = Math.max(0, Math.min(plot.rows.length - 1, i));
  const at = show ? i : plot.rows.length - 1, r = plot.rows[at], px = plot.x(at);
  const cross = $('chart').querySelector('#cross'), dot = $('chart').querySelector('#dot');
  dot.setAttribute('cx', px); dot.setAttribute('cy', plot.y(r[plot.side]));
  cross.setAttribute('visibility', show ? 'visible' : 'hidden'); cross.setAttribute('x1', px); cross.setAttribute('x2', px);
  tip.hidden = !show;
  if (!show) return;
  tip.innerHTML = `<b>${rate4(r[plot.side])}</b>${day(r[0])}`;
  tip.style.left = `${Math.max(0, Math.min(plot.W - tip.offsetWidth, px < plot.W / 2 ? px + 14 : px - tip.offsetWidth - 14))}px`;
}
function drawDay() {
  const input = $('day'), out = $('day-out'), code = state.hist.code;
  if (!history) return;
  input.min = history.days[0]; input.max = today();
  if (!input.value) input.value = history.days.at(-1);
  $('day-amt-label').textContent = `Amount in ${code}`;
  if (document.activeElement !== $('day-amt') && !$('day-amt').value) $('day-amt').value = fmt(1000 * scaleFor(code), 0);
  const want = input.value;
  if (!want || want < history.days[0]) { out.innerHTML = `<p>Pick a date from ${day(history.days[0])} onwards.</p>`; return; }
  let i = history.days.length - 1;
  while (i >= 0 && (history.days[i] > want || !history.rates[code][i])) i--;
  if (i < 0) { out.innerHTML = '<p>No rate for that date.</p>'; return; }
  const r = history.rates[code][i], amt = parseAmount($('day-amt').value), u = unitOf(code);
  out.innerHTML = `<dl class="lines">${[['Buying', r[0]], ['Middle', r[1] ?? (r[0] + r[2]) / 2], ['Selling', r[2]]].map(([n, v]) => { const x = histUnit(code, v); return `<div><dt>${n}</dt><dd>${perText(u)} ${code} = RM ${rate4(x)}${amt ? `<small>${money(amt, code)} = ${money(round(amt * x / u), HOME)}</small>` : ''}</dd></div>`; }).join('')}</dl>
    <p>${history.days[i] === want ? `Bank Negara noon rate, ${day(want)}.` : `No rate was published on ${day(want)}. This is the last one before it, ${day(history.days[i])}.`}</p>`;
}

/* ---------- My rates ---------- */
function ruleAlert(code) {
  const rule = activeSet().rules[code], own = myRate(code), bnm = bnmRate(code);
  if (!own) return rule.mode === 'fixed' ? { level: 'warn', text: 'Type both Buying and Selling to use this rate' } : { level: 'bad', text: 'The margin is bigger than the rate' };
  const issue = checkRate(own, bnm);
  if (!issue && rule.mode === 'auto' && !rule.buy && !rule.sell) return { level: 'warn', text: 'No margin yet, so this is the plain Bank Negara middle rate' };
  if (issue || rule.mode !== 'fixed' || !rule.ref || !bnm) return issue;
  const moved = (bnm.mid / bnm.unit / rule.ref - 1) * 100;
  return Math.abs(moved) >= .5 ? { level: 'warn', text: `Bank Negara has moved ${moved > 0 ? 'up' : 'down'} ${Math.abs(moved).toFixed(1)}% since you fixed this rate` } : null;
}
function mineOut(row, code) {
  const own = myRate(code), a = ruleAlert(code), rule = activeSet().rules[code];
  row.querySelector('.m-out').innerHTML = [['Buying', 'buy', 'c-buy'], ['Middle', 'mid', ''], ['Selling', 'sell', 'c-sell']].map(([t, k, c]) => `<div><span>${t}</span><b class="${c}">${own ? rate4(own[k]) : '–'}</b></div>`).join('');
  row.querySelector('.slot').innerHTML = `${a ? `<p class="alert${a.level === 'bad' ? ' bad' : ''}">${icon('warn')}<span>${esc(a.text)}.</span></p>` : ''}`;
  row.querySelector('.when').textContent = rule.mode === 'fixed' && rule.at ? `Fixed ${stamp(rule.at)}. Bank Negara middle now ${bnmRate(code) ? rate4(bnmRate(code).mid) : 'not available'}.` : '';
}
function drawMine() {
  const set = activeSet(), codes = CODES.filter(c => set.rules[c]);
  $('set').innerHTML = state.sets.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join(''); $('set').value = set.id;
  $('set-remove').hidden = state.sets.length < 2;
  document.querySelector('.bulk').hidden = !codes.length; document.querySelector('[data-bulk=reset]').hidden = !starting;
  $('mine-rows').innerHTML = codes.map(code => {
    const r = set.rules[code], f = r.mode === 'fixed', id = `m-${code}`;
    const field = (k, label, ph = '') => `<label><span>${label}</span><input id="${id}-${k}" data-k="${k}" inputmode="decimal" autocomplete="off" value="${plain(r[k])}" placeholder="${ph}"></label>`;
    return `<div class="m-row" data-code="${code}">
      <div class="cur-cell">${flag(code)}<span><b>${code}</b><small>${INFO[code][1]}</small><select class="unit" data-unit aria-label="Units for ${code}">${UNITS.map(u => `<option value="${u}"${u === unitOf(code) ? ' selected' : ''}>per ${perText(u)}</option>`).join('')}</select></span></div>
      <div class="seg" role="radiogroup" aria-label="How ${code} is set"><button role="radio" type="button" data-mode="auto" aria-checked="${!f}">Follow</button><button role="radio" type="button" data-mode="fixed" aria-checked="${f}">Fixed</button></div>
      <div class="m-in">${f ? field('buy', 'Buying') + field('mid', 'Middle', 'halfway') + field('sell', 'Selling')
        : `${field('buy', 'Buying less')}${field('sell', 'Selling plus')}<label><span>Margin in</span><select id="${id}-type" data-type><option value="amount">RM</option><option value="percent"${r.type === 'percent' ? ' selected' : ''}>%</option></select></label>`}</div>
      <div class="m-out"></div>
      <button class="icon-btn" type="button" data-remove aria-label="Remove ${code} from these rates">${icon('x')}</button>
      <div class="slot"></div><p class="when"></p></div>`;
  }).join('') || `<div class="empty"><p>No ${esc(set.name)} rates yet. Add the main currencies and type your margins, paste a rate sheet, or restore a backup file.</p><div><button class="btn" type="button" data-addmain>Add the ${MAIN.length} main currencies</button>${state.sets.filter(s => s !== set && Object.keys(s.rules).length).slice(0, 2).map(s => `<button class="btn" type="button" data-copyset="${esc(s.id)}">Start from ${esc(s.name)}</button>`).join('')}</div></div>`;
  $('mine-rows').querySelectorAll('.m-row').forEach(row => mineOut(row, row.dataset.code));
  const left = CODES.filter(c => !set.rules[c]);
  $('add-cur').innerHTML = `<option value="">Choose…</option>${left.map(c => `<option value="${c}">${c} – ${INFO[c][1]}</option>`).join('')}`;
  $('add-cur').closest('.add-cur').hidden = !left.length;
  drawLog();
}
const perMid = code => { const b = bnmRate(code); return b ? b.mid / b.unit : null; };
const mark = (rule, code) => { if (rule.mode === 'fixed') { rule.at = Date.now(); rule.ref = perMid(code); } };
function toMode(code, mode, set = activeSet()) {
  const rule = set.rules[code], own = myRate(code, set), bnm = bnmRate(code);
  if (rule.mode === mode) return;
  if (mode === 'fixed') { const r = own ?? bnm; set.rules[code] = { mode, unit: unitOf(code), buy: r?.buy ?? null, mid: r?.mid ?? null, sell: r?.sell ?? null }; mark(set.rules[code], code); }
  else set.rules[code] = own && bnm ? auto(Math.max(0, round(bnm.mid - own.buy, 4)), Math.max(0, round(own.sell - bnm.mid, 4))) : auto(0);
}
/** What each rate was, so a change can be written down as before and after. */
const snap = () => Object.fromEntries(CODES.map(c => { const r = activeSet().rules[c] && myRate(c); return [c, r ? `${rate4(r.buy)} / ${rate4(r.sell)}` : '–']; }));
function logSince(before, set = activeSet().name) {
  const after = snap(), t = Date.now();
  const lines = CODES.filter(c => before[c] !== after[c]).map(c => ({ t, set, code: c, was: before[c], now: after[c] }));
  if (lines.length) { state.log = [...lines, ...state.log].slice(0, 60); save(); }
  drawLog();
}
function drawLog() {
  $('log-wrap').hidden = !state.log.length;
  $('log').innerHTML = state.log.map(l => `<tr><td>${esc(stamp(l.t))}</td><td>${esc(l.code)}, ${esc(l.set)}</td><td class="n">${esc(l.was)}</td><td class="n">${esc(l.now)}</td></tr>`).join('');
}
function setUnit(code, unit) { // keep every saved number meaning the same thing
  const k = unit / unitOf(code);
  state.units[code] = unit;
  for (const s of state.sets) {
    const r = s.rules[code]; if (!r) continue;
    if (r.mode === 'fixed') { for (const f of ['buy', 'mid', 'sell']) if (r[f] != null) r[f] = round(r[f] * k, 8); r.unit = unit; }
    else if (r.type === 'amount') { r.buy = round(r.buy * k, 8); r.sell = round(r.sell * k, 8); }
  }
}
function readPaste() {
  const { found, skipped } = parsePasted($('paste-text').value, CODES);
  const items = found.map(f => {
    const per = perMid(f.code), mid = f.mid ?? (f.buy + f.sell) / 2;
    const unit = per ? UNITS.reduce((a, b) => (Math.abs(Math.log(mid / b / per)) < Math.abs(Math.log(mid / a / per)) ? b : a)) : unitOf(f.code);
    return { ...f, unit, issue: checkRate({ unit, buy: f.buy, mid, sell: f.sell }, bnmRate(f.code)) };
  });
  return { items: [...new Map(items.map(i => [i.code, i])).values()], skipped };
}

/* ---------- Getting data ---------- */
async function getRates() {
  try {
    const res = await fetch('data/latest.json', { cache: 'no-cache', signal: AbortSignal.timeout(12000) });
    if (!res.ok) throw new Error(res.status);
    const next = await res.json(), was = JSON.stringify(latest?.sessions), off = offline;
    offline = res.headers.get('x-from-cache') === '1';
    for (const [k, v] of Object.entries(latest?.sessions ?? {})) if (v.date > (next.sessions[k]?.date ?? '')) next.sessions[k] = v; // keep anything newer
    latest = next;
    if (JSON.stringify(next.sessions) === was && off === offline) return;
    if (was && JSON.stringify(next.sessions) !== was) { toast('New Bank Negara rates'); getHistory(); }
  } catch { offline = true; if (!latest) { $('status').className = 'status warn'; $('status').innerHTML = '<b>Could not get the rates.</b>Check the connection. Trying again every minute.'; return; } }
  drawDesk(); if (!$('mine-rows').contains(document.activeElement)) drawMine();
}
/**
 * Second route to the same Bank Negara numbers: Malaysia's open data portal, which a web page may read directly.
 * Used only when our own copy may be behind. The portal allows four calls a minute, so at most three every 15 minutes.
 */
const BACKUP_KEY = 'rate-desk-backup-at'; // remembered, so reloading the page does not use up the allowance
let backupAt = 0;
try { backupAt = +localStorage.getItem(BACKUP_KEY) || 0; } catch { /* private mode */ }
async function getBackup() {
  const hour = +new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: KL }).format(new Date()), now = today();
  const behind = offline || !latest || !(newest()?.date >= now) || (hour >= 17 && !(latest.sessions['1700']?.date >= now));
  if (!behind || Date.now() - backupAt < 15 * 60e3) return;
  backupAt = Date.now(); try { localStorage.setItem(BACKUP_KEY, backupAt); } catch { /* fine */ }
  const sessions = { ...latest?.sessions }; let better = false;
  await Promise.all(['0900', '1200', '1700'].map(async key => {
    try {
      const res = await fetch(`https://api.data.gov.my/data-catalogue/?id=exchangerates_daily_${key}&sort=-date&limit=3`, { signal: AbortSignal.timeout(12000), credentials: 'omit', referrerPolicy: 'no-referrer' });
      const rows = await res.json(), by = Object.fromEntries(rows.map(r => [r.rate_type, r])), date = by.buying?.date;
      if (!/^\d{4}-\d\d-\d\d$/.test(date) || date !== by.selling?.date || date <= (sessions[key]?.date ?? '')) return;
      const rates = {};
      for (const c of CODES) {
        const k = c.toLowerCase(), u = latest?.sessions?.['1200']?.rates[c]?.[0] ?? history?.units[c] ?? 1, [b, m, s] = [by.buying[k], by.middle?.[k], by.selling[k]];
        if (isRate(b) && isRate(s)) rates[c] = [u, round(b * u, 6), isRate(m) ? round(m * u, 6) : null, round(s * u, 6)];
      }
      if (rates.USD) { sessions[key] = { date, updated: null, rates }; better = true; }
    } catch { /* the main copy stays */ }
  }));
  if (!better) return;
  latest = { ...latest, sessions }; offline = false; drawDesk(); if (!$('mine-rows').contains(document.activeElement)) drawMine();
}
async function getHistory() {
  try { history = await (await fetch('data/history.json', { cache: 'no-cache' })).json(); drawBoard(); drawHistory(); } catch { /* the desk still works without it */ }
}
const refresh = async () => { if (document.hidden) return; getMarket(); await getRates(); getBackup(); };

/* ---------- Moving about ---------- */
const VIEWS = ['convert', 'rates', 'history', 'mine'];
const wide = matchMedia('(min-width:1040px)');
function go() {
  const v = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'convert';
  document.body.dataset.view = v;
  document.querySelectorAll('.tabs a').forEach(a => { if (a.dataset.go === v || (wide.matches && v === 'rates' && a.dataset.go === 'convert')) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  $('board-amt').placeholder = innerWidth > 640 ? 'Per unit' : 'Amount';
  if (v === 'history') drawHistory(); else if (v === 'mine') drawMine(); else drawDesk();
  scrollTo(0, 0);
}
const applyTheme = () => { if (state.theme) document.documentElement.dataset.theme = state.theme; else delete document.documentElement.dataset.theme; };
function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }

/* ---------- Wiring ---------- */
const on = (id, type, fn) => $(id).addEventListener(type, fn);
document.querySelectorAll('[role=radiogroup]').forEach(g => g.addEventListener('keydown', e => { // arrow keys move inside a switch
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!step) return;
  const b = [...g.querySelectorAll('button')], n = b[(b.indexOf(document.activeElement) + step + b.length) % b.length]; e.preventDefault(); n.focus(); n.click();
}));
on('source', 'click', e => { const s = e.target.dataset.source; if (s) { state.source = s; special = { buy: null, sell: null }; lastSeen = {}; save(); drawDesk(); } });
on('session', 'change', e => { if (state.source === 'mine') state.setId = e.target.value; else state.session = e.target.value; lastSeen = {}; save(); drawDesk(); });
on('search', 'input', drawBoard); on('board-amt', 'input', e => { regroup(e.target); drawBoard(); });
on('more', 'click', () => { state.more = !state.more; save(); drawBoard(); });
on('rows', 'click', e => {
  const code = e.target.closest('tr')?.dataset.code; if (!code) return;
  setKind(e.target.closest('[data-deal]')?.dataset.deal ?? (kind() === 'cross' ? 'sell' : kind()), code);
  if (!wide.matches) location.hash = 'convert';
});
on('kind', 'click', e => { const k = e.target.dataset.kind; if (k && k !== kind()) setKind(k); });
on('swap', 'click', () => { const c = state.calc; setCalc({ from: c.to, to: c.from, typed: c.typed === 'give' ? 'get' : 'give' }); });
for (const [id, other] of [['from', 'to'], ['to', 'from']]) on(id, 'change', e => {
  const c = state.calc, v = e.target.value;
  if (v === c[other]) return setCalc({ from: c.to, to: c.from });
  const typedHere = (c.typed === 'give') === (id === 'from'), k = scaleFor(v);
  setCalc({ [id]: v, ...(typedHere && v !== HOME && c[id] !== HOME && k !== scaleFor(c[id]) ? { amount: 1000 * k } : {}) });
});
for (const id of ['give', 'get']) {
  on(id, 'input', e => { regroup(e.target); state.calc.typed = id; state.calc.amount = parseAmount(e.target.value); save(); drawCalc(); });
  on(id, 'focus', e => setTimeout(() => e.target.select()));
  on(id, 'blur', () => setTimeout(drawCalc));
  on(id, 'keydown', e => { if (e.key === 'Enter') e.target.blur(); });
}
on('chips', 'click', e => { if (e.target.dataset.amt) { state.calc.amount = +e.target.dataset.amt; save(); drawCalc(); } });
for (const side of ['buy', 'sell']) { on(`sp-${side}`, 'input', e => { special[side] = parseAmount(e.target.value); drawCalc(); }); on(`sp-${side}`, 'blur', () => setTimeout(drawCalc)); }
on('fee', 'input', e => { fee = parseAmount(e.target.value) ?? 0; drawCalc(); }); on('fee', 'blur', () => setTimeout(drawCalc));
on('cash', 'change', e => { state.calc.cash = e.target.checked; save(); drawCalc(); }); on('middle', 'change', e => { state.calc.middle = e.target.checked; save(); drawCalc(); });
on('lines', 'click', e => { if (e.target.closest('#eye')) { state.hideMargin = true; save(); drawCalc(); toast('Margin hidden. Turn it back on in Settings.'); } });
on('copy', 'click', () => copyText(quote().text));
on('share', 'click', async () => { const q = quote(); if (!navigator.share) return copyText(q.text, 'Copied. Paste it into WhatsApp or email.'); try { await navigator.share({ text: q.text }); } catch (e) { if (e.name !== 'AbortError') copyText(q.text); } });
on('print', 'click', () => { const q = quote(); $('slip').innerHTML = `<h1>Exchange quote</h1><p>${state.slipName ? `${esc(state.slipName)}<br>` : ''}${esc(q.when)}</p><dl>${q.rows.map(r => `<div><dt>${esc(r[0])}</dt><dd>${esc(r[1])}</dd></div>`).join('')}</dl><p>${esc(q.from)}</p><p>${esc(q.end)}</p>`; print(); });
on('save', 'click', () => { const { title, when, rate, text } = quote(); state.quotes.unshift({ title, when, rate, text }); state.quotes.length = Math.min(30, state.quotes.length); save(); drawQuotes(); toast('Quote saved on this device'); });
on('quotes', 'click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.copy) copyText(state.quotes[b.dataset.copy].text); else { state.quotes.splice(+b.dataset.drop, 1); save(); drawQuotes(); } });
on('quotes-clear', 'click', () => { if (confirm('Clear all saved quotes from this device?')) { state.quotes = []; save(); drawQuotes(); } });

on('h-code', 'change', e => { state.hist.code = e.target.value; $('day-amt').value = ''; save(); drawHistory(); });
on('h-side', 'click', e => { if (e.target.dataset.v) { state.hist.side = +e.target.dataset.v; save(); drawHistory(); } });
on('h-range', 'click', e => { if (e.target.dataset.v) { state.hist.range = +e.target.dataset.v; save(); drawHistory(); } });
const nearest = e => { if (plot) point(Math.round((e.clientX - $('chart').getBoundingClientRect().left - plot.L) / (plot.R - plot.L) * (plot.rows.length - 1))); };
on('chart', 'pointermove', nearest); on('chart', 'pointerdown', nearest); on('chart', 'pointerleave', () => point(null)); on('chart', 'blur', () => point(null));
on('chart', 'keydown', e => { const s = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (s && plot) { e.preventDefault(); point(plot.at + s); } });
on('day', 'change', drawDay); on('day-amt', 'input', e => { regroup(e.target); drawDay(); });
on('csv', 'click', () => { if (!history) return; const c = state.hist.code; download(`${c}-MYR-${today()}.csv`, ['Date,Currency,Unit,Buying,Middle,Selling', ...histRows().map(r => [r[0], c, unitOf(c), ...r.slice(1)].join(','))].join('\r\n'), 'text/csv'); });

on('set', 'change', e => { state.setId = e.target.value; save(); drawMine(); });
on('set-add', 'click', () => { const name = prompt('Name for the new rate type (for example: Drafts, VIP, Online)')?.trim().slice(0, 24); if (!name) return; const id = `set-${Date.now().toString(36)}`; state.sets.push({ id, name, rules: {} }); state.setId = id; save(); drawMine(); });
on('set-remove', 'click', () => { const s = activeSet(); if (state.sets.length > 1 && confirm(`Delete the ${s.name} rates from this device?`)) { state.sets = state.sets.filter(x => x !== s); state.setId = state.sets[0].id; save(); drawMine(); } });
on('mine-rows', 'click', e => {
  const before = snap(), from = e.target.closest('[data-copyset]')?.dataset.copyset, code = e.target.closest('.m-row')?.dataset.code, set = activeSet();
  if (e.target.closest('[data-addmain]')) set.rules = Object.fromEntries(MAIN.map(c => [c, auto(0)]));
  else if (from) set.rules = clone(state.sets.find(s => s.id === from).rules);
  else if (e.target.dataset.mode) toMode(code, e.target.dataset.mode);
  else if (e.target.closest('[data-remove]')) { delete set.rules[code]; toast(`${code} removed`); }
  else return;
  save(); drawMine(); logSince(before);
});
let typing = null;
on('mine-rows', 'focusin', e => { if (e.target.dataset.k) typing = snap(); });
on('mine-rows', 'input', e => {
  const row = e.target.closest('.m-row'), k = e.target.dataset.k; if (!row || !k) return;
  const code = row.dataset.code, rule = activeSet().rules[code], v = parseAmount(e.target.value);
  rule[k] = rule.mode === 'auto' ? v ?? 0 : v; mark(rule, code); save(); mineOut(row, code);
});
on('mine-rows', 'change', e => {
  const code = e.target.closest('.m-row')?.dataset.code; if (!code) return;
  if (e.target.dataset.k && typing) { logSince(typing); typing = snap(); return; }
  if (e.target.matches('[data-unit]')) setUnit(code, +e.target.value);
  else if (e.target.matches('[data-type]')) { const r = activeSet().rules[code], m = bnmRate(code)?.mid, pc = e.target.value === 'percent'; if (m) for (const s of ['buy', 'sell']) r[s] = pc ? round(r[s] / m * 100, 3) : round(r[s] * m / 100, 4); r.type = e.target.value; }
  else return;
  save(); drawMine();
});
document.querySelectorAll('[data-bulk]').forEach(b => b.addEventListener('click', () => {
  const set = activeSet(), how = b.dataset.bulk, before = snap();
  if (how === 'reset') { if (!confirm(`Replace the ${set.name} rates with the starting margins?`)) return; const units = { ...START_UNITS, ...starting.units }; for (const c of MAIN) setUnit(c, units[c] ?? newest()?.rates[c]?.[0] ?? unitOf(c)); set.rules = clone((starting.sets.find(s => s.id === set.id && Object.keys(s.rules).length) ?? starting.sets[0]).rules); }
  else for (const c of Object.keys(set.rules)) toMode(c, how);
  save(); drawMine(); logSince(before); toast({ auto: 'All rates now follow Bank Negara', fixed: 'All rates fixed', reset: 'Starting margins restored' }[how]);
}));
on('add-cur', 'change', e => { const c = e.target.value; if (!c) return; activeSet().rules[c] = { mode: 'auto', type: 'percent', buy: 1.5, sell: 1.5 }; save(); drawMine(); toast(`${c} added at 1.5% each side. Change it to suit.`); $(`m-${c}-buy`)?.focus(); });

on('paste-open', 'click', () => { $('paste-text').value = ''; $('paste-out').innerHTML = ''; $('paste-apply').disabled = true; $('paste-dlg').showModal(); });
on('paste-text', 'input', () => {
  const { items, skipped } = readPaste(); $('paste-apply').disabled = !items.length;
  $('paste-out').innerHTML = `${items.length ? `<table class="plain"><thead><tr><th>Currency</th><th class="n">Buying</th><th class="n">Middle</th><th class="n">Selling</th></tr></thead><tbody>${items.map(i => `<tr><td>${i.code} <small>per ${perText(i.unit)}</small></td><td class="n">${rate4(i.buy)}</td><td class="n">${i.mid ? rate4(i.mid) : 'halfway'}</td><td class="n">${rate4(i.sell)}</td></tr>${i.issue ? `<tr><td colspan="4"><p class="alert${i.issue.level === 'bad' ? ' bad' : ''}">${icon('warn')}<span>${i.code}: ${esc(i.issue.text)}.</span></p></td></tr>` : ''}`).join('')}</tbody></table>` : ''}${skipped.length ? `<p class="note">${skipped.length} ${skipped.length === 1 ? 'line has' : 'lines have'} no known currency with rates and will be left out.</p>` : ''}`;
});
on('paste-apply', 'click', () => {
  const { items } = readPaste(), set = activeSet(), before = snap();
  for (const i of items) { if (i.unit !== unitOf(i.code)) setUnit(i.code, i.unit); set.rules[i.code] = { mode: 'fixed', unit: i.unit, buy: i.buy, mid: i.mid, sell: i.sell }; mark(set.rules[i.code], i.code); }
  save(); drawMine(); logSince(before); toast(`${items.length} ${items.length === 1 ? 'rate' : 'rates'} set in ${set.name}`);
});
on('backup', 'click', () => { download(`rate-desk-backup-${today()}.json`, JSON.stringify({ app: 'rate-desk', version: 1, sets: state.sets, units: state.units, slipName: state.slipName }, null, 1), 'application/json'); toast('Backup file saved'); });
on('restore', 'click', () => $('restore-file').click());
on('restore-file', 'change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const j = JSON.parse(await f.text()), sets = j.app === 'rate-desk' && cleanSets(j.sets); if (!sets) throw 0; if (!confirm('Replace the rates on this device with the ones in this file?')) return; state.sets = sets; state.units = cleanUnits(j.units); state.setId = sets[0].id; state.slipName = String(j.slipName ?? '').slice(0, 60); save(); drawMine(); toast('Rates restored'); }
  catch { toast('That is not a Rate Desk backup file.'); }
});

on('open-settings', 'click', () => { $('theme').value = state.theme; $('slip-name').value = state.slipName; $('valid').value = state.valid; $('hide-margin').checked = state.hideMargin; $('show-market').checked = state.showMarket; $('settings').showModal(); });
on('settings', 'input', () => { state.theme = $('theme').value; state.slipName = $('slip-name').value; state.valid = $('valid').value; state.hideMargin = $('hide-margin').checked; state.showMarket = $('show-market').checked; applyTheme(); save(); drawCalc(); if (state.showMarket && !market) getMarket(); });
document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close('cancel'); }));

addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches('input,textarea,select') || document.querySelector('dialog[open]') || !['convert', 'rates'].includes(document.body.dataset.view)) return;
  const f = { '/': () => $('search').focus(), a: () => $(state.calc.typed).focus(), s: () => $('swap').click() }[e.key.toLowerCase()];
  if (f) { e.preventDefault(); f(); }
});
addEventListener('hashchange', go); wide.addEventListener('change', go);
document.addEventListener('visibilitychange', refresh); addEventListener('online', refresh);
let resizing; new ResizeObserver(() => { clearTimeout(resizing); resizing = setTimeout(() => { if (history && document.body.dataset.view === 'history') drawChart(histRows(), +state.hist.side + 1); }, 80); }).observe($('chart'));

$('from').innerHTML = $('to').innerHTML = options();
$('h-code').innerHTML = options().replace(/<option value="MYR">.*?<\/option>/, '');
applyTheme(); drawQuotes(); go();
await Promise.all([getRates(), getHistory()]);
getMarket(); getBackup();
setInterval(refresh, 60_000);
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
