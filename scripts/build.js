// Checks the data, then copies the finished site to dist/. Any problem stops the build.
import fs from 'node:fs/promises'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), R = (...p) => path.join(root, ...p), errors = [];
const data = JSON.parse(await fs.readFile(R('site/data/jobs.json'), 'utf8')), ids = new Set(), keys = new Set(), today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
const bad = (j, m) => errors.push(`${j.company} / ${j.title}: ${m}`);
if (isNaN(Date.parse(data.updated))) errors.push('jobs.json has no valid update time');
for (const j of data.jobs) {
  for (const k of ['id', 'title', 'company', 'url', 'applyUrl', 'type', 'sector', 'source', 'summary']) if (typeof j[k] !== 'string' || (k !== 'summary' && !j[k])) bad(j, `missing ${k}`);
  for (const k of ['url', 'applyUrl']) if (!/^https?:\/\//.test(j[k])) bad(j, `${k} is not a web address`);
  if (!Array.isArray(j.places) || !j.places.length) bad(j, 'no location');
  if (ids.has(j.id)) bad(j, 'duplicate id'); ids.add(j.id);
  const k = `${j.company}|${j.title}|${j.places}`.toLowerCase(); if (keys.has(k)) bad(j, 'duplicate role'); keys.add(k);
  if (j.closing && (!/^\d{4}-\d\d-\d\d$/.test(j.closing) || isNaN(Date.parse(j.closing)))) bad(j, 'bad closing date');
  if (j.salary && !(j.salary.min > 0 && j.salary.max >= j.salary.min)) bad(j, 'bad salary');
  if (j.logo) await fs.access(R('site', j.logo)).catch(() => bad(j, `logo file missing (${j.logo})`));
  await fs.access(R(`site/data/d/${j.id}.json`)).catch(() => bad(j, 'description file missing'));
}
if (errors.length) { console.error(`Build stopped, ${errors.length} problem(s):\n  ${errors.slice(0, 50).join('\n  ')}`); process.exit(1); }
await fs.access(R('site/data/firms.json')).catch(() => fs.writeFile(R('site/data/firms.json'), '{}\n'));
const V = p => R('node_modules', p); await fs.mkdir(R('site/vendor'), { recursive: true });
await fs.copyFile(R('shared/vocab.js'), R('site/vocab.js')); await fs.copyFile(R('shared/prompt.js'), R('site/prompt.js')); await fs.copyFile(V('pdfjs-dist/legacy/build/pdf.min.mjs'), R('site/vendor/pdf.js')); await fs.copyFile(V('pdfjs-dist/legacy/build/pdf.worker.min.mjs'), R('site/vendor/pdf.worker.js')); await fs.copyFile(V('pdf-lib/dist/pdf-lib.esm.min.js'), R('site/vendor/pdf-lib.js')); await fs.copyFile(V('@pdf-lib/fontkit/dist/fontkit.umd.min.js'), R('site/vendor/fontkit.js')); await fs.rm(R('site/vendor/mammoth.js'), { force: true });
await fs.rm(R('dist'), { recursive: true, force: true }); await fs.cp(R('site'), R('dist'), { recursive: true }); await fs.writeFile(R('dist/.nojekyll'), '');
// The address of the free AI writer lives in data/ai-url.txt, so uploading a new version of the site never wipes it.
const ai = (await fs.readFile(R('data/ai-url.txt'), 'utf8').catch(() => '')).match(/https:\/\/[^\s"'<>]+/)?.[0] || ''; 
// Accounts are switched on by data/accounts.txt, which holds the block Firebase shows (apiKey and projectId). Those two are public by design: the database rules are what keep each person's data private.
const acc = await fs.readFile(R('data/accounts.txt'), 'utf8').catch(() => ''), pick = k => acc.match(new RegExp(`${k}["']?\\s*[:=]\\s*["'“”]?([^"'“”,\\s}]+)`, 'i'))?.[1] || '', A = pick('apiKey') && pick('projectId') ? { key: pick('apiKey'), project: pick('projectId'), contact: /@/.test(pick('contact')) ? pick('contact') : '' } : null; if (acc.trim() && !A) console.log('Accounts: data/accounts.txt is there, but apiKey or projectId is missing');
await fs.writeFile(R('dist/config.js'), `export const AI_URL = ${JSON.stringify(ai)};\nexport const ACCOUNTS = ${JSON.stringify(A)};\n`); console.log(A ? `Accounts: on (${A.project})` : 'Accounts: not set up yet'); console.log(ai ? `AI writer: ${ai}` : 'AI writer: not set up yet (see README)');
// Leave out logos no live role uses any more.
const used = new Set(data.jobs.map(j => j.logo).filter(Boolean)); for (const f of await fs.readdir(R('dist/logos'))) if (!used.has(`logos/${f}`)) await fs.rm(R('dist/logos', f));
console.log(`Built dist/ with ${data.jobs.length} roles (${data.jobs.filter(j => j.closing && j.closing >= today).length} with a published closing date). No problems found.`);
