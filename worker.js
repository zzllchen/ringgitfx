// Cloudflare: serves the files in public/ and answers /data/latest.json with live Bank Negara rates.
import { getLatest } from './bnm.js';

let kept = null, at = 0; // remembered for a minute, so Bank Negara is not asked on every visit
export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== '/data/latest.json') return env.ASSETS.fetch(request);
    if (!kept || Date.now() - at > 60_000) {
      try { kept = await getLatest(kept); at = Date.now(); } catch (e) { console.log(e.message); }
    }
    return kept ? Response.json(kept, { headers: { 'Cache-Control': 'no-cache' } }) : env.ASSETS.fetch(request); // else the copy saved when it was published
  },
};
