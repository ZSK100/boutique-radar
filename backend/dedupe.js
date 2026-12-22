import { slugify } from './text.js';
const company = s => slugify(s).replace(/-(ltd|limited|llp|plc|group|holdings|uk|inc|llc|the)\b/g, '').replace(/^the-/, '');
const title = (j) => { let t = ` ${slugify(j.title)} `; for (const p of j.places) t = t.replace(new RegExp(`-?${slugify(p)}-?`, 'g'), '-'); return t.replace(/\b(uk|london|hybrid|remote|full-time|m-f-d|f-m-d|m-f-x)\b/g, '').replace(/-+/g, '-').replace(/^[\s-]+|[\s-]+$/g, ''); };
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
  return [...seen.values()].flat();
}
export const companyKey = company;
