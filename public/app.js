import { round, decimalsOf, isRate, parseAmount, newest, fromBnm, pairOf, crossBank, crossLive, convert, stepOf, looksWrong, liveRate, liveDecimals } from './calc.js';
import { WORDS, LOCALE } from './lang.js';
import { roll } from './roll.js';
import { pad, busy, drawPad, setUpPad } from './pad.js';
import { setUpPicker } from './picker.js';
import { boc, isOld, keyedIn, loadBoc, setUpBoc } from './boc.js';

const $ = id => document.getElementById(id);
const CURRENCIES = {
  AUD: ['au', 'Australian dollar'], CAD: ['ca', 'Canadian dollar'], CNY: ['cn', 'Chinese yuan'], EUR: ['eu', 'Euro'], GBP: ['gb', 'British pound'], HKD: ['hk', 'Hong Kong dollar'],
  IDR: ['id', 'Indonesian rupiah'], JPY: ['jp', 'Japanese yen'], MYR: ['my', 'Malaysian ringgit'], SGD: ['sg', 'Singapore dollar'], THB: ['th', 'Thai baht'], USD: ['us', 'US dollar'],
  AED: ['ae', 'UAE dirham'], BND: ['bn', 'Brunei dollar'], CHF: ['ch', 'Swiss franc'], EGP: ['eg', 'Egyptian pound'], INR: ['in', 'Indian rupee'], KHR: ['kh', 'Cambodian riel'],
  KRW: ['kr', 'South Korean won'], MMK: ['mm', 'Myanmar kyat'], NPR: ['np', 'Nepalese rupee'], NZD: ['nz', 'New Zealand dollar'], PHP: ['ph', 'Philippine peso'],
  PKR: ['pk', 'Pakistani rupee'], SAR: ['sa', 'Saudi riyal'], TWD: ['tw', 'Taiwan dollar'], VND: ['vn', 'Vietnamese dong'],
};
const ALL = Object.keys(CURRENCIES), CODES = ALL.filter(c => c !== 'MYR');
const LISTED = ALL.slice(0, 12), OTHERS = ALL.slice(12); // the Rates tab starts with the first twelve, in this order
const PER = Object.fromEntries('CNY HKD IDR JPY THB AED INR KHR KRW MMK NPR PHP PKR SAR TWD VND'.split(' ').map(c => [c, 100])); // shown per 100, as on a bank's own screen
const RELEASES = ['0900', '1200', '1700'];
const lang = () => window.prefs.get('lang'), t = key => WORDS[lang()][key], nameOf = c => t('names')?.[c] ?? CURRENCIES[c][1];

const START = 'ringgitfx-start', start = { code: 'USD', amount: 100000 }; // what the app opens on, chosen in Settings
try { const s = JSON.parse(localStorage.getItem(START)); if (CODES.includes(s?.code)) start.code = s.code; if (s?.amount > 0) start.amount = s.amount; } catch { /* the usual start */ }
const opening = () => ({ give: 'MYR', get: start.code, amount: start.amount, special: null });
const deal = opening();
let sessions = null, offline = false;
let quotes = null; // live market rates: { rates per US dollar, at }
const PICK = 'ringgitfx-base';
let want = 'live';
try { const v = localStorage.getItem(PICK); if (['bnm', 'boc'].includes(v)) want = v; } catch { /* private mode */ }
/** Where the rates shown come from: live, bnm or boc. */
const source = () => (want === 'live' && !(quotes != null && Date.now() - quotes.at < 120e3) ? 'bnm' : want); // live but too old: back to Bank Negara
const isLive = () => source() === 'live', isBoc = () => source() === 'boc';
const RINGGIT = { unit: 1, buy: 1, mid: 1, sell: 1 };
const bnmOf = code => (code === 'MYR' ? RINGGIT : fromBnm(newest(sessions)?.rates[code], PER[code]));
const unitOf = code => bnmOf(code)?.unit ?? PER[code] ?? 1;
const bocOf = code => (code === 'MYR' ? RINGGIT : fromBnm(boc.rates[code]));
/** The bank's buying, middle and selling rate on the board that is showing. */
const boardOf = code => (isBoc() ? bocOf(code) : bnmOf(code));
const liveOf = code => { if (code === 'MYR') return 1; const b = bnmOf(code); return liveRate(quotes?.rates, code, b?.unit ?? PER[code], b?.mid); };
/** How the deal is quoted: `unit` of `one` costs so much of `other`. */
const quote = () => { const p = pairOf(deal.give, deal.get), ringgit = p.other === 'MYR'; return { ...p, ringgit, unit: ringgit ? boardOf(p.one)?.unit ?? unitOf(p.one) : 1 }; };
/** The rate the deal starts from: the live middle rate, or Bank Negara's or BOC's buying or selling. */
function baseRate() {
  const { one, other, divide, ringgit } = quote();
  if (isLive()) return ringgit ? liveOf(one) : liveOf(one) && liveOf(other) ? crossLive(quotes.rates, one, other) : null;
  return ringgit ? boardOf(one)?.[divide ? 'sell' : 'buy'] : crossBank(boardOf(one), boardOf(other), divide);
}

/* ---------- Showing ---------- */
const fmt = (n, d = 2) => n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtRate = (n, live = isLive()) => n.toLocaleString('en-US', { minimumFractionDigits: live ? liveDecimals(n) : 4, maximumFractionDigits: 6, useGrouping: false });
const flag = code => `assets/flags/${CURRENCIES[code][0]}.svg`;
const setSize = (el, text) => { for (const [name, over] of [['long', 10], ['xlong', 13], ['huge', 17]]) el.classList.toggle(name, text.length > over); };

/**
 * Shows a figure and, when it moved, flashes it green or red: half a second of colour, then a one second fade.
 * `key` says what the figure is, so changing currency or amount is not mistaken for a price move.
 */
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const isSmall = () => innerWidth <= 640 * window.prefs.scale(), bankNegara = () => t(isSmall() ? 'bankShort' : 'bank'); // short name where space is tight
function show(el, key, value, text) {
  const field = el.tagName === 'INPUT' ? 'value' : 'textContent', was = el.shown, face = el.parentNode.querySelector('.roll') ?? el;
  if (el[field] !== text) el[field] = text;
  if (face !== el && face.text !== text) { face.text = text; roll(face, text); }
  el.shown = { key, value, text };
  if (!was || was.key !== key || was.text === text || value == null || was.value == null || value === was.value) return;
  const move = value > was.value ? 'up' : 'down', on = { color: `var(--${move})`, backgroundColor: `var(--${move}-soft)` };
  el.dataset.move = move;
  el.flash?.cancel();
  el.flash = face.animate(calm.matches ? [on, on] : [on, { ...on, offset: 1 / 3 }, {}], { duration: 1500, easing: 'ease-out' });
}

/** When the BOC rates for these currencies were keyed in. `old`: not today, so they need keying in again. */
function bocStamp(codes, forDeal) {
  const { none, at, old } = keyedIn(codes.filter(c => c !== 'MYR'), forDeal), locale = LOCALE[lang()], zone = { timeZone: 'Asia/Kuala_Lumpur' };
  if (none || !at) return { old, text: t(none ? 'keyIn' : 'notToday') };
  const time = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', hour12: true, ...zone }).format(at);
  const timed = (at + 8 * 3600e3) % 864e5 !== 0; // midnight: only the day is known
  return { old, text: `${t('keyed')} ${old ? new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', ...zone }).format(at) : t('today')}${timed ? t('comma') + time : ''}` };
}
function stamp(rates) {
  const s = newest(sessions), day = o => new Intl.DateTimeFormat(LOCALE[lang()], { day: 'numeric', month: 'short', timeZone: 'UTC', ...o }).format(new Date(`${s.date}T00:00:00Z`));
  if (isLive()) {
    const time = new Intl.DateTimeFormat(LOCALE[lang()], { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true, timeZone: 'Asia/Kuala_Lumpur' }).format(quotes.at);
    return `${t('live')} ${time}${rates && s ? ` · ${bankNegara()} ${day()}${t('comma')}${t(s.key)}` : ''}`;
  }
  return s ? `${offline ? `${t('offline')} · ` : ''}${day({ year: 'numeric' })}${t('comma')}${t(s.key)}` : offline ? t('noConnection') : '';
}

/** Puts a currency on its button. A new one slides into place: up on one side and down on the other, so a swap looks like a trade. */
function showCurrency(side, code, from) {
  const button = $(`${side}-cur`), was = $(`${side}-code`).textContent;
  button.setAttribute('aria-label', `${button.closest('.box, .set').querySelector('label').textContent}: ${code}, ${nameOf(code)}`);
  if (was === code) return;
  $(`${side}-flag`).src = flag(code); $(`${side}-code`).textContent = code;
  if (was && !calm.matches) for (const part of ['flag', 'code']) $(`${side}-${part}`).animate([{ opacity: 0, transform: `translateY(${from}px)` }, {}], { duration: 320, easing: 'cubic-bezier(.22,1,.36,1)' });
}

function draw() {
  const { give, get: gets, amount, special } = deal, { one, other, divide, ringgit, unit } = quote(), live = isLive(), from = source();
  const base = baseRate(), rate = special ?? base, key = [from, give, gets, amount, special].join(), rateText = n => fmtRate(n, live || !ringgit);
  showCurrency('give', give, 8); showCurrency('get', gets, -8);
  const work = r => convert({ amount: amount ?? 0, gets, unit, rate: r, divide });
  const now = work(rate), plain = work(base), money = n => `${fmt(n, decimalsOf(gets))} ${gets}`;
  show($('get'), key, now, now == null ? '–' : fmt(now, decimalsOf(gets)));
  setSize($('get-num'), $('get').textContent); setSize($('amount-num'), $('amount').value);

  const name = { live: t('liveMarket'), bnm: bankNegara(), boc: 'BOC' }[from];
  $('rate-name').textContent = t(special ? 'special' : 'rate');
  $('rate-per').textContent = ringgit ? `${special ? '' : t(live ? 'middle' : divide ? 'selling' : 'buying') + t('comma')}${unit} ${one}` : special ? `${one}/${other}` : `1 ${one} ${t('in')} ${other}`; // the short form leaves room for Reset
  if (!busy('rate')) show($('rate'), key, rate, rate ? rateText(rate) : '');
  $('rate').placeholder = base ? rateText(base) : '';
  const wrong = Boolean(special && base && looksWrong(special, base));
  $('step').classList.toggle('wrong', wrong); $('rate').setAttribute('aria-invalid', wrong);
  for (const b of ['less', 'more']) $(b).disabled = !rate;

  $('reset').hidden = !special || !base;
  $('compare').classList.toggle('empty', !base); // always keeps its place, so nothing jumps while the rate is changed
  if (base) {
    const extra = round(now - plain, decimalsOf(gets));
    $('base-name').textContent = name;
    show($('bank-rate'), key, base, rateText(base)); show($('bank-get'), key, plain, money(plain));
    $('gain').className = wrong || extra < 0 ? 'bad' : extra > 0 ? 'good' : '';
    $('gain-name').textContent = t(wrong ? 'check' : extra < 0 ? 'less' : extra > 0 ? 'more' : 'difference');
    show($('gain-get'), key, extra, `${extra > 0 ? '+' : extra < 0 ? '−' : ''}${money(Math.abs(extra))}`);
  }
  showCurrency('start', start.code, 8); $('step-code').textContent = ringgit ? one : `${one}/${other}`;
  const places = Math.max(liveDecimals(base ?? 1), Math.round(-Math.log10(stepOf(base ?? 1, 'small'))));
  document.querySelectorAll('[data-pref=step]').forEach(b => { b.textContent = fmt(stepOf(base ?? 1, b.value), places); });
  document.querySelectorAll('.stamp').forEach(e => { e.querySelector('span').textContent = from === 'boc' ? '' : stamp(e.closest('#view-rates')); e.classList.toggle('off', offline && from === 'bnm'); });
  document.querySelectorAll('.keyed').forEach(e => {
    const forDeal = e.closest('#view-convert'), { old, text } = bocStamp(forDeal ? [give, gets] : offered(), forDeal);
    e.hidden = from !== 'boc' && e.matches('a'); e.classList.toggle('off', old); e.querySelector('span').textContent = text;
    if (e.matches('a')) e.setAttribute('aria-label', `${text}. ${t('keyIn')}`);
  });
  document.querySelectorAll('[data-base]').forEach(b => { b.setAttribute('aria-pressed', b.dataset.base === from); if (b.dataset.base === 'live') b.disabled = !quotes; if (b.dataset.base === 'bnm') b.textContent = bankNegara(); });
  drawPad();
}

/* The Rates tab and the currency lists: twelve currencies, and any others added on this device. */
const ADDED = 'ringgitfx-added';
let added = [];
try { added = JSON.parse(localStorage.getItem(ADDED)).filter((c, i, all) => OTHERS.includes(c) && all.indexOf(c) === i); } catch { /* none yet */ }
function setAdded(list) {
  added = list; try { localStorage.setItem(ADDED, JSON.stringify(added)); } catch { /* private mode */ }
  drawAll();
}
/** What the currency lists offer: the same as the Rates tab, in the same order, and always the one in use. */
const offered = () => [...new Set([...LISTED, ...added, deal.give, deal.get, start.code])];
function drawRates() {
  const live = isLive(), codes = [...LISTED, ...added], layout = [source(), isSmall(), lang(), ...codes].join();
  if ($('rows').dataset.layout !== layout) { // build the rows once, then only change the figures
    $('rows').dataset.layout = layout;
    $('heads').innerHTML = [t('currency'), ...(live ? [t('live'), bankNegara(), t('versus') + bankNegara()] : [t('buying'), t('middle'), t('selling')])].map(h => `<th scope="col">${h}</th>`).join('');
    $('rows').innerHTML = codes.map(c => `<tr data-code="${c}"><th scope="row"><span><img src="${flag(c)}" alt="" width="28" height="21"><span><b></b><small>${nameOf(c)}</small></span></span></th>${'<td><span></span></td>'.repeat(3)}</tr>`).join('');
    for (const b of $('others').children) b.setAttribute('aria-pressed', added.includes(b.dataset.code));
  }
  const mixed = isBoc() && codes.some(c => c !== 'MYR' && !isOld(c)); // some keyed in today: the others turn grey
  for (const row of $('rows').children) {
    const c = row.dataset.code, b = boardOf(c), unit = b?.unit ?? unitOf(c), [x, y, z] = row.querySelectorAll('td span'), put = (el, v, l = false) => show(el, c, v, v == null ? '–' : fmtRate(v, l));
    row.querySelector('b').textContent = `${unit > 1 ? `${unit} ` : ''}${c}`;
    if (!live) { row.classList.toggle('old', mixed && c !== 'MYR' && isOld(c)); put(x, b?.buy); put(y, b?.mid); put(z, b?.sell); continue; }
    const now = liveOf(c), move = now && b?.mid >= 0.1 ? round((now / b.mid - 1) * 100, 2) : null; // rupiah and dong: Bank Negara's figure is too rounded to compare
    put(x, now, true); put(y, b?.mid);
    show(z, c, move, move == null ? '–' : `${move > 0 ? '+' : move < 0 ? '−' : ''}${fmt(Math.abs(move))}%`);
    z.className = move > 0 ? 'up' : move < 0 ? 'down' : '';
  }
}
const drawAll = () => { draw(); drawRates(); board?.draw(); };
let board;

/* ---------- Typing and pressing ---------- */
/** Adds the commas to a typed amount. "100k" becomes 100,000. */
function tidy(text) {
  let t = text.toLowerCase().replace(/[^\d.km]/g, '');
  if (/[km]/.test(t)) t = String(parseAmount(t) ?? t.replace(/[km]/g, ''));
  const [whole, ...rest] = t.split('.');
  const digits = whole.slice(0, 12).replace(/^0+(?=\d)/, '');
  return digits.replace(/\B(?=(\d{3})+$)/g, ',') + (rest.length ? `.${rest.join('').slice(0, 2)}` : '');
}
/** The same while typing on a keyboard, keeping the cursor where it was. */
function tidyAmount(el) {
  const right = el.value.slice(el.selectionStart).replace(/[^\d.]/g, '').length;
  el.value = tidy(el.value);
  let i = el.value.length;
  for (let n = 0; i > 0 && n < right; i--) if (el.value[i - 1] !== ',') n++;
  if (el.value[i - 1] === ',') i--; // before the comma, so backspace always removes a digit
  el.setSelectionRange(i, i);
}
const setSpecial = r => { deal.special = isRate(r) && r !== baseRate() ? r : null; };
const press = way => {
  const base = baseRate(), now = deal.special ?? base;
  if (!now) return;
  setSpecial(round(now + way * stepOf(base ?? now, window.prefs.get('step')), 6)); $('rate').blur(); if (pad.id === 'rate') pad.fresh = true; draw();
};
const on = (id, type, fn) => $(id).addEventListener(type, fn);
/**
 * A tapped figure is not highlighted: it turns grey with the cursor at its end. The first key then starts a new figure,
 * while backspace, an arrow key or a second tap changes the one that is there.
 */
function editable(id) {
  const el = $(id); let old = null, again = false;
  const fresh = yes => { old = yes ? el.value : null; el.classList.toggle('fresh', yes); };
  const toEnd = () => { if (el.selectionStart === el.selectionEnd) el.setSelectionRange(el.value.length, el.value.length); };
  on(id, 'focus', () => { if (el.readOnly) return; fresh(el.value !== ''); el.setSelectionRange(el.value.length, el.value.length); setTimeout(() => { if (old) toEnd(); }, 60); }); // a phone may move the cursor to the finger just after
  on(id, 'pointerdown', () => { again = document.activeElement === el; });
  on(id, 'click', () => { if (again) fresh(false); else toEnd(); });
  on(id, 'input', () => {
    const at = el.selectionStart, from = at - (el.value.length - (old ?? '').length);
    if (old && from >= 0 && from < at && el.value.slice(0, from) + el.value.slice(at) === old) { el.value = el.value.slice(from, at); toEnd(); } // keep only what was typed
    fresh(false);
  });
  on(id, 'keydown', e => { if (e.key === 'Enter') el.blur(); else if (/^(Arrow|Home|End)/.test(e.key)) fresh(false); });
  on(id, 'blur', () => fresh(false));
}
for (const id of ['amount', 'rate', 'start-amount']) editable(id); // before the listeners below, which read the figure
const typedAmount = () => { deal.amount = parseAmount($('amount').value); draw(); };
const tidyRate = text => { const [whole, ...rest] = text.replace(/[^\d.]/g, '').split('.'); return (whole + (rest.length ? `.${rest.join('')}` : '')).slice(0, 10); };
const typedRate = el => { el.value = tidyRate(el.value); setSpecial(parseAmount(el.value)); draw(); };
on('amount', 'input', e => { tidyAmount(e.target); typedAmount(); });
on('rate', 'input', e => typedRate(e.target));
on('rate', 'blur', draw);
on('less', 'click', () => press(-1));
on('more', 'click', () => press(1));
on('reset', 'click', () => { deal.special = null; if (pad.id === 'rate') pad.fresh = true; draw(); });
document.querySelectorAll('[data-base]').forEach(b => b.addEventListener('click', () => {
  want = b.dataset.base; try { localStorage.setItem(PICK, b.dataset.base); } catch { /* fine */ }
  setSpecial(deal.special); drawAll();
}));
$('others').innerHTML = OTHERS.map(c => `<button type="button" data-code="${c}"><img src="${flag(c)}" alt="" width="22" height="16">${c}</button>`).join('');
on('others', 'click', e => { const c = e.target.closest('button')?.dataset.code; if (c) setAdded(added.includes(c) ? added.filter(x => x !== c) : [...added, c]); });
on('add', 'click', () => { const open = $('others').hidden; $('others').hidden = !open; $('add').setAttribute('aria-expanded', open); if (open) $('others').scrollIntoView({ block: 'nearest' }); });
on('swap', 'click', () => { [deal.give, deal.get] = [deal.get, deal.give]; deal.special = null; draw(); });
const pickFor = (side, across) => code => {
  if (code === deal[side]) return;
  if (code === deal[across]) deal[across] = deal[side]; // picking the other side's currency turns the deal around
  deal[side] = code; deal.special = null; draw();
};
function go() {
  const view = ['rates', 'settings', 'boc'].find(v => location.hash === `#${v}`) ?? 'convert', was = document.body.dataset.view;
  if (view === 'boc' && was !== 'boc' && window.started) cameFrom = was;
  document.body.dataset.view = view;
  document.querySelectorAll('nav a').forEach(a => (a.hash === `#${view === 'boc' ? 'settings' : view}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  closePad?.(); closePicker?.(); scrollTo(0, 0);
  if (!window.started || view === was) return;
  if (view === 'boc') $('boc-h').focus({ preventScroll: true }); // a keyboard or screen reader carries on from here
  else if (was === 'boc') [...document.querySelectorAll('a[href="#boc"]')].find(a => a.getClientRects().length)?.focus({ preventScroll: true });
}
let closePad, closePicker, cameFrom = 'settings';
const goBack = () => { location.hash = cameFrom; go(); };
addEventListener('hashchange', go);

/* Settings: language, colours and text size (kept by theme.js) */
const fixed = [...document.querySelectorAll('[data-t], [data-a]')].map(el => ({ el, key: el.dataset.t ?? el.dataset.a, aria: !el.dataset.t, english: el.dataset.t ? el.textContent : el.getAttribute('aria-label') }));
/** Puts the chosen language on everything that does not change with the rates. */
function putWords() {
  document.documentElement.lang = { en: 'en', ms: 'ms', zh: 'zh-Hans' }[lang()]; document.title = `RinggitFX – ${t('tagline')}`;
  for (const { el, key, aria, english } of fixed) { const text = (lang() === 'en' ? english : t(key) ?? english).replace('{bank}', bankNegara()); if (aria) el.setAttribute('aria-label', text); else el.textContent = text; }
  for (const b of $('others').children) b.setAttribute('aria-label', nameOf(b.dataset.code));
  prefs.forEach(b => b.setAttribute('aria-pressed', b.value === window.prefs.get(b.dataset.pref)));
  document.documentElement.classList.remove('wait');
}
const prefs = [...document.querySelectorAll('[data-pref]')];
prefs.forEach(b => b.addEventListener('click', () => { window.prefs.set(b.dataset.pref, b.value); putWords(); drawAll(); }));

/** Remembers what the app opens on, and shows it on Convert at once. */
function setStart(change) {
  Object.assign(start, change); try { localStorage.setItem(START, JSON.stringify(start)); } catch { /* private mode */ }
  Object.assign(deal, opening()); putAmounts(); draw();
}
const putAmounts = () => { for (const [id, n] of [['amount', deal.amount], ['start-amount', start.amount]]) if (!busy(id)) $(id).value = n == null ? '' : n.toLocaleString('en-US', { maximumFractionDigits: 2 }); };
const typedStart = () => { const n = parseAmount($('start-amount').value); if (n) setStart({ amount: n }); };
on('start-amount', 'input', e => { tidyAmount(e.target); typedStart(); });
const leftStart = () => { if (parseAmount($('start-amount').value)) putAmounts(); else setStart({ amount: 100000 }); }; // left empty: the usual start
on('start-amount', 'blur', leftStart);
putAmounts();
closePicker = setUpPicker({
  give: { now: () => deal.give, codes: offered, pick: pickFor('give', 'get') },
  get: { now: () => deal.get, codes: offered, pick: pickFor('get', 'give') },
  start: { now: () => start.code, codes: () => offered().filter(c => c !== 'MYR'), pick: code => setStart({ code }) },
}, flag, nameOf);
board = setUpBoc({
  all: CODES, codes: () => offered().filter(c => c !== 'MYR'), unitOf, guide: c => bnmOf(c)?.mid, flag, name: nameOf, t, editable, tidy: tidyRate,
  saved: () => { setSpecial(deal.special); draw(); drawRates(); setTimeout(() => { if (document.body.dataset.view === 'boc') goBack(); }, 750); }, // long enough to see the tick
});
on('back', 'click', goBack);
loadBoc().then(drawAll);
const byPad = then => el => { el.value = tidy(el.value); then(); }, box = $('amount').closest('.box'), line = $('start-amount').closest('.set');
closePad = setUpPad({
  amount: { zone: box, see: box, typed: byPad(typedAmount) },
  rate: { zone: document.querySelector('.rate'), see: $('compare'), typed: typedRate, left: draw },
  'start-amount': { zone: line, see: line, typed: byPad(typedStart), left: leftStart },
  ...board.figures,
});

/* ---------- Getting the rates ---------- */
const giveUp = ms => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; }; // AbortSignal.timeout, for older phones too
async function getRates() {
  try {
    const res = await fetch('data/latest.json', { cache: 'no-cache', signal: giveUp(15000) });
    if (!res.ok) throw new Error(res.status);
    const next = (await res.json()).sessions;
    offline = res.headers.get('x-from-cache') === '1';
    for (const [k, v] of Object.entries(sessions ?? {})) if (v.date > (next[k]?.date ?? '')) next[k] = v; // keep anything newer
    sessions = next;
  } catch { offline = true; }
  drawAll();
}
/**
 * Second route to the same Bank Negara numbers: Malaysia's open data portal, which a page may read directly.
 * Used only when the first copy may be behind. It allows four calls a minute, so at most three every 15 minutes.
 */
const TRIED = 'ringgitfx-backup-at';
let triedAt = 0;
try { triedAt = +localStorage.getItem(TRIED) || 0; } catch { /* private mode */ }
async function getBackup() {
  const now = new Date(), kl = o => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur', ...o }).format(now);
  const today = kl(), hour = +kl({ hour: '2-digit', hourCycle: 'h23' });
  const behind = offline || !(newest(sessions)?.date >= today) || (hour >= 17 && !(sessions['1700']?.date >= today));
  if (!behind || Date.now() - triedAt < 15 * 60e3) return;
  triedAt = Date.now(); try { localStorage.setItem(TRIED, triedAt); } catch { /* fine */ }
  const next = { ...sessions }; let better = false;
  await Promise.all(RELEASES.map(async key => {
    try {
      const res = await fetch(`https://api.data.gov.my/data-catalogue/?id=exchangerates_daily_${key}&sort=-date&limit=3`, { signal: giveUp(12000), credentials: 'omit', referrerPolicy: 'no-referrer' });
      const by = Object.fromEntries((await res.json()).map(r => [r.rate_type, r])), date = by.buying?.date;
      if (!/^\d{4}-\d\d-\d\d$/.test(date) || date !== by.selling?.date || date <= (next[key]?.date ?? '')) return;
      const rates = {};
      for (const c of CODES) {
        const k = c.toLowerCase(), u = newest(sessions)?.rates[c]?.[0] ?? 1, [b, m, s] = [by.buying[k], by.middle?.[k], by.selling[k]];
        if (isRate(b) && isRate(s)) rates[c] = [u, round(b * u, 6), isRate(m) ? round(m * u, 6) : null, round(s * u, 6)];
      }
      if (rates.USD) { next[key] = { date, rates }; better = true; }
    } catch { /* the first copy stays */ }
  }));
  if (better) { sessions = next; offline = false; drawAll(); }
}
/** Live market rates, asked for every 10 seconds. Our own address first; the GitHub copy has none, so it asks Coinbase directly. */
let liveFrom = ['data/live.json', 'https://api.coinbase.com/v2/exchange-rates?currency=USD'], asking = false;
async function getLive() {
  if (document.hidden || asking) return;
  asking = true;
  for (const url of liveFrom) {
    try {
      const res = await fetch(url, { cache: 'no-store', signal: giveUp(8000), credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (res.status === 404) liveFrom = liveFrom.filter(u => u !== url);
      const { rates } = (await res.json()).data;
      if (+rates.MYR > 0) { quotes = { rates, at: Date.now() }; break; }
    } catch { /* try the next one */ }
  }
  asking = false;
  drawAll();
}

/* ---------- Updating itself ---------- */
const VERSION = 'c1737ef879'; // filled in by tools/version.mjs when publishing
const DEAL = 'ringgitfx-deal', UPDATED = 'ringgitfx-updated';
/** Loads the page again and carries the current deal over. */
function again() { try { sessionStorage.setItem(DEAL, JSON.stringify({ ...deal, typed: $('amount').value })); } catch { /* private mode */ } location.reload(); }
/** Loads a newly published version, and carries the current deal over. Waits while someone is typing, unless the app was just reopened. */
async function update(reopened = false) {
  const typing = () => !reopened && (pad.id !== null || document.documentElement.dataset.sheet || document.activeElement?.matches('input, select'));
  if (document.hidden || typing()) return;
  try {
    const { version } = await (await fetch('version.json', { cache: 'no-store', signal: giveUp(8000) })).json();
    if (!version || version === VERSION || typing()) return;
    const [last, at] = (sessionStorage.getItem(UPDATED) ?? '').split(' ');
    if (last === version && Date.now() - at < 3 * 60e3) return; // already tried a moment ago: never reload in circles
    sessionStorage.setItem(UPDATED, `${version} ${Date.now()}`);
    again();
  } catch { /* offline, or storage is blocked: the next opening gets it */ }
}
try { // the deal from before an update
  const d = JSON.parse(sessionStorage.getItem(DEAL)); sessionStorage.removeItem(DEAL);
  const [give, get] = d?.code ? (d.givesRinggit === false ? [d.code, 'MYR'] : ['MYR', d.code]) : [d?.give, d?.get]; // `code`: saved by a version from before 23 December
  if (ALL.includes(give) && ALL.includes(get) && give !== get) {
    Object.assign(deal, { give, get, amount: d.amount >= 0 ? d.amount : null, special: isRate(d.special) ? d.special : null });
    $('amount').value = d.typed ?? (d.amount == null ? '' : d.amount.toLocaleString('en-US', { maximumFractionDigits: 2 })); tidyAmount($('amount'));
  }
} catch { /* start fresh */ }

const refresh = async () => { if (!document.hidden) { update(); await getRates(); await getBackup(); } };
const wake = () => { getLive(); refresh(); };

putWords(); go(); draw(); wake();
setInterval(getLive, 10e3);
setInterval(refresh, 60e3);
document.addEventListener('visibilitychange', () => { if (want === 'boc') drawAll(); wake(); update(true); });
addEventListener('online', wake);
let wasSmall = isSmall();
addEventListener('resize', () => { if (isSmall() !== wasSmall) { wasSmall = isSmall(); putWords(); drawAll(); } }); // turned sideways, unfolded or resized
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
window.started = true; // theme.js loads the page again if this is never reached
