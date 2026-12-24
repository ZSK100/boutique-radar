// Pulls facts out of the advert's own words. If a fact is not in the advert it stays null: nothing is guessed.
import { findSkills, BENCHMARKS } from '../shared/vocab.js';
import { toText, links, isoDay, londonToday, slugify } from './text.js';
const MONTH = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const D = '(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day,?\\s+)?(?:(\\d{1,2})(?:st|nd|rd|th|\\^th)?\\s+(?:of\\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?,?\\s*(\\d{4}|\\d{2}(?!\\d|:|\\.|\\s*(?:[ap]\\.?m|noon|midday|hrs)))?|(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s*(\\d{4})?|(\\d{1,2})[/.](\\d{1,2})[/.](\\d{4}|\\d{2}))';
const CLOSE = new RegExp(`(?:closing date|application deadline|deadline|applications? (?:window )?(?:will )?(?:close|closes|must be (?:received|submitted) by|are open until|end)|apply (?:by|before)|closes|closing on|close on|closing)[^\\n]{0,45}?${D}`, 'i');
const iso = (y, m, d) => { const x = new Date(Date.UTC(y, m - 1, d)); return x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? x.toISOString().slice(0, 10) : null; };
export function closingFrom(text, posted) {
  const m = String(text).match(CLOSE); if (!m) return null;
  const day = Number(m[1] || m[5] || m[7]), mon = m[8] ? Number(m[8]) : MONTH[(m[2] || m[4]).toLowerCase()];
  let y = m[3] || m[6] || m[9]; if (y) return iso(Number(y.length === 2 ? `20${y}` : y), mon, day);
  // No year in the advert: take the first such date on or after the day it was posted.
  const from = posted || londonToday(); y = Number(from.slice(0, 4)); const a = iso(y, mon, day);
  return a && a < from ? iso(y + 1, mon, day) : a;
}
const amount = (n, k) => { const v = Number(String(n).replace(/,/g, '')); return k ? v * 1000 : v; };
export function salaryFrom(title, text) {
  const re = /£\s?(\d{1,3}(?:,\d{3})+|\d{1,6}(?:\.\d{1,2})?)\s?(k)?(?:\s?(?:-|–|—|to)\s?£?\s?(\d{1,3}(?:,\d{3})+|\d{1,6}(?:\.\d{1,2})?)\s?(k)?)?([^\n£]{0,45})/gi;
  for (const [src, needsWord] of [[title, false], [text, true]]) for (const m of String(src || '').matchAll(re)) {
    const before = src.slice(Math.max(0, m.index - 70), m.index), around = before + m[0];
    if (/bonus|voucher|budget|raised|funding|revenue|turnover|assets|allowance|referral|worth|billion|million|stipend towards|discount/i.test(before.slice(-30)) || /^\s?(?:m|bn|b|million|billion)\b/i.test(m[5])) continue;
    let max = m[3] ? amount(m[3], m[4]) : null, min = amount(m[1], m[2] || (m[4] && Number(m[1]) < 1000));
    const hourly = /per hour|\/\s?h(?:ou)?r|an hour|p\/?h\b/i.test(m[5]), daily = /per day|a day|\/\s?day/i.test(m[5]);
    if (hourly) { if (min >= 8 && min <= 60) return { min, max: max || min, period: 'hour' }; continue; }
    if (daily) { if (min >= 60 && min <= 600) return { min, max: max || min, period: 'day' }; continue; }
    if (needsWord && !/salary|salaries|compensation|per annum|\bp\.?a\.?\b|per year|a year|annual|remuneration|\bpay\b|package|\bbase\b|basic|\bfte\b/i.test(around)) continue;
    if (min < 14000 || min > 130000) continue; if (max && (max < min || max > 200000)) max = null;
    return { min, max: max || min, period: 'year' };
  }
  return null;
}
export const annual = s => !s ? null : Math.round((s.min + s.max) / 2 * ({ year: 1, month: 12, week: 52, day: 230, hour: 1950 }[s.period] || 1));
export function minDegree(text) {
  const t = String(text);
  if (/\b(?:first[- ]class|1st)\b(?![^.\n]{0,25}\b(?:or|\/)\b[^.\n]{0,15}2[:.]1)[^.\n]{0,40}(?:degree|honours)/i.test(t) && !/2[:.]1|upper second/i.test(t)) return '1st';
  if (/2[:.]1|upper[- ]second|\b2i\b/i.test(t)) return '2:1';
  if (/2[:.]2|lower[- ]second/i.test(t)) return '2:2';
  return null;
}
const UCAS = { 'A*': 56, A: 48, B: 40, C: 32, D: 24, E: 16 };
/** Lowest A level result asked for, in UCAS points. */
export function minUcas(text) {
  const t = String(text), a = t.match(/\b(\d{2,3})\s*(?:\+\s*)?ucas/i) || t.match(/ucas[^.\n]{0,20}?\b(\d{2,3})\b/i); if (a && a[1] >= 48 && a[1] <= 168) return Number(a[1]);
  const g = t.match(/\b((?:A\*|[A-E]){3})\b[^.\n]{0,25}\bA[- ]?levels?/) || t.match(/\bA[- ]?levels?\b[^.\n]{0,40}?\b((?:A\*|[A-E]){3})\b/); return g ? g[1].match(/A\*|[A-E]/g).reduce((n, x) => n + UCAS[x], 0) : null;
}
/** Lowest GCSE maths and English grade asked for, on the 9 to 1 scale. */
export function minGcse(text) {
  const m = String(text).match(/GCSEs?\b[^.\n]{0,80}/i) || []; if (!m[0]) return null; const g = m[0].match(/\b(?:grade|grades|at)\s*([4-9]|A\*|[A-C])\b/i) || m[0].match(/\b([4-9])\s*(?:\/|or above|\+)/); if (!g) return null;
  return { 'A*': 8, A: 7, B: 6, C: 4 }[g[1].toUpperCase()] || Number(g[1]) || null;
}
const SUBJ = [['Economics', 'economics'], ['Finance', 'finance'], ['Accounting', 'accounting|accountancy'], ['Business', 'business|management'], ['Mathematics', 'math(?:s|ematics)|statistics'], ['Computer science', 'computer science|computing|software engineering'], ['Engineering', 'engineering'], ['Physics', 'physics|physical sciences'], ['Biology', 'biolog(?:y|ical)|life sciences'], ['Chemistry', 'chemistry'], ['Ecology', 'ecology|botany|conservation'], ['Environmental science', 'environmental science|sustainability'], ['Geography', 'geography'], ['Law', 'law|llb'], ['Marketing', 'marketing'], ['Media', 'media|journalism|communications'], ['Art & design', 'art|design'], ['Psychology', 'psychology'], ['Politics', 'politics|international relations|political economy'], ['STEM', 'stem|numerate|quantitative|scientific']];
/** Degree subjects named within a sentence about the degree itself. [] means any subject (or none stated). */
export function subjects(text) {
  const s = String(text).split(/[.\n]/).filter(x => /\b(degree|graduate in|bachelor|master|discipline|studying)\b/i.test(x)).join(' . ');
  if (/any (?:degree )?(?:discipline|subject|background|degree)|all (?:degree )?(?:disciplines|subjects|backgrounds)|all academic backgrounds/i.test(s)) return [];
  return SUBJ.filter(([, r]) => new RegExp(`\\b(?:${r})\\b`, 'i').test(s)).map(([n]) => n);
}
export function sponsorship(text) {
  const t = String(text);
  if (/(?:unable|not able|cannot|can't|do(?:es)? not|don't|won't|not)\b[^.\n]{0,60}(?:sponsor|visa)|without (?:requiring |the need for |needing )?(?:\w+ ){0,4}(?:visa |uk )?sponsorship|no (?:visa )?sponsorship|sponsorship (?:is )?(?:not|unavailable)|unsponsored/i.test(t)) return 'no';
  if (/(?:visa )?sponsorship (?:is |may be |can be )?(?:available|offered|provided|considered)|(?:we|can|do|able to) (?:can |will |do )?(?:offer|provide|consider)?\s?(?:visa )?sponsor/i.test(t)) return 'yes';
  return null;
}
export const noContact = text => /do not contact (?:the )?(?:company|employer|us|hiring)|no (?:direct )?(?:contact|calls|approaches) (?:from candidates|please)|please do not (?:email|call|contact)/i.test(String(text));
/** A contact address only when the advert itself prints one. */
export function contactFrom(text) {
  const mails = [...String(text).matchAll(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi)].map(m => m[0].replace(/\.$/, '')).filter(m => !/(accommodat|adjustment|privacy|dpo|gdpr|noreply|no-reply|example\.|press@|support@|agenc|greenhouse|lever\.co|ashbyhq|workable|teamtailor|recruitee|pinpoint)/i.test(m));
  return mails[0] ? { email: mails[0].toLowerCase() } : null;
}
export function summarise(text) {
  const clean = String(text).replace(/•[^\n]*/g, ' ').split(/\n+/).filter(l => l.length > 45);
  const sents = clean.flatMap(l => l.match(/[^.!?]+[.!?]+(?=\s|$)/g) || [l]).map(x => x.trim()).filter(x => x.length > 45 && x.length < 300);
  const score = x => (/\b(as (?:a|an|our)|you(?:'|’)?ll|you will|this role|the role|this (?:position|programme|opportunity)|we(?:'|’)?re (?:looking|hiring|seeking)|we are (?:looking|hiring|seeking|recruiting))\b/i.test(x) ? 3 : 0) - (/\b(equal opportunit|founded|mission|privacy|award|our values|investors|series [a-d]|cookie|benefits)\b/i.test(x) ? 3 : 0);
  const best = sents.map((x, i) => [x, score(x) - i * 0.04, i]).sort((a, b) => b[1] - a[1]).slice(0, 2).sort((a, b) => a[2] - b[2]).map(x => x[0]);
  const out = best.join(' '); return out.length > 330 ? best[0].slice(0, 330) : out;
}
const SHARED = /(greenhouse|lever|ashbyhq|workable|teamtailor|recruitee|pinpointhq|linkedin|facebook|twitter|x|instagram|youtube|youtu|tiktok|glassdoor|google|goo|bit|gov|wikipedia|indeed|apple|spotify|notion|medium|vimeo|typeform|github|bbc|ft|forbes|techcrunch|crunchbase|trustpilot|reed|adzuna)$/i;
/** The employer's own domain, taken from links in the advert, and only when it matches the company name. */
export function domainFrom(html, company, slug = '') {
  if (slug.includes('.')) return slug.replace(/^(careers|jobs)\./, '');
  const names = [slugify(company).replace(/-(ltd|limited|llp|plc|group|uk|inc)\b/g, ''), slugify(slug)].map(x => x.replace(/-/g, '')).filter(x => x.length > 2);
  for (const u of links(html)) { let h; try { h = new URL(u).hostname.replace(/^www\./, ''); } catch { continue; }
    const parts = h.split('.'), core = parts.length > 2 && /^(co|org|ac|com|net)$/.test(parts.at(-2)) ? parts.at(-3) : parts.at(-2);
    if (!core || SHARED.test(core)) continue; const c = core.replace(/-/g, '');
    if (c.length > 2 && names.some(n => n === c || (c.length > 4 && n.startsWith(c)) || (n.length > 4 && c.startsWith(n)))) return h.split('.').slice(h.split('.').indexOf(core)).join('.');
  }
  return null;
}
export function enrich(j) {
  const text = toText(j.html), posted = isoDay(j.posted);
  const closing = isoDay(j.closing) || closingFrom(text, posted);
  const salary = j.salary || salaryFrom(j.title, text);
  const mode = /remote/i.test(j.remote || '') ? 'Remote' : /hybrid/i.test(j.remote || '') || /\bhybrid\b/i.test(text) ? 'Hybrid' : /on-?site|office/i.test(j.remote || '') ? 'On-site' : null;
  return { text, posted, closing, salary, mode, skills: findSkills(`${j.title}\n${text}`), minDegree: minDegree(text), minUcas: minUcas(text), minGcse: minGcse(text), subjects: subjects(text), sponsorship: sponsorship(text), noContact: noContact(text), contact: noContact(text) ? null : contactFrom(text), summary: summarise(text) };
}
/** Typical pay when an advert gives none: live median of similar adverts first, published averages second. */
export function estimates(jobs) {
  const groups = {};
  for (const j of jobs) if (j.salary?.period === 'year' && !/Internship|Spring week/.test(j.type)) (groups[j.sector] ??= []).push(annual(j.salary));
  return job => {
    if (job.salary || /Internship|Spring week/.test(job.type)) return null;
    const g = (groups[job.sector] || []).sort((a, b) => a - b);
    const lo = g[Math.floor(g.length * .25)], hi = g[Math.floor(g.length * .75)]; if (g.length >= 10 && hi <= lo * 1.5) return { min: g[Math.floor(g.length * .25)], max: g[Math.floor(g.length * .75)], source: `${g.length} similar adverts on Boutique Radar today`, url: null };
    if (job.sector === 'Law & compliance' && !/training contract|solicitor/i.test(job.title)) return null; // that average is for law firm trainees
    const b = BENCHMARKS[job.sector]; return b ? { min: b.amount, max: b.amount, source: b.source, url: b.url } : null;
  };
}
