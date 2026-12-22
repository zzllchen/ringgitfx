// The two sets of numbers the page asks for. Used by worker.js (Cloudflare) and server.mjs (this computer).
import { getLatest } from './bnm.js';

const LIVE = 'USD MYR SGD EUR GBP AUD JPY CNY HKD THB IDR CAD AED BND CHF EGP INR KHR KRW MMK NPR NZD PHP PKR SAR TWD VND'.split(' ');
/** Live market rates for 1 US dollar, from Coinbase's public rates. A middle rate only: there is no buying or selling side. */
async function getLive() {
  const res = await fetch('https://api.coinbase.com/v2/exchange-rates?currency=USD', { signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(`Live rates answered ${res.status}`);
  const { rates } = (await res.json()).data;
  if (!(+rates.MYR > 0)) throw new Error('Live rates have no ringgit');
  return { data: { rates: Object.fromEntries(LIVE.filter(c => +rates[c] > 0).map(c => [c, rates[c]])) } };
}

/** Remembers an answer for `fresh` ms. If the source then fails, the old answer is still used until it is `max` ms old. */
function remember(get, fresh, max) {
  let kept = null, at = 0;
  return async () => {
    if (!kept || Date.now() - at > fresh) {
      try { kept = await get(kept); at = Date.now(); } catch (e) { console.log(e.message); }
    }
    return Date.now() - at < max ? kept : null;
  };
}
export const feeds = {
  '/data/latest.json': remember(getLatest, 60_000, Infinity),
  '/data/live.json': remember(getLive, 5_000, 30_000),
};
