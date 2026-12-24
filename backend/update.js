// The daily run: check every known employer board, look for new employers, publish only what is live today.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { pool } from './http.js';
import { fetchBoard, fetchReed, fetchAdzuna, label } from './sources.js';
import { codingNeed } from './coding.js';
import { gradFit, sectorOf, ukPlaces, saysClosed, oneUniversity, whoFor, titleAbroad, looksAmerican, outside, cleanTitle, properName } from './classify.js';
import { findSkills } from '../shared/vocab.js';
import { enrich, estimates, domainFrom, annual } from './enrich.js';
import { dedupe, companyKey } from './dedupe.js';
import { discover } from './discover.js';
import { stillOpen } from './verify.js';
import { logoFor, addLogos } from './logos.js';
import { addFirms, peopleFrom, companiesHouse } from './firms.js';
import { londonToday } from './text.js';

const read = async (f, d) => { try { return JSON.parse(await fs.readFile(f, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return d; throw new Error(`${f}: ${e.message}`); } };
const id = (...p) => createHash('sha1').update(p.join('|')).digest('hex').slice(0, 12);
const key = b => `${b.ats}:${b.slug}`;
// Larger firms are left out for now. Set INCLUDE_LARGER to yes in .github/workflows/radar.yml to bring them back.
const BIG = /^(accenture|aldi|amazon|aon|apple|arup|astrazeneca|aviva|bae systems|bain|bank of america|barclays|bcg|bdo|bearingpoint|blackrock|bloomberg|bloomsbury|bnp|bp|bt|capgemini|centrica|citi|deloitte|deutsche bank|dk|ey|fidelity|goldman sachs|farfetch|financial times|google|grant thornton|gsk|hachette|harpercollins|hsbc|huawei|ibm|indra|man group|nippon express|ogilvy|thg|jamf|jp ?morgan|kpmg|lidl|linklaters|lloyds|lseg|marsh|mckinsey|meta|microsoft|monzo|morgan stanley|natwest|nestle|oxford economics|p&g|pa consulting|palantir|penguin random house|pwc|revolut|rolls-royce|santander|schroders|shell|siemens|sky|tesco|thales|tripadvisor|trustpilot|ubs|unilever|vodafone|wtw|zuora|zynga)\b/i;
export const isLarger = j => j.size === 'Larger' || BIG.test(j.company);
/** Board names such as "Acme Campus Recruiting" or "Acme - Private" are not what the firm is called. */
export const cleanName = n => String(n).replace(/\s+/g, ' ').trim().replace(/(?<=\w{3})\.(?:com|co|io|ai)(?:\.(?:au|uk))?$/i, m => (/^\.ai$/i.test(m) ? m : '')).replace(/^internship program at /i, '').replace(/\s*[-–|]\s*(?:private|careers?|jobs|external|uk)$/i, '').replace(/\s+(?:(?:campus|graduate|early careers?) )?(?:recruit(?:ing|ment)(?: portal)?|careers?(?: page| site)?|job board|jobs)$/i, '').replace(/,?\s+(?:l\.p\.|llp|ltd\.?|limited|inc\.?|llc|plc)$/i, '').trim() || n;
/** Checks that look at the whole advert, shared by the nightly search and the quick recheck. */
export function reject(j, today) {
  if (titleAbroad(j.title) || looksAmerican(j.places, j.text)) return 'not in the UK';
  if (saysClosed(j.text)) return 'advert says it has closed'; if (oneUniversity(j.text)) return 'open to one university only';
  if (j.closing && j.closing < today) return 'closing date passed';
  if (!j.closing && j.posted && Date.parse(today) - Date.parse(j.posted) > 540 * 864e5) return 'posted over 18 months ago';
  if (j.type !== 'Internship' && annual(j.salary) > 80000) return 'pay is above graduate level';
  return null;
}
const http = u => { try { return /^https?:$/.test(new URL(u).protocol); } catch { return false; } };

/** Raw advert -> card, or { rejected }. Pure: used by the tests as well. */
export function toCard(raw, { source, slug = '', openings = 0, today = londonToday(), name, domain }) {
  if (!raw.title || !raw.company || !http(raw.url)) return { rejected: 'incomplete advert' };
  const places = ukPlaces(raw.locations || [], raw.country); if (!places.length) return { rejected: 'not in the UK' };
  const e = enrich(raw), fit = gradFit({ title: raw.title, text: e.text, type: raw.type, department: raw.department });
  if (!fit.ok) return { rejected: fit.reason };
  const bad = reject({ title: raw.title, places, text: e.text, closing: e.closing, posted: e.posted, type: fit.type, salary: e.salary }, today); if (bad) return { rejected: bad };
  const company = properName(cleanName(name || raw.company), e.text);
  const who = whoFor(`${raw.title}\n${e.text}`, fit.type);
  return { id: id(source, slug, raw.sourceId || raw.url), title: cleanTitle(raw.title, places), company, places, type: fit.type, who, unpaid: /\bunpaid\b/i.test(e.text) && fit.type !== 'Entry-level job' && fit.type !== 'Graduate role' || undefined, coding: codingNeed(raw.title, e.text), sector: sectorOf({ title: raw.title, department: raw.department, text: e.text }),
    mode: e.mode, salary: e.salary, posted: e.posted, closing: e.closing, url: raw.url, applyUrl: http(raw.applyUrl) ? raw.applyUrl : raw.url, source: label(source), openings, size: openings && openings <= 15 ? 'Boutique' : openings && openings <= 60 ? 'Growing' : openings ? 'Larger' : null,
    summary: e.summary, skills: e.skills, minDegree: e.minDegree, minUcas: e.minUcas, minGcse: e.minGcse, subjects: e.subjects, sponsorship: e.sponsorship, contact: e.contact, noContact: e.noContact, snippet: !!raw.snippet, text: e.text, domain: domain || domainFrom(raw.html, company, slug), descSource: raw.snippet ? 'extract' : 'original' };
}

async function writeRoles(root, roles) {
  const dir = path.join(root, 'site/data/d'); await fs.rm(dir, { recursive: true, force: true }); await fs.mkdir(dir, { recursive: true });
  for (const j of roles) await fs.writeFile(path.join(dir, `${j.id}.json`), JSON.stringify({ id: j.id, text: j.text, descSource: j.descSource }));
  return roles.map(({ text, snippet, domain, ...j }) => j);
}
async function saveFirms(root, jobs, today, log, reader) { const f = path.join(root, 'site/data/firms.json'), known = await read(path.join(root, 'backend/known-people.json'), {}), hide = (await fs.readFile(path.join(root, 'data/hide.txt'), 'utf8').catch(() => '')).split('\n').map(x => x.trim().toLowerCase()).filter(x => x && !x.startsWith('#')), firms = await addFirms(jobs, await read(f, {}), { today, log, known, hide, added: peopleFrom(await fs.readFile(path.join(root, 'data/people.csv'), 'utf8').catch(() => '')), register: process.env.COMPANIES_HOUSE_KEY ? companiesHouse(process.env.COMPANIES_HOUSE_KEY) : null, ...(reader && { read: reader }) }); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, JSON.stringify(firms) + '\n'); }
/** Re-applies today's rules to roles already found, without searching again. Takes seconds, so a change to the site goes live quickly. */
export async function recheck({ root, log = console.log, env = process.env }) {
  const file = path.join(root, 'site/data/jobs.json'), data = JSON.parse(await fs.readFile(file, 'utf8')), today = londonToday(), withLarger = /^(yes|true|1)$/i.test(env.INCLUDE_LARGER || ''), out = [], why = {};
  for (const j of data.jobs) {
    const d = await read(path.join(root, `site/data/d/${j.id}.json`), { text: '' }), text = d.text || '', own = j.descSource === 'original'; j.company = properName(cleanName(j.company), text); if (j.source === 'environmentjob') j.source = 'Environmentjob'; j.descSource ||= d.descSource;
    if (own) j.places = j.places.filter(p => !outside(p) && !/^unit \d/i.test(p)).map(p => (/,/.test(p) && /\d|\b(?:rd|road|street)\b/i.test(p) ? p.split(',').map(x => x.trim()).filter(x => !/\d|\b(?:rd|road|street)\b/i.test(x)).at(-1) || p : p));
    const fit = own ? gradFit({ title: j.title, text, type: j.type === 'Internship' ? 'intern' : '' }) : { ok: true, type: j.type };
    const bad = !j.places.length ? 'not in the UK' : !fit.ok ? fit.reason : !withLarger && isLarger(j) ? 'larger firm, left out for now' : reject({ ...j, text }, today);
    if (bad) { why[bad] = [...(why[bad] || []), `${j.company}: ${j.title}`]; continue; }
    if (own) { j.type = fit.type; j.who = whoFor(`${j.title}\n${text}`, fit.type); j.sector = sectorOf({ title: j.title, text }); j.skills = findSkills(`${j.title}\n${text}`); if (/Intern|Spring/.test(j.type) && /\bunpaid\b/i.test(text)) j.unpaid = true; }
    j.coding = codingNeed(j.title, text); j.title = cleanTitle(j.title, j.places); out.push({ ...j, text });
  }
  const unique = dedupe(out), est = estimates(unique); for (const j of unique) if (!j.estimate?.label) j.estimate = j.salary ? null : est(j); log(`Rechecked ${data.jobs.length} roles, kept ${unique.length}, merged ${out.length - unique.length} duplicates`); for (const [r, l] of Object.entries(why)) log(`  left out, ${r}: ${l.join('; ')}`);
  if (unique.length < data.jobs.length * .4) throw new Error('The recheck would remove most roles, so nothing was changed.');
  const pics = path.join(root, 'site/logos'); await fs.mkdir(pics, { recursive: true }); await addLogos(unique, pics, { log });
  await saveFirms(root, unique, today, log);
  const jobs = await writeRoles(root, unique); await fs.writeFile(file, JSON.stringify({ ...data, stats: { ...data.stats, roles: jobs.length, employers: new Set(jobs.map(j => companyKey(j.company))).size }, jobs }) + '\n');
  return { jobs, why };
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
  const due = !seen._discovered || seen._list !== 'v2' || Date.now() - Date.parse(seen._discovered) > week;
  if (due && minutes > 0) { const found = await finder({ until: started + minutes * 60000 * 0.25, log }); if (found.length) { for (const b of found) seen[key(b)] ??= ''; seen._discovered = today; if (found.some(b => b.ats === 'teamtailor')) seen._list = 'v2'; } }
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
  for (const m of keptManual) { if (!withLarger && isLarger(m)) continue; const { board, openText, ...c } = m; cards.push({ ...c, id: c.id || id('manual', c.url), source: c.source || 'Employer website', text: c.text || '', coding: codingNeed(c.title, c.text || '') }); }

  const was = new Map(old.jobs.map(j => [j.id, j])), unique = dedupe(cards), est = estimates(unique);
  for (const j of unique) { j.firstSeen = was.get(j.id)?.firstSeen || today; j.checked = j.checked || today; j.estimate ||= est(j); if (!j.salary && /\bcompetitive\b[^.\n]{0,25}\b(?:salary|pay|package|compensation|remuneration)|(?:salary|pay|package|compensation)\b[^.\n]{0,15}\bcompetitive/i.test(j.text)) j.competitive = true; }
  await fs.mkdir(D('site/logos'), { recursive: true });
  await addLogos(unique, D('site/logos'), { logos, fetchPage: logos === logoFor ? undefined : async () => '', log });
  await saveFirms(root, unique, today, log, logos === logoFor ? undefined : async () => null);
  unique.sort((a, b) => (a.closing || '9999').localeCompare(b.closing || '9999') || (b.posted || '').localeCompare(a.posted || '') || a.id.localeCompare(b.id));

  const list = await writeRoles(root, unique);
  const stats = { skipped: Object.fromEntries(Object.entries(rejected).sort((a, b) => b[1] - a[1]).slice(0, 14)), roles: list.length, employers: new Set(list.map(j => companyKey(j.company))).size, boards: registry.length, found: added, read: Object.values(rejected).reduce((a, b) => a + b, 0) + cards.length };
  await fs.writeFile(D('site/data/jobs.json'), JSON.stringify({ updated: new Date().toISOString(), stats, jobs: list }, null, 0) + '\n');
  // An employer leaves the daily list after 14 failed days, or 120 days without a UK role; it can be found again later.
  const live = registry.filter(b => { const quiet = b.uk && Date.now() - Date.parse(b.uk) > 120 * 864e5; if ((b.fails || 0) >= 14 || quiet) { seen[key(b)] = today; return false; } return true; }).sort((a, b) => key(a).localeCompare(key(b)));
  await fs.writeFile(D('data/boards.json'), '[\n' + live.map(b => '  ' + JSON.stringify(b)).join(',\n') + '\n]\n');
  await fs.writeFile(D('data/seen.json'), JSON.stringify(seen, null, 0) + '\n'); await fs.writeFile(D('data/manual.json'), JSON.stringify(keptManual, null, 1) + '\n');
  log(`\n${list.length} live roles at ${stats.employers} employers. Read ${stats.read} adverts.`); for (const [r, n] of Object.entries(rejected).sort((a, b) => b[1] - a[1])) log(`  ${String(n).padStart(6)}  left out: ${r}`);
  if (problems.length) log(`\n${problems.length} boards did not answer:\n  ${problems.slice(0, 40).join('\n  ')}`);
  return { stats, rejected, problems, jobs: list };
}
// Uploading files to GitHub only needs a quick recheck and rebuild. The full search runs every night, and when you press "Run workflow".
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), have = await read(path.join(root, 'site/data/jobs.json'), {}).catch(() => ({}));
  const quick = process.argv.includes('--quick') || (process.env.GITHUB_EVENT_NAME === 'push' && have.stats?.boards > 0 && Date.now() - Date.parse(have.updated) < 3 * 864e5);
  (quick ? recheck({ root }) : run({ root })).catch(e => { console.error(`\nUpdate stopped: ${e.message}`); process.exit(1); });
}
