// Rebuilds the website data from data/manual.json alone, with no network. Used for the first build and for previews.
import path from 'node:path'; import { fileURLToPath } from 'node:url'; import fs from 'node:fs/promises'; import os from 'node:os';
import { run } from '../backend/update.js';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), keep = {};
for (const f of ['boards', 'seen', 'manual']) keep[f] = await fs.readFile(path.join(root, `data/${f}.json`));
await fs.writeFile(path.join(root, 'data/boards.json'), '[]');
try { await run({ root, minutes: 0, env: {}, finder: async () => [], logos: async () => null, opener: async j => ({ open: true, checked: j.checked }) }); }
finally { for (const f in keep) await fs.writeFile(path.join(root, `data/${f}.json`), keep[f]); }
