# Tukar

*Tukar* is Malay for "exchange". A ringgit converter for a bank counter, on phone and computer.

- **Convert:** type the amount, see what the customer gets at the Bank Negara rate, and change the rate to offer a better one.
- **Rates:** every Bank Negara rate, for monitoring.

Customer gives ringgit: Bank Negara **selling** rate. Customer gives foreign currency: **buying** rate. Rounded once, at the end.

## Rates
Bank Negara Malaysia's official OpenAPI: 9:00 am, noon and 5:00 pm on working days. The page checks every minute. If that copy is behind, it reads the same numbers from data.gov.my.

## Files
| File | What it is |
|---|---|
| `public/` | The page. Everything in here is public |
| `bnm.js` | Reads Bank Negara |
| `worker.js`, `wrangler.jsonc` | Cloudflare hosting. Publish: `npx wrangler deploy` |
| `server.mjs`, `Start Tukar.bat` | Runs it on this computer, http://localhost:8130 |
| `tools/refresh.mjs`, `.github/` | The GitHub Pages copy |

Tests: `node --test test/`. Flags: flag-icons (MIT). Typeface: IBM Plex Sans (SIL OFL).
