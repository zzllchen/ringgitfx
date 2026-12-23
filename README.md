# RinggitFX

A currency converter for a bank counter, on phone and computer.

- **Convert:** pick a currency on each side, type the amount, see what the customer gets, and change the rate to offer a better one.
- **Rates:** twelve currencies for monitoring. Add currency shows more, here and in the lists on Convert. A figure flashes green when it rises and red when it falls.

Both screens switch between three sources:
- **Live market:** market middle rate from Coinbase's public rates, checked every 10 seconds. "vs Bank Negara" compares it with the Bank Negara middle rate.
- **Bank Negara:** official OpenAPI, published at 9:00 am, noon and 5:00 pm on working days, checked every minute. If that copy is behind, the page reads the same numbers from data.gov.my. Customer gives ringgit: **selling** rate. Customer gives foreign currency: **buying** rate. Neither side is ringgit: buying for one, selling for the other, through ringgit.
- **BOC:** the bank's own rates, which are not online. The banker keys them in each day in Settings, BOC rates. Works like Bank Negara: selling, buying, or both through ringgit. They stay on that phone and are never sent anywhere. The line under the page says "Updated today", and turns red when they are older.

Results are rounded once, at the end. If Live stops for two minutes, the page goes back to Bank Negara by itself.

## Files
| File | What it is |
|---|---|
| `public/` | The page. Everything in here is public |
| `bnm.js`, `feeds.js` | Read Bank Negara and the live rates |
| `worker.js`, `wrangler.jsonc` | Cloudflare hosting. Publish: `npx wrangler deploy`, then again with `--name tukar` so the first link keeps working |
| `public/theme.js` | Colours, text size, tap size and language chosen in Settings, applied before the page is drawn |
| `public/lang.js` | The words in English, Malay and Chinese |
| `public/pad.js` | The number pad on phones and tablets. Computers use their own keyboard |
| `public/picker.js` | The currency list: a sheet on phones, a card on larger screens |
| `public/boc.js` | The page to key in the BOC rates, and keeping them on the phone |
| `public/boc-start.json` | The BOC rates a new phone starts with, and the `day` the bank gave them. On the website, not in this repository. Without it the page starts empty |
| `public/roll.js` | Rolls the result to each new figure, digit by digit |
| `tools/version.mjs` | Runs before each publish. Apps on a home screen see the new version within a minute, or when reopened, and update themselves |
| `server.mjs`, `Start RinggitFX.bat` | Runs it on this computer, http://localhost:8130 |
| `tools/refresh.mjs`, `.github/` | The GitHub Pages copy |

Tests: `node --test test/`. Flags: flag-icons (MIT). Typeface: IBM Plex Sans (SIL OFL).
