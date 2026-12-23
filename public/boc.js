// BOC, the bank's own rates. They are not online anywhere, so they are keyed in by hand each day and kept on this device only.
import { isRate, middleOf, parseAmount } from './calc.js';

const $ = id => document.getElementById(id), KEY = 'ringgitfx-boc', DRAFT = 'ringgitfx-boc-draft', KINDS = ['buy', 'mid', 'sell'];
const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const write = (key, v) => { try { if (v) localStorage.setItem(key, JSON.stringify(v)); else localStorage.removeItem(key); } catch { /* private mode */ } };
const day = at => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(at), isToday = at => Boolean(at) && day(at) === day(Date.now());
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/** `rates`: { USD: [unit, buying, middle, selling, when it was keyed in] } */
export const boc = { rates: {} };
/** When these currencies were keyed in: `at`, and `old` when that is not today. For a deal the oldest counts, for a list the newest. `none`: a rate is missing. */
export function keyedIn(codes, deal) {
  const times = codes.filter(c => boc.rates[c]).map(c => boc.rates[c][4] ?? 0);
  if (!times.length || (deal && times.length < codes.length)) return { none: true, old: true };
  const at = Math[deal ? 'min' : 'max'](...times);
  return { at, old: !isToday(at) };
}
export const isOld = code => !isToday(boc.rates[code]?.[4]);
/** Reads the rates saved on this device, and the starting rates for those not keyed in yet. The bank gave those on `day`: midnight stands for "that day, time not known". */
export async function loadBoc() {
  boc.rates = read(KEY)?.rates ?? {};
  const kept = Object.values(boc.rates);
  if (kept.length && kept.every(r => r[4])) return;
  try {
    const res = await fetch('boc-start.json', { cache: 'no-cache' }), start = res.ok && await res.json(), first = !Object.keys(boc.rates).length;
    if (start) for (const [c, r] of Object.entries(start.rates)) if (first || (boc.rates[c] && !boc.rates[c][4])) boc.rates[c] = [...r, Date.parse(`${start.day}T00:00+08:00`) || null];
  } catch { /* none: the page is empty until they are keyed in */ }
}

/**
 * The page to key them in: a row for each currency, in the order of the bank's own screen. A figure is grey until it is typed, or passed with the arrow, that day.
 * `codes`: which to show. `unitOf`: how many each rate is for. `guide`: a middle rate to catch typing mistakes. `saved`: called after saving.
 */
export function setUpBoc({ all, codes, unitOf, guide, flag, name, t, editable, tidy, saved }) {
  const id = (c, kind) => `boc-${c}-${kind}`, cell = (c, kind) => $(id(c, kind)).closest('.cell'), row = c => $('boc-rows').querySelector(`[data-code=${c}]`);
  const texts = c => KINDS.map(k => $(id(c, k)).value), cells = c => texts(c).map(parseAmount), wordFor = k => t({ buy: 'buying', mid: 'middle', sell: 'selling' }[k]);
  const blank = () => ({ day: day(Date.now()), rows: {} });
  let draft = read(DRAFT), anyway = false; // rows: { USD: { v: what is in the boxes, own: the middle was typed by hand, seen: typed or passed } }
  if (!draft?.rows) draft = blank();

  $('boc-rows').innerHTML = all.map(c => `<div class="line" data-code="${c}"><span class="who"><img src="${flag(c)}" alt="" width="28" height="21"><span><b>${c}</b><small></small></span></span>${KINDS.map(k => `<label class="cell ${k}"><span class="num"><input id="${id(c, k)}" inputmode="decimal" autocomplete="off" enterkeyhint="next" placeholder="–"><span class="mark" aria-hidden="true"><span></span><i></i></span></span></label>`).join('')}</div>`).join('');

  /** Marks a figure as looked at today, and keeps what is typed even if the app is closed. */
  const keep = (c, k) => {
    if (draft.day !== day(Date.now())) draw(); // the first key of a new day
    const r = draft.rows[c] ?? (draft.rows[c] = { own: false, seen: [] });
    r.v = texts(c); if (!r.seen.includes(k)) r.seen.push(k);
    write(DRAFT, draft); cell(c, k).classList.remove('old');
  };
  const apart = (n, from) => (from ? Math.abs(n / from - 1) : 0);
  /** What is wrong with a row: `bad`, the boxes to turn red, and `sure` when it cannot be right. `pair`: buying and selling are both in, so compare them. */
  const check = (c, pair = true) => {
    const [b, m, s] = cells(c), was = boc.rates[c], near = guide(c), bad = new Set(); let sure = false;
    const wrong = (k, certain) => { bad.add(k); sure = sure || certain; };
    if (!draft.rows[c] || (b == null && s == null)) return { bad, sure };
    for (const [k, n, i] of [['buy', b, 1], ['sell', s, 3]]) {
      if (n == null) { if (pair) wrong(k, true); }
      else if (!isRate(n) || (near && (n > near * 1.5 || n < near / 1.5))) wrong(k, true); // a slipped decimal point
      else if (apart(n, was?.[i]) > 0.03 || apart(n, near) > 0.1) wrong(k, false);
    }
    if (pair && b != null && s != null) {
      if (b >= s) { wrong('buy', true); wrong('sell', true); }
      else if (draft.rows[c].own && m != null && (m < b || m > s)) wrong('mid', true);
      else if (!bad.size && was && Math.abs((s - b) / (was[3] - was[1]) - 1) > 0.3) wrong(apart(b, was[1]) > apart(s, was[3]) ? 'buy' : 'sell', false); // the gap between them hardly changes: two digits swapped
    }
    return { bad, sure };
  };
  /** Turns boxes red. While a figure is being typed, red only goes away. */
  const mark = (c, pair, typing) => {
    const { bad } = check(c, pair);
    for (const k of KINDS) { const box = cell(c, k), wrong = bad.has(k) && (!typing || (k !== typing && box.classList.contains('wrong'))); box.classList.toggle('wrong', wrong); $(id(c, k)).setAttribute('aria-invalid', wrong); }
  };
  const typedRows = () => codes().filter(c => draft.rows[c]);

  const button = () => {
    const some = typedRows().length > 0, rest = !some && !keyedIn(codes()).old, save = $('save');
    save.disabled = !some; save.classList.toggle('rest', rest);
    save.querySelector('span').textContent = t(rest ? 'saved' : anyway ? 'anyway' : $('boc-rows').querySelector('.line:not([hidden]) .wrong') ? 'checkRed' : 'save');
  };
  /** Puts a figure in its box, smaller when it is long. */
  const fit = el => el.parentNode.classList.toggle('long', el.value.length > 7);
  /** Puts the figures in, except where someone is typing. */
  const draw = () => {
    if (draft.day !== day(Date.now())) { draft = blank(); write(DRAFT, null); } // yesterday's unfinished typing
    const show = codes();
    for (const c of all) {
      row(c).hidden = !show.includes(c); if (row(c).hidden) continue;
      if (!draft.rows[c]) mark(c); // nothing typed, so nothing red
      const unit = unitOf(c), r = draft.rows[c], values = r?.v ?? KINDS.map((k, i) => String(boc.rates[c]?.[i + 1] ?? '')), old = isOld(c);
      row(c).querySelector('small').textContent = unit > 1 ? `${t('per')} ${unit}` : '';
      KINDS.forEach((k, i) => {
        const el = $(id(c, k)); el.setAttribute('aria-label', `${name(c)}, ${wordFor(k)}`);
        if (document.activeElement !== el && !el.parentNode.classList.contains('on') && el.value !== values[i]) el.value = values[i];
        fit(el); cell(c, k).classList.toggle('old', k !== 'mid' && old && !r?.seen.includes(k));
      });
    }
    button();
  };
  const between = (c, b, s) => middleOf(b, s, boc.rates[c]?.slice(1, 4));
  /** Fills in the middle, unless it was typed by hand. Only when a figure is finished: at every key it would jump about. */
  const middle = c => {
    const [b, , s] = cells(c), r = draft.rows[c], mid = $(id(c, 'mid'));
    if (!r || r.own || (b != null && s != null && !(isRate(b) && b < s))) return;
    mid.value = b == null || s == null ? '' : String(between(c, b, s)); fit(mid); r.v = texts(c); write(DRAFT, draft);
  };
  const typed = (c, k) => {
    const el = $(id(c, k)); el.value = tidy(el.value); fit(el); anyway = false; $('save').classList.remove('now');
    keep(c, k); if (k === 'mid') { draft.rows[c].own = el.value !== ''; write(DRAFT, draft); }
    mark(c, true, k); button();
  };
  /** Buying is compared with selling only once selling has been typed too. */
  const left = (c, k) => { middle(c); mark(c, k !== 'buy' || Boolean(draft.rows[c]?.seen.includes('sell'))); button(); };
  /** The arrow: this figure is right for today, even if it has not changed. */
  const passed = (c, k) => { if ($(id(c, k)).value) { keep(c, k); button(); } };
  /** Buying, then selling, then the next currency. Middle fills itself in, so it is passed over. */
  const next = (c, k) => { if (k !== 'sell') return id(c, 'sell'); const list = codes(), after = list[list.indexOf(c) + 1]; return after ? id(after, 'buy') : null; };

  $('save').addEventListener('click', () => {
    const rows = typedRows(), say = () => { $('say').textContent = $('save').textContent.trim(); };
    rows.forEach(c => mark(c));
    const wrong = rows.map(c => [c, check(c)]).filter(([, r]) => r.bad.size), sure = wrong.some(([, r]) => r.sure);
    if (wrong.length && (sure || !anyway)) { // stop once and show the first one. What cannot be right is never saved
      anyway = !sure; button(); say();
      row(wrong[0][0]).scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' });
      return;
    }
    const at = Date.now();
    for (const c of rows) { const [b, m, s] = cells(c); if (isRate(b) && isRate(s)) boc.rates[c] = [unitOf(c), b, draft.rows[c].own && m ? m : between(c, b, s), s, at]; else delete boc.rates[c]; }
    write(KEY, boc); draft = blank(); write(DRAFT, null); anyway = false;
    $('save').classList.add('now'); draw(); say(); saved();
  });

  const figures = {};
  for (const c of all) for (const k of KINDS) {
    const el = $(id(c, k)); editable(id(c, k));
    el.addEventListener('input', () => typed(c, k));
    el.addEventListener('blur', () => left(c, k));
    el.addEventListener('keydown', e => { if (e.key !== 'Enter') return; e.preventDefault(); passed(c, k); $(next(c, k) ?? 'save').focus(); });
    figures[id(c, k)] = { zone: cell(c, k), see: row(c), typed: () => typed(c, k), left: () => left(c, k), passed: () => passed(c, k), next: () => next(c, k) };
  }
  return { draw, figures };
}
