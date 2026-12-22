// The daily run: check every known employer board, look for new employers, publish only what is live today.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { pool } from './http.js';
import { fetchBoard, fetchReed, fetchAdzuna, label } from './sources.js';
import { gradFit, sectorOf, ukPlaces, saysClosed, oneUniversity, whoFor } from './classify.js';
import { enrich, estimates, domainFrom } from './enrich.js';
import { dedupe, companyKey } from './dedupe.js';
import { discover } from './discover.js';
import { stillOpen } from './verify.js';
import { logoFor } from './logos.js';
import { londonToday } from './text.js';

const read = async (f, d) => { try { return JSON.parse(await fs.readFile(f, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return d; throw new Error(`${f}: ${e.message}`); } };
const id = (...p) => createHash('sha1').update(p.join('|')).digest('hex').slice(0, 12);
const key = b => `${b.ats}:${b.slug}`;
// Larger firms are left out for now. Set INCLUDE_LARGER to yes in .github/workflows/radar.yml to bring them back.
const BIG = /^(accenture|aldi|amazon|aon|apple|arup|astrazeneca|aviva|bae systems|bain|bank of america|barclays|bcg|bdo|blackrock|bloomberg|bloomsbury|bnp|bp|bt|capgemini|centrica|citi|deloitte|deutsche bank|dk|ey|fidelity|goldman sachs|google|grant thornton|gsk|hachette|harpercollins|hsbc|ibm|jp ?morgan|kpmg|lidl|linklaters|lloyds|lseg|marsh|mckinsey|meta|microsoft|monzo|morgan stanley|natwest|nestle|oxford economics|p&g|pa consulting|palantir|penguin random house|pwc|revolut|rolls-royce|santander|schroders|shell|siemens|sky|tesco|thales|ubs|unilever|vodafone|wtw)\b/i;
export const isLarger = j => j.size === 'Larger' || BIG.test(j.company);
const http = u => { try { return /^https?:$/.test(new URL(u).protocol); } catch { return false; } };

/** Raw advert -> card, or { rejected }. Pure: used by the tests as well. */
export function toCard(raw, { source, slug = '', openings = 0, today = londonToday(), name, domain }) {
  if (!raw.title || !raw.company || !http(raw.url)) return { rejected: 'incomplete advert' };
  const places = ukPlaces(raw.locations || [], raw.country); if (!places.length) return { rejected: 'not in the UK' };
  const e = enrich(raw), fit = gradFit({ title: raw.title, text: e.text, type: raw.type, department: raw.department });
  if (!fit.ok) return { rejected: fit.reason };
  if (saysClosed(e.text)) return { rejected: 'advert says it has closed' };
  if (oneUniversity(e.text)) return { rejected: 'open to one university only' };
  if (e.closing && e.closing < today) return { rejected: 'closing date passed' };
  const company = name || raw.company;
  const who = whoFor(`${raw.title}\n${e.text}`, fit.type);
  return { id: id(source, slug, raw.sourceId || raw.url), title: raw.title.replace(/\s+/g, ' ').trim(), company, places, type: fit.type, who, unpaid: /\bunpaid\b/i.test(e.text) && fit.type === 'Spring week' || undefined, sector: sectorOf({ title: raw.title, department: raw.department, text: e.text }),
    mode: e.mode, salary: e.salary, posted: e.posted, closing: e.closing, url: raw.url, applyUrl: http(raw.applyUrl) ? raw.applyUrl : raw.url, source: label(source), openings, size: openings && openings <= 15 ? 'Boutique' : openings && openings <= 60 ? 'Growing' : openings ? 'Larger' : null,
    summary: e.summary, skills: e.skills, minDegree: e.minDegree, minUcas: e.minUcas, minGcse: e.minGcse, subjects: e.subjects, sponsorship: e.sponsorship, contact: e.contact, noContact: e.noContact, snippet: !!raw.snippet, text: e.text, domain: domain || domainFrom(raw.html, company, slug), descSource: raw.snippet ? 'extract' : 'original' };
}

export async function run({ root, fetcher = fetchBoard, log = console.log, env = process.env, finder = discover, logos = logoFor, opener = stillOpen, minutes = Number(env.SEARCH_MINUTES || 45) }) {
  const started = Date.now(), until = started + minutes * 60000, today = londonToday(), D = p => path.join(root, p);
  const registry = await read(D('data/boards.json'), []), seen = await read(D('data/seen.json'), {}), manual = await read(D('data/manual.json'), []), old = await read(D('site/data/jobs.json'), { jobs: [] });
  const withLarger = /^(yes|true|1)$/i.test(env.INCLUDE_LARGER || '');
  const cards = [], rejected = {}, okBoards = new Set(), problems = [];
  const take = (raws, meta) => { let uk = 0; for (const r of raws) { const c = toCard(r, { ...meta, today }); if (!c.rejected && !withLarger && isLarger(c)) c.rejected = 'larger firm, left out for now'; if (c.rejected) { rejected[c.rejected.replace(/\d+/, 'too many')] = (rejected[c.rejected.replace(/\d+/, 'too many')] || 0) + 1; if (c.rejected !== 'not in the UK' && c.rejected !== 'incomplete advert') uk++; } else { uk++; cards.push(c); } } return uk; };
  const visit = async b => {
    try { const raws = await fetcher(b); okBoards.add(key(b)); return { uk: take(raws, { source: b.ats, slug: b.slug, openings: raws.length, name: b.name, domain: b.domain }), live: true }; }
    catch (e) { return { error: e, live: false }; }
  };
  log(`Checking ${registry.length} known employer boards`);
  const results = await pool(registry, 10, visit); let reached = 0;
  results.forEach((r, i) => { const b = registry[i]; if (r?.live) { reached++; b.fails = 0; b.last = today; if (r.uk) b.uk = today; } else { b.fails = (b.fails || 0) + 1; problems.push(`${key(b)}: ${r?.error?.message || 'not reached'}`); } });
  if (registry.length >= 5 && reached < registry.length * 0.4) throw new Error(`Only ${reached} of ${registry.length} boards answered. Keeping yesterday's list instead of publishing a half-empty one.`);

  log('Looking for employers not seen before');
  const known = new Set(registry.map(key)), queue = [], week = 7 * 864e5;
  const due = !seen._discovered || Date.now() - Date.parse(seen._discovered) > week;
  if (due && minutes > 0) { const found = await finder({ until: started + minutes * 60000 * 0.4, log }); if (found.length) { for (const b of found) seen[key(b)] ??= ''; seen._discovered = today; } }
  for (const [k, when] of Object.entries(seen)) if (!k.startsWith('_') && !known.has(k)) queue.push([k, when]);
  queue.sort((a, b) => a[1].localeCompare(b[1])); const stale = new Date(Date.now() - 45 * 864e5).toISOString().slice(0, 10);
  // Platforms are interleaved so that no single one is hit hard.
  const lanes = {}; for (const [k, w] of queue) if (!w || w < stale) (lanes[k.split(':')[0]] ??= []).push(k);
  const order = []; for (let n = 0, more = true; more; n++) { more = false; for (const l of Object.values(lanes)) if (l[n]) { order.push(l[n]); more = true; } }
  let added = 0, probed = 0;
  await pool(order, 12, async k => { const [ats, ...r] = k.split(':'), b = { ats, slug: r.join(':') }, v = await visit(b); probed++; seen[k] = today; if (v.live && v.uk) { registry.push({ ...b, last: today, uk: today }); delete seen[k]; added++; } }, { until });
  log(`  tried ${probed} of ${order.length}, added ${added} with UK roles`);

  if (env.REED_API_KEY) try { take(await fetchReed(env.REED_API_KEY), { source: 'reed' }); } catch (e) { problems.push(`Reed: ${e.message}`); }
  if (env.ADZUNA_APP_ID && env.ADZUNA_APP_KEY) try { take(await fetchAdzuna(env.ADZUNA_APP_ID, env.ADZUNA_APP_KEY), { source: 'adzuna' }); } catch (e) { problems.push(`Adzuna: ${e.message}`); }

  const keptManual = [];
  await pool(manual, 5, async m => { if (m.board && okBoards.has(m.board)) return; const r = await opener(m, today); if (r.open) { m.checked = r.checked || m.checked; keptManual.push(m); } else log(`  dropped "${m.title}" at ${m.company}: ${r.why}`); });
  for (const m of keptManual) { if (!withLarger && isLarger(m)) continue; const { board, openText, ...c } = m; cards.push({ ...c, id: c.id || id('manual', c.url), source: c.source || 'Employer website', text: c.text || '' }); }

  const was = new Map(old.jobs.map(j => [j.id, j])), unique = dedupe(cards), est = estimates(unique);
  for (const j of unique) { j.firstSeen = was.get(j.id)?.firstSeen || today; j.checked = j.checked || today; j.estimate ||= est(j); if (!j.salary && /\bcompetitive\b[^.\n]{0,25}\b(?:salary|pay|package|compensation|remuneration)|(?:salary|pay|package|compensation)\b[^.\n]{0,15}\bcompetitive/i.test(j.text)) j.competitive = true; }
  await fs.mkdir(D('site/logos'), { recursive: true });
  const domains = [...new Set(unique.filter(j => !j.logo).map(j => j.domain).filter(Boolean))], logoBy = new Map(await pool(domains, 8, async d => [d, await logos(d, D('site/logos'))]));
  for (const j of unique) j.logo ||= logoBy.get(j.domain) || null;
  unique.sort((a, b) => (a.closing || '9999').localeCompare(b.closing || '9999') || (b.posted || '').localeCompare(a.posted || '') || a.id.localeCompare(b.id));

  await fs.rm(D('site/data/d'), { recursive: true, force: true }); await fs.mkdir(D('site/data/d'), { recursive: true });
  for (const j of unique) await fs.writeFile(D(`site/data/d/${j.id}.json`), JSON.stringify({ id: j.id, text: j.text, descSource: j.descSource }));
  const list = unique.map(({ text, snippet, domain, ...j }) => j);
  const stats = { roles: list.length, employers: new Set(list.map(j => companyKey(j.company))).size, boards: registry.length, found: added, read: Object.values(rejected).reduce((a, b) => a + b, 0) + cards.length };
  await fs.writeFile(D('site/data/jobs.json'), JSON.stringify({ updated: new Date().toISOString(), stats, jobs: list }, null, 0) + '\n');
  // An employer leaves the daily list after 14 failed days, or 120 days without a UK role; it can be found again later.
  const live = registry.filter(b => { const quiet = b.uk && Date.now() - Date.parse(b.uk) > 120 * 864e5; if ((b.fails || 0) >= 14 || quiet) { seen[key(b)] = today; return false; } return true; }).sort((a, b) => key(a).localeCompare(key(b)));
  await fs.writeFile(D('data/boards.json'), '[\n' + live.map(b => '  ' + JSON.stringify(b)).join(',\n') + '\n]\n');
  await fs.writeFile(D('data/seen.json'), JSON.stringify(seen, null, 0) + '\n'); await fs.writeFile(D('data/manual.json'), JSON.stringify(keptManual, null, 1) + '\n');
  log(`\n${list.length} live roles at ${stats.employers} employers. Read ${stats.read} adverts.`); for (const [r, n] of Object.entries(rejected).sort((a, b) => b[1] - a[1])) log(`  ${String(n).padStart(6)}  left out: ${r}`);
  if (problems.length) log(`\n${problems.length} boards did not answer:\n  ${problems.slice(0, 40).join('\n  ')}`);
  return { stats, rejected, problems, jobs: list };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  run({ root: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..') }).catch(e => { console.error(`\nUpdate stopped: ${e.message}`); process.exit(1); });
