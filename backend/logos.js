import fs from 'node:fs/promises';
import path from 'node:path';
import { get } from './http.js';
const file = d => d.replace(/[^a-z0-9.-]/gi, '') + '.png';
/** Saves each employer's site icon once. No icon, no logo: the site shows the company's initials instead. */
export async function logoFor(domain, dir) {
  if (!domain) return null; const f = file(domain), p = path.join(dir, f);
  try { await fs.access(p); return `logos/${f}`; } catch { /* not saved yet */ }
  try { const b = await get(`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`, { as: 'buffer', tries: 1, timeout: 10000 }); if (b.length < 200) return null; await fs.writeFile(p, b); return `logos/${f}`; } catch { return null; }
}
