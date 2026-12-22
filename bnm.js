// Reads Bank Negara Malaysia's official OpenAPI. A web page cannot read it directly (it sends no CORS header),
// so worker.js (Cloudflare), server.mjs (this computer) and tools/refresh.mjs (GitHub) do it for the page.
const good = n => typeof n === 'number' && Number.isFinite(n) && n > 0;

/** One release as { date, updated, rates: { USD: [unit, buying, middle|null, selling] } } */
export function tidy(raw) {
  const rates = {};
  let date = '';
  for (const row of raw?.data ?? []) {
    const { buying_rate: b, selling_rate: s, middle_rate: m, date: d } = row.rate ?? {};
    if (row.currency_code === 'SDR' || !good(b) || !good(s) || !good(row.unit)) continue;
    rates[row.currency_code] = [row.unit, b, good(m) ? m : null, s];
    if (d > date) date = d;
  }
  return date ? { date, updated: raw.meta?.last_updated ?? null, rates } : null;
}

async function release(session) {
  for (let left = 2; left; left--) {
    try {
      const res = await fetch(`https://api.bnm.gov.my/public/exchange-rate?session=${session}&quote=rm`, { headers: { Accept: 'application/vnd.BNM.API.v1+json', 'User-Agent': 'tukar/2.0' }, signal: AbortSignal.timeout(6000) });
      if (res.ok) return tidy(await res.json());
      if (res.status === 404) return null;
    } catch { /* try once more */ }
  }
  return null;
}

/** The 9 am, noon and 5 pm releases. Any that cannot be read keep their value from `old`. */
export async function getLatest(old) {
  const keys = ['0900', '1200', '1700'], found = await Promise.all(keys.map(release));
  if (!found.some(Boolean)) throw new Error('Bank Negara did not answer');
  return { source: 'Bank Negara Malaysia OpenAPI', sessions: Object.fromEntries(keys.map((k, i) => [k, found[i] ?? old?.sessions?.[k]]).filter(([, v]) => v)) };
}
