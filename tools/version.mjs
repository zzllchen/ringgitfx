// Gives the page a new version number whenever a public file changed, so apps already on a home screen update themselves.
// Wrangler runs this by itself before every publish (see "build" in wrangler.jsonc).
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const PUBLIC = new URL('../public/', import.meta.url), LINE = /const VERSION = '[^']*';/;
const files = (await readdir(PUBLIC, { recursive: true, withFileTypes: true })).filter(f => f.isFile()).map(f => path.join(f.parentPath, f.name))
  .filter(f => !/[\\/]data[\\/]|version\.json$/.test(f)).sort();
const hash = createHash('sha256');
for (const f of files) hash.update(f.endsWith('app.js') ? (await readFile(f, 'utf8')).replace(LINE, '') : await readFile(f));
const version = hash.digest('hex').slice(0, 10), app = new URL('app.js', PUBLIC), code = await readFile(app, 'utf8');
if (!LINE.test(code)) throw new Error('app.js has no VERSION line');
await writeFile(app, code.replace(LINE, `const VERSION = '${version}';`));
await writeFile(new URL('version.json', PUBLIC), JSON.stringify({ version }));
console.log('Version', version);
