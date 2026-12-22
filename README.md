# Tukar

*Tukar* is Malay for "exchange".

Ringgit exchange rates and a deal calculator for a bank counter. Works on computer and phone.

**Online:** https://zzllchen.github.io/tukar/

**On this computer:** double-click `Start Tukar.bat`, then use http://localhost:8130. Keep the black window open while you work.

## Where the rates come from
- **Bank Negara Malaysia OpenAPI**, official. Four releases each working day: 9:00 am, 11:30 am (counter rates, seven currencies), noon and 5:00 pm. They often reach the feed one to three hours later.
- **data.gov.my**, the government's copy of the same numbers. Used by itself when the first copy may be behind.
- **Market guide**: Coinbase public rates, refreshed each minute. A hint of movement between releases, never used in a deal.

## My rates
Each currency either follows the Bank Negara middle rate less or plus your margin, or is fixed by hand. The page starts with no margins. On your own computer, put a backup file named `my-margins.json` beside `server.mjs` and it is used the first time; git ignores it, so it is never published. Everything is kept in the browser on that device. Use Back up and Restore to move it.

## How a deal is worked out
- Customer sells foreign: amount / unit x **Buying**
- Customer buys foreign: amount / unit x **Selling**
- Foreign to foreign: **Buying** of the first / **Selling** of the second, through ringgit
- Rounded once, at the end. Yen, won, rupiah and dong have no cents. Cash ringgit can round to 5 sen.

## Files
| File | What it is |
|---|---|
| `calc.js` | The maths. Tests: `node --test test/` |
| `app.js`, `index.html`, `styles.css` | The page |
| `server.mjs` | Runs it on this computer and refreshes the rates |
| `tools/bnm.mjs` | Fetches rates. `--history` rebuilds 13 months |
| `.github/workflows/rates.yml` | Publishes the site on GitHub Pages and refreshes the rates |

Flags: flag-icons (MIT). Typeface: IBM Plex Sans (SIL OFL). Licences are in `assets/`.
