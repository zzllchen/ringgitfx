// Cloudflare: serves the files in public/ and answers /data/ with fresh rates.
import { feeds } from './feeds.js';

export default {
  async fetch(request, env) {
    const answer = await feeds[new URL(request.url).pathname]?.();
    return answer ? Response.json(answer, { headers: { 'Cache-Control': 'no-store' } }) : env.ASSETS.fetch(request); // else the copy saved when it was published
  },
};
