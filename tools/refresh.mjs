// Saves the newest Bank Negara rates in public/data/latest.json:  node tools/refresh.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { getLatest } from '../bnm.js';

const file = new URL('../public/data/latest.json', import.meta.url);
const old = await readFile(file, 'utf8').then(JSON.parse).catch(() => null);
const next = await getLatest(old);
await writeFile(file, JSON.stringify(next));
console.log(Object.entries(next.sessions).map(([k, v]) => `${k}: ${v.date}`).join('  '));
