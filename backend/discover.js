// Finds employers nobody told us about. Two free sources:
//  1. Common Crawl, a public index of billions of web pages: every address on a hiring platform reveals an employer.
//  2. An open list of employer boards kept by Feashliaa/job-board-aggregator (CC BY-NC 4.0, non-commercial use).
import { get } from './http.js';
const PATTERNS = [
  ['teamtailor', '*.teamtailor.com', /^https?:\/\/([a-z0-9-]+)\.teamtailor\.com/i], ['pinpoint', '*.pinpointhq.com', /^https?:\/\/([a-z0-9-]+)\.pinpointhq\.com/i],
  ['workable', 'apply.workable.com/*', /^https?:\/\/apply\.workable\.com\/([a-z0-9-]+)/i], ['ashby', 'jobs.ashbyhq.com/*', /^https?:\/\/jobs\.ashbyhq\.com\/([a-z0-9._%-]+)/i],
  ['lever', 'jobs.lever.co/*', /^https?:\/\/jobs\.lever\.co\/([a-z0-9._-]+)/i], ['lever-eu', 'jobs.eu.lever.co/*', /^https?:\/\/jobs\.eu\.lever\.co\/([a-z0-9._-]+)/i],
  ['greenhouse', 'boards.greenhouse.io/*', /^https?:\/\/boards\.greenhouse\.io\/([a-z0-9_-]+)/i], ['greenhouse', 'job-boards.greenhouse.io/*', /^https?:\/\/job-boards\.greenhouse\.io\/([a-z0-9_-]+)/i],
  ['recruitee', '*.recruitee.com', /^https?:\/\/([a-z0-9-]+)\.recruitee\.com/i]
];
const JUNK = /^(www|api|app|help|support|blog|status|docs|developers?|embed|robots|sitemap|assets|static|cdn|career|careers|jobs|login|admin|test|demo|account|accounts|j|search|undefined|null|favicon)$/i;
export function slugsFrom(lines, rx) {
  const out = new Set();
  for (const l of String(lines).split('\n')) { if (!l) continue; let u; try { u = JSON.parse(l).url; } catch { continue; } const m = String(u).match(rx); if (!m) continue; let s; try { s = decodeURIComponent(m[1]); } catch { continue; } if (s.length > 1 && !JUNK.test(s) && !/\.(txt|xml|ico|js|css|png)$/i.test(s)) out.add(s); }
  return [...out];
}
export async function discover({ until, log = console.log }) {
  const found = [];
  try {
    const [{ 'cdx-api': api }] = await get('https://index.commoncrawl.org/collinfo.json');
    for (const [ats, url, rx] of PATTERNS) {
      if (Date.now() > until) break;
      try {
        const q = `${api}?url=${encodeURIComponent(url)}&output=json&fl=url`, { pages = 1 } = await get(`${q}&showNumPages=true`, { timeout: 60000 });
        const set = new Set();
        for (let p = 0; p < Math.min(pages, 12) && Date.now() < until; p++) slugsFrom(await get(`${q}&page=${p}`, { as: 'text', timeout: 120000 }), rx).forEach(s => set.add(s));
        set.forEach(slug => found.push({ ats, slug })); log(`  Common Crawl ${url}: ${set.size} employers`);
      } catch (e) { log(`  Common Crawl ${url}: skipped (${e.message})`); }
    }
  } catch (e) { log(`  Common Crawl unavailable (${e.message})`); }
  for (const ats of ['greenhouse', 'lever', 'ashby']) try {
    const list = await get(`https://raw.githubusercontent.com/Feashliaa/job-board-aggregator/main/data/${ats}_companies.json`);
    if (Array.isArray(list)) { list.filter(x => typeof x === 'string' && x.length > 1).forEach(slug => found.push({ ats, slug })); log(`  Open board list, ${ats}: ${list.length} employers`); }
  } catch (e) { log(`  Open board list ${ats}: skipped (${e.message})`); }
  return found;
}
