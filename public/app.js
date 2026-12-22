import { round, decimalsOf, isRate, parseAmount, newest, fromBnm, sideFor, convert, stepOf, looksWrong } from './calc.js';

const $ = id => document.getElementById(id);
const CURRENCIES = {
  USD: ['us', 'US dollar'], SGD: ['sg', 'Singapore dollar'], EUR: ['eu', 'Euro'], GBP: ['gb', 'British pound'], AUD: ['au', 'Australian dollar'],
  JPY: ['jp', 'Japanese yen'], CNY: ['cn', 'Chinese yuan'], HKD: ['hk', 'Hong Kong dollar'], THB: ['th', 'Thai baht'], IDR: ['id', 'Indonesian rupiah'], CAD: ['ca', 'Canadian dollar'],
  AED: ['ae', 'UAE dirham'], BND: ['bn', 'Brunei dollar'], CHF: ['ch', 'Swiss franc'], EGP: ['eg', 'Egyptian pound'], INR: ['in', 'Indian rupee'], KHR: ['kh', 'Cambodian riel'],
  KRW: ['kr', 'South Korean won'], MMK: ['mm', 'Myanmar kyat'], NPR: ['np', 'Nepalese rupee'], NZD: ['nz', 'New Zealand dollar'], PHP: ['ph', 'Philippine peso'],
  PKR: ['pk', 'Pakistani rupee'], SAR: ['sa', 'Saudi riyal'], TWD: ['tw', 'Taiwan dollar'], VND: ['vn', 'Vietnamese dong'],
};
const CODES = Object.keys(CURRENCIES);
const RELEASES = { '0900': '9:00 am', '1200': '12:00 noon', '1700': '5:00 pm' };

const deal = { code: 'USD', givesRinggit: true, amount: 100000, special: null };
let sessions = null, offline = false;

/* ---------- Showing ---------- */
const fmt = (n, d = 2) => n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtRate = n => n.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 6, useGrouping: false });
const flag = code => `assets/flags/${code === 'MYR' ? 'my' : CURRENCIES[code][0]}.svg`;
const setSize = (el, text) => { el.classList.toggle('long', text.length > 11); el.classList.toggle('xlong', text.length > 15); };

function stamp() {
  const s = newest(sessions);
  if (!s) return offline ? 'No connection' : '';
  const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${s.date}T00:00:00Z`));
  return `${offline ? 'Offline · ' : ''}${day}, ${RELEASES[s.key]}`;
}

function draw() {
  const { code, givesRinggit, amount, special } = deal;
  const bnm = fromBnm(newest(sessions)?.rates[code]), side = sideFor(givesRinggit), bank = bnm?.[side], rate = special ?? bank;
  const gets = givesRinggit ? code : 'MYR';
  for (const [box, c] of [['give', givesRinggit ? 'MYR' : code], ['get', gets]]) {
    $(`${box}-flag`).src = flag(c); $(`${box}-code`).textContent = c;
    $(`${box}-cur`).classList.toggle('fixed', c === 'MYR'); $(`${box}-pick`).disabled = c === 'MYR'; $(`${box}-pick`).value = code;
  }
  const work = r => convert({ amount: amount ?? 0, code, unit: bnm?.unit, rate: r, givesRinggit });
  const now = work(rate), plain = work(bank), money = n => `${fmt(n, decimalsOf(gets))} ${gets}`;
  $('get').textContent = now == null ? '–' : fmt(now, decimalsOf(gets));
  setSize($('get'), $('get').textContent); setSize($('amount'), $('amount').value);

  $('rate-name').textContent = special ? 'Special rate' : 'Bank Negara rate';
  $('rate-per').textContent = `${side === 'sell' ? 'Selling' : 'Buying'}, ${bnm?.unit ?? 1} ${code}`;
  if (document.activeElement !== $('rate')) $('rate').value = rate ? fmtRate(rate) : '';
  $('rate').placeholder = bank ? fmtRate(bank) : '';
  const wrong = Boolean(special && bank && looksWrong(special, bank));
  $('step').classList.toggle('wrong', wrong); $('rate').setAttribute('aria-invalid', wrong);
  for (const b of ['less', 'more']) $(b).disabled = !rate;

  $('compare').hidden = $('reset').hidden = !special || !bank;
  if (special && bank) {
    const extra = round(now - plain, decimalsOf(gets));
    $('bank-rate').textContent = fmtRate(bank); $('bank-get').textContent = money(plain);
    $('gain').className = wrong || extra < 0 ? 'bad' : 'good';
    $('gain-name').textContent = wrong ? 'Check the rate' : extra < 0 ? 'Customer gets less' : 'Customer gets more';
    $('gain-get').textContent = `${extra > 0 ? '+' : extra < 0 ? '−' : ''}${money(Math.abs(extra))}`;
  }
  document.querySelectorAll('.stamp').forEach(e => { e.textContent = stamp(); e.classList.toggle('off', offline); });
}

function drawRates() {
  const s = newest(sessions);
  $('rows').innerHTML = CODES.filter(c => s?.rates[c]).map(c => {
    const r = fromBnm(s.rates[c]);
    return `<tr><th scope="row"><span><img src="${flag(c)}" alt="" width="28" height="21"><span><b>${r.unit > 1 ? `${r.unit} ` : ''}${c}</b><small>${CURRENCIES[c][1]}</small></span></span></th><td>${fmtRate(r.buy)}</td><td>${fmtRate(r.mid)}</td><td>${fmtRate(r.sell)}</td></tr>`;
  }).join('');
}

/* ---------- Typing and pressing ---------- */
/** Adds the commas while typing and keeps the cursor where it was. "100k" becomes 100,000. */
function tidyAmount(el) {
  const right = el.value.slice(el.selectionStart).replace(/[^\d.]/g, '').length;
  let t = el.value.toLowerCase().replace(/[^\d.km]/g, '');
  if (/[km]/.test(t)) t = String(parseAmount(t) ?? t.replace(/[km]/g, ''));
  const [whole, ...rest] = t.split('.');
  const digits = whole.slice(0, 12).replace(/^0+(?=\d)/, '');
  el.value = digits.replace(/\B(?=(\d{3})+$)/g, ',') + (rest.length ? `.${rest.join('').slice(0, 2)}` : '');
  let i = el.value.length;
  for (let n = 0; i > 0 && n < right; i--) if (el.value[i - 1] !== ',') n++;
  if (el.value[i - 1] === ',') i--; // before the comma, so backspace always removes a digit
  el.setSelectionRange(i, i);
}
const setSpecial = r => { const row = newest(sessions)?.rates[deal.code], bank = fromBnm(row)?.[sideFor(deal.givesRinggit)]; deal.special = isRate(r) && r !== bank ? r : null; };
const press = way => {
  const bank = fromBnm(newest(sessions)?.rates[deal.code])?.[sideFor(deal.givesRinggit)], now = deal.special ?? bank;
  if (!now) return;
  setSpecial(round(now + way * stepOf(bank), 6)); $('rate').blur(); draw();
};
const on = (id, type, fn) => $(id).addEventListener(type, fn);
on('amount', 'input', e => { tidyAmount(e.target); deal.amount = parseAmount(e.target.value); draw(); });
on('rate', 'input', e => { e.target.value = e.target.value.replace(/[^\d.]/g, ''); setSpecial(parseAmount(e.target.value)); draw(); });
on('rate', 'blur', draw);
for (const id of ['amount', 'rate']) { on(id, 'focus', e => e.target.select()); on(id, 'keydown', e => { if (e.key === 'Enter') e.target.blur(); }); }
on('less', 'click', () => press(-1));
on('more', 'click', () => press(1));
on('reset', 'click', () => { deal.special = null; draw(); });
on('swap', 'click', () => { deal.givesRinggit = !deal.givesRinggit; deal.special = null; draw(); });
for (const id of ['give-pick', 'get-pick']) {
  $(id).innerHTML = CODES.map(c => `<option value="${c}">${c} – ${CURRENCIES[c][1]}</option>`).join('');
  on(id, 'change', e => { deal.code = e.target.value; deal.special = null; draw(); });
}
function go() {
  const view = location.hash === '#rates' ? 'rates' : 'convert';
  document.body.dataset.view = view;
  document.querySelectorAll('nav a').forEach(a => (a.hash === `#${view}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  scrollTo(0, 0);
}
addEventListener('hashchange', go);

/* ---------- Getting the rates ---------- */
async function getRates() {
  try {
    const res = await fetch('data/latest.json', { cache: 'no-cache', signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(res.status);
    const next = (await res.json()).sessions;
    offline = res.headers.get('x-from-cache') === '1';
    for (const [k, v] of Object.entries(sessions ?? {})) if (v.date > (next[k]?.date ?? '')) next[k] = v; // keep anything newer
    sessions = next;
  } catch { offline = true; }
  draw(); drawRates();
}
/**
 * Second route to the same Bank Negara numbers: Malaysia's open data portal, which a page may read directly.
 * Used only when the first copy may be behind. It allows four calls a minute, so at most three every 15 minutes.
 */
const TRIED = 'tukar-backup-at';
let triedAt = 0;
try { triedAt = +localStorage.getItem(TRIED) || 0; } catch { /* private mode */ }
async function getBackup() {
  const now = new Date(), kl = o => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur', ...o }).format(now);
  const today = kl(), hour = +kl({ hour: '2-digit', hourCycle: 'h23' });
  const behind = offline || !(newest(sessions)?.date >= today) || (hour >= 17 && !(sessions['1700']?.date >= today));
  if (!behind || Date.now() - triedAt < 15 * 60e3) return;
  triedAt = Date.now(); try { localStorage.setItem(TRIED, triedAt); } catch { /* fine */ }
  const next = { ...sessions }; let better = false;
  await Promise.all(Object.keys(RELEASES).map(async key => {
    try {
      const res = await fetch(`https://api.data.gov.my/data-catalogue/?id=exchangerates_daily_${key}&sort=-date&limit=3`, { signal: AbortSignal.timeout(12000), credentials: 'omit', referrerPolicy: 'no-referrer' });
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
  if (better) { sessions = next; offline = false; draw(); drawRates(); }
}
const refresh = async () => { if (!document.hidden) { await getRates(); await getBackup(); } };

go(); draw(); refresh();
setInterval(refresh, 60e3);
document.addEventListener('visibilitychange', refresh);
addEventListener('online', refresh);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
