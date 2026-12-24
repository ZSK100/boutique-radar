import { slugify } from './text.js';
import { CITIES } from './classify.js';
const TOWNS = new RegExp(`\\b(${CITIES.map(slugify).join('|')}|or|and)\\b`, 'g');
const company = s => slugify(s).replace(/-(ltd|limited|llp|plc|group|holdings|uk|inc|llc|the)\b/g, '').replace(/^the-/, '');
const title = (j) => { let t = ` ${slugify(j.title)} `; for (const p of j.places) t = t.replace(new RegExp(`-?${slugify(p)}-?`, 'g'), '-'); return t.replace(TOWNS, '').replace(/\b(uk|london|hybrid|remote|full-time|m-f-d|f-m-d|m-f-x)\b/g, '').replace(/-+/g, '-').replace(/^[\s-]+|[\s-]+$/g, ''); };
const body = j => (j.text || '').replace(/\W+/g, '').slice(0, 1500).toLowerCase();
const richness = j => (j.snippet ? 0 : 4) + (j.salary ? 2 : 0) + (j.closing ? 2 : 0) + (j.text?.length > 600 ? 1 : 0);
/** One card per real vacancy. Same employer + same title collapses; the same job in several cities becomes one card. */
export function dedupe(jobs) {
  const seen = new Map();
  for (const j of jobs) {
    const key = `${company(j.company)}|${title(j)}`, group = seen.get(key) || [];
    const twin = group.find(k => k.url === j.url || k.places.some(p => j.places.includes(p)) || body(k).slice(0, 300) === body(j).slice(0, 300) || j.snippet || k.snippet);
    if (!twin) { group.push({ ...j }); seen.set(key, group); continue; }
    const [keep, drop] = richness(j) > richness(twin) ? [{ ...j }, twin] : [twin, j];
    keep.places = [...new Set([...keep.places, ...drop.places])]; keep.closing ||= drop.closing; keep.salary ||= drop.salary;
    group[group.indexOf(twin)] = keep; seen.set(key, group);
  }
  // The same advert posted by a parent company and its start-up is one vacancy. Keep the name the advert talks about most.
  const out = [], byText = new Map(), says = (j, name = j.company) => (j.text || '').split(new RegExp(name.replace(/[^\w ]/g, '.').slice(0, 30), 'i')).length;
  for (const j of [...seen.values()].flat()) {
    const words = (j.text || '').replace(/[\W\d]+/g, '').toLowerCase(), k = words.length > 600 ? words.slice(200) : '', twin = (k && byText.get(k)) || out.find(o => o.company !== j.company && o.places.some(p => j.places.includes(p)) && ((says(o, j.company) > 1 && says(j, o.company) > 1 && sameTitle(o, j)) || (alike(o, j) && sameTitle(o, j))));
    if (!twin) { out.push(j); if (k) byText.set(k, j); continue; }
    if (says(j) > says(twin)) { out[out.indexOf(twin)] = j; byText.set(k, j); }
  }
  return out;
}
const tokens = (j, o) => new Set(slugify(j.title).split('-').filter(w => w && !/^(and|or|the|a|of|for|bc)$/.test(w) && !`${slugify(j.company)}-${slugify(o.company)}`.split('-').includes(w)));
const sameTitle = (a, b) => { const x = tokens(a, b), y = tokens(b, a), both = [...x].filter(w => y.has(w)).length; return both >= 2 && both / new Set([...x, ...y]).size > .8; };
/** Nearly the same advert, word for word, under two names. */
const alike = (a, b) => { const W = j => new Set((j.text || '').toLowerCase().match(/[a-z]{4,}/g) || []), x = W(a), y = W(b); if (Math.min(x.size, y.size) < 80) return false; const both = [...x].filter(w => y.has(w)).length; return both / Math.max(x.size, y.size) > .85; };
export const companyKey = company;
