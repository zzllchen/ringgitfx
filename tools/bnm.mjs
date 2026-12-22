// Reads the official Bank Negara Malaysia (BNM) OpenAPI and writes data/latest.json and data/history.json.
// BNM's feed cannot be read straight from a web page (it sends no CORS header), so this small relay does it.
//   node tools/bnm.mjs            refresh the latest rates (and add them to the history)
//   node tools/bnm.mjs --history  rebuild the full 13-month history
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const BASE = 'https://api.bnm.gov.my/public';
const HEADERS = { Accept: 'application/vnd.BNM.API.v1+json', 'User-Agent': 'rate-desk/1.0' };
export const SESSIONS = ['0900', '1130', '1200', '1700'];
const HISTORY_SESSION = '1200';
const HISTORY_MONTHS = 13;

async function get(url, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(`${BASE}/${url}`, { headers: HEADERS, signal: AbortSignal.timeout(15000) });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`BNM answered ${res.status} for ${url}`);
      return await res.json();
    } catch (err) {
      if (i >= tries) throw err;
      await new Promise(r => setTimeout(r, 700 * i));
    }
  }
}

const readJson = async file => { try { return JSON.parse(await readFile(path.join(DATA, file), 'utf8')); } catch { return null; } };
async function writeJson(file, value) {
  await mkdir(DATA, { recursive: true });
  const target = path.join(DATA, file), temp = `${target}.${process.pid}.tmp`;
  await writeFile(temp, JSON.stringify(value));
  await rename(temp, target);
}
const good = n => typeof n === 'number' && Number.isFinite(n) && n > 0;

/** One session as { date, updated, rates: { USD: [unit, buy, middle|null, sell] } } */
function tidySession(raw) {
  if (!raw?.data?.length) return null;
  const rates = {};
  let date = '';
  for (const row of raw.data) {
    const { buying_rate: b, selling_rate: s, middle_rate: m, date: d } = row.rate ?? {};
    if (row.currency_code === 'SDR' || !good(b) || !good(s) || !good(row.unit)) continue;
    rates[row.currency_code] = [row.unit, b, good(m) ? m : null, s];
    if (d > date) date = d;
  }
  return Object.keys(rates).length ? { date, updated: raw.meta?.last_updated ?? null, rates } : null;
}

export async function refreshLatest({ fill = false } = {}) {
  const old = await readJson('latest.json');
  const [reference, ...sessions] = await Promise.all([
    get('kl-usd-reference-rate').catch(() => null),
    ...SESSIONS.map(s => get(`exchange-rate?session=${s}&quote=rm`).catch(() => null)),
  ]);
  const out = {};
  SESSIONS.forEach((s, i) => { const t = tidySession(sessions[i]) ?? old?.sessions?.[s]; if (t) out[s] = t; });
  if (!sessions.some(Boolean)) throw new Error('Bank Negara did not answer');
  const latest = {
    source: 'Bank Negara Malaysia OpenAPI',
    sessions: out,
    usdReference: reference?.data?.rate ? { date: reference.data.date, rate: reference.data.rate } : old?.usdReference ?? null,
  };
  const { checked, ...before } = old ?? {};
  const changed = JSON.stringify(before) !== JSON.stringify(latest);
  if (changed) { await writeJson('latest.json', { ...latest, checked: new Date().toISOString() }); await addToHistory(out[HISTORY_SESSION]); }
  if (fill && await missedDays(out[HISTORY_SESSION])) await rebuildHistory();
  return { changed, latest };
}

/** History keeps the noon session: { session, units, days: [...], rates: { USD: [[buy, middle, sell] | null, ...] } } */
async function addToHistory(noon) {
  const h = await readJson('history.json');
  if (!h || !noon || h.days.at(-1) > noon.date) return;
  let i = h.days.indexOf(noon.date);
  if (i < 0) { h.days.push(noon.date); i = h.days.length - 1; }
  for (const code of Object.keys(h.rates)) h.rates[code][i] = noon.rates[code] ? noon.rates[code].slice(1) : h.rates[code][i] ?? null;
  await writeJson('history.json', h);
}

/** True when working days are missing just before the newest one, so the history needs fetching again. */
async function missedDays(noon) {
  const h = await readJson('history.json');
  if (!h) return true;
  if (!noon || h.checkedTo === noon.date) return false;
  const at = h.days.indexOf(noon.date), before = h.days[at - 1];
  if (at < 0 || !before) return true;
  let gap = 0;
  for (let d = new Date(`${before}T00:00:00Z`); ;) { d.setUTCDate(d.getUTCDate() + 1); if (d.toISOString().slice(0, 10) >= noon.date) break; if (d.getUTCDay() % 6) gap++; }
  return gap > 0;
}

export async function rebuildHistory() {
  const { latest } = await refreshLatest();
  const noon = latest.sessions[HISTORY_SESSION];
  const codes = Object.keys(noon.rates), now = new Date(`${noon.date}T12:00:00Z`), jobs = [];
  for (const code of codes) for (let m = 0; m < HISTORY_MONTHS; m++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - m, 1));
    jobs.push({ code, url: `exchange-rate/${code}/year/${d.getUTCFullYear()}/month/${d.getUTCMonth() + 1}?session=${HISTORY_SESSION}&quote=rm` });
  }
  const found = Object.fromEntries(codes.map(c => [c, new Map()])), units = {};
  let next = 0, missed = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const { code, url } = jobs[next++];
      try {
        const raw = await get(url);
        const rows = raw?.data?.rate;
        if (raw?.data?.unit) units[code] = raw.data.unit;
        if (Array.isArray(rows)) for (const r of rows) if (good(r.buying_rate) && good(r.selling_rate)) found[code].set(r.date, [r.buying_rate, good(r.middle_rate) ? r.middle_rate : null, r.selling_rate]);
      } catch { missed++; }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  const days = [...new Set(codes.flatMap(c => [...found[c].keys()]))].sort();
  if (missed) console.log(`${missed} months could not be read.`);
  if (missed > jobs.length / 20) throw new Error('Too much history missing; kept the old copy');
  await writeJson('history.json', { session: HISTORY_SESSION, checkedTo: noon.date, units, days, rates: Object.fromEntries(codes.map(c => [c, days.map(d => found[c].get(d) ?? null)])) });
  return { days: days.length, codes: codes.length, missed };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--history')) console.log('History rebuilt:', await rebuildHistory());
  else { const { changed, latest } = await refreshLatest({ fill: true }); console.log(changed ? 'New rates saved.' : 'No change.', Object.entries(latest.sessions).map(([s, v]) => `${s}: ${v.date}`).join('  ')); }
}
