// Scores a role out of 10 against the visitor's CV and grades. Runs entirely in the browser.
import { findSkills, SOFT, SECTORS, countTerms } from './vocab.js';
const DEG = { '1st': 4, '2:1': 3, '2:2': 2, '3rd': 1 }, PTS = { 'A*': 56, A: 48, B: 40, C: 32, D: 24, E: 16 };
const FAMILY = { STEM: /engineer|physic|math|statistic|chem|biolog|comput|science|data/i, Economics: /econom/i, Finance: /financ|banking|investment/i, Accounting: /account/i, Business: /business|management|commerce/i, Mathematics: /math|statistic|actuar/i, 'Computer science': /comput|software|informatic|\bai\b|data science/i, Engineering: /engineer/i, Physics: /physic/i, Biology: /biolog|biomed|life science|zoolog|genetic/i, Chemistry: /chem/i, Ecology: /ecolog|botan|zoolog|conservation|biolog/i, 'Environmental science': /environment|sustainab|earth|climate|geograph/i, Geography: /geograph/i, Law: /\blaw\b|llb/i, Marketing: /marketing/i, Media: /media|journalis|communicat|film/i, 'Art & design': /\bart\b|design|illustrat|architect/i, Psychology: /psycholog/i, Politics: /politic|international relations|ppe\b/i };
export const ucas = str => { const g = (String(str || '').toUpperCase().match(/A\*|[A-E]/g) || []).map(x => PTS[x]).sort((a, b) => b - a).slice(0, 3); return g.length ? g.reduce((a, b) => a + b, 0) : null; };
const gcse = v => ({ 'A*': 8, A: 7, B: 6, C: 4, D: 3 })[String(v || '').trim().toUpperCase()] || Number(String(v || '').match(/^[1-9]$/)?.[0]) || null;
const readyCache = { key: null, value: null };
export function readProfile(p) {
  const key = JSON.stringify([p.cv, p.course, p.degree, p.alevels, p.gcseMaths, p.gcseEnglish, p.visa]); if (readyCache.key === key) return readyCache.value;
  const cv = String(p.cv || ''), skills = new Set(findSkills(`${cv}\n${p.course || ''}`));
  const value = { ready: cv.trim().length > 80, skills, affinity: Object.fromEntries(Object.entries(SECTORS).map(([k, r]) => [k, countTerms(`${cv}\n${p.course || ''} ${p.course || ''}`, r)])), experience: countTerms(cv, 'intern(?:ship)?|insight|spring week|placement|work experience|volunteer|society|president|treasurer|part[- ]time|assistant|project'),
    degree: DEG[p.degree] || null, degreeLabel: p.degree, ucas: ucas(p.alevels), maths: gcse(p.gcseMaths), english: gcse(p.gcseEnglish), course: p.course || '', visa: !!p.visa };
  readyCache.key = key; readyCache.value = value; return value;
}
export function scoreRole(me, job) {
  if (!me.ready) return null;
  const parts = [], good = [], gaps = []; let cap = 10;
  const wanted = job.skills || [], have = wanted.filter(s => me.skills.has(s)), missing = wanted.filter(s => !me.skills.has(s));
  if (wanted.length) { const w = l => l.reduce((n, s) => n + (SOFT.has(s) ? .4 : 1), 0); parts.push([45, Math.min(1, w(have) / w(wanted) * 1.25)]); }
  const top = Math.max(1, ...Object.values(me.affinity)), mine = me.affinity[job.sector] || 0; parts.push([25, Math.min(1, .55 * Math.min(1, mine / 6) + .45 * mine / top)]);
  if (me.course) {
    const hit = !job.subjects?.length || job.subjects.some(s => FAMILY[s]?.test(me.course)); parts.push([12, hit ? 1 : .3]);
    if (job.subjects?.length) (hit ? good : gaps).push(hit ? `Your ${me.course} degree suits what they ask for` : `They prefer ${job.subjects.slice(0, 3).join(', ')} degrees`);
  }
  if (job.minDegree && me.degree) { const ok = me.degree >= DEG[job.minDegree]; parts.push([12, ok ? 1 : 0]); if (ok) good.push(`You meet the ${job.minDegree} they ask for`); else { gaps.push(`They ask for a ${job.minDegree}`); cap = Math.min(cap, 4.5); } }
  else if (me.degree) parts.push([6, [0, .4, .6, .9, 1][me.degree]]);
  if (job.minUcas && me.ucas) { const ok = me.ucas >= job.minUcas; parts.push([8, ok ? 1 : 0]); if (ok) good.push('Your A levels meet their minimum'); else { gaps.push(`They ask for ${job.minUcas} UCAS points at A level`); cap = Math.min(cap, 5); } }
  else if (me.ucas) parts.push([4, Math.min(1, me.ucas / 144)]);
  const g = [me.maths, me.english].filter(Boolean);
  if (g.length) { if (job.minGcse) { const ok = Math.min(...g) >= job.minGcse; parts.push([6, ok ? 1 : 0]); if (!ok) { gaps.push(`They ask for GCSE grade ${job.minGcse} in maths and English`); cap = Math.min(cap, 5); } } else parts.push([3, Math.min(1, g.reduce((a, b) => a + b, 0) / g.length / 7)]); }
  parts.push([8, Math.min(1, me.experience / 5)]);
  if (me.visa && job.sponsorship === 'no') { gaps.unshift('They say they cannot sponsor a visa'); cap = 1.5; }
  const x = parts.reduce((n, [w, v]) => n + w * v, 0) / parts.reduce((n, [w]) => n + w, 0);
  const hard = have.filter(s => !SOFT.has(s)); if (have.length) good.unshift(`Your CV shows ${(hard.length ? hard : have).slice(0, 4).join(', ')}`);
  if (missing.length) gaps.push(`Not on your CV yet: ${[...missing.filter(s => !SOFT.has(s)), ...missing.filter(s => SOFT.has(s))].slice(0, 4).join(', ')}`);
  return { score: Math.round(Math.max(1, Math.min(cap, 1 + 9 * x)) * 10) / 10, good, gaps, rough: wanted.length < 3 };
}
/** Contact details a CV usually opens with, to save typing in the email form. */
const DEG_WORD = String.raw`(?:BSc|B\.Sc|BA|B\.A|BEng|MEng|MSci|LLB|LLM|BBA|BCom|MA|MSc|M\.Sc|MPhys|MChem|MMath|MBA)`;
/** The visitor's university, course, year and grade, read from the Education part of their CV. */
export function studiesFrom(cv, now = new Date()) {
  const L = String(cv || '').split('\n').map(l => l.replace(/^[•\s]+/, '').trim()), out = { university: '', course: '', year: '', grade: '' }, UNI = /\b(?:university|college london|imperial college|london school of economics|\bLSE\b|\bUCL\b|\bSOAS\b|school of economics)/i, i = L.findIndex(l => UNI.test(l) && !/society|union|students?'|ambassador|consult/i.test(l)); if (i < 0) return out;
  const near = L.slice(i, i + 4).filter((l, k) => !k || !/^[A-Z &]{6,}$/.test(l)), line = near[0], uni = line.match(/\bCity,?\s+(?:St\.? George['’]?s,?\s+)?University of London\b|(?:The )?University of (?:the )?[A-Z][\w'’-]+(?:(?: and| &)? [A-Z][\w'’-]+){0,3}|(?:[A-Z][\w'’&-]+(?: of)? ){1,4}(?:University|College London)(?: (?:of )?(?:London|Birmingham|Belfast))?|Imperial College London|London School of Economics(?: and Political Science)?|\b(?:LSE|UCL|SOAS)\b/)?.[0] || ''; out.university = uni.trim();
  const all = near.join(' , '), piece = near.join('\n').replace(uni, ' , ').split(/\n|,|\||\s[–—-]\s|\t|\s{3,}/).map(x => x.trim()).find(x => new RegExp(`(?:^|[\\s(])${DEG_WORD}(?:$|[\\s).])`).test(x)) || '';
  out.course = piece.replace(new RegExp(`\\(?\\b${DEG_WORD}\\b\\.?\\)?`, 'g'), '').replace(/\((?:hons|honours)\)|\b(?:hons|honours)\b|\b(?:in|degree)\b|\b(?:19|20)\d\d\b.*$|\b(?:predicted|expected|first|1\s?st|2:[12])\b.*$/gi, '').replace(/^[\s:()-]+|[\s:()-]+$/g, '').replace(/\s+/g, ' ');
  out.grade = /\b(?:1\s?st|first)[ -]*class|\bfirst(?: predicted| \(|$)|\b1st\b|\b1\s?:\s?1\b/i.test(all) ? '1st' : /2\s?[:.]\s?1|upper second/i.test(all) ? '2:1' : /2\s?[:.]\s?2|lower second/i.test(all) ? '2:2' : '';
  // Only the degree's own dates count. The next line down is often a school or a first job.
  const dated = near.find(l => /\b20\d\d\b/.test(l)) || '', going = /present|now\b|current|ongoing/i.test(dated);
  const ys = [...dated.matchAll(/\b(20\d\d)\b/g)].map(m => +m[1]), acad = now.getFullYear() - (now.getMonth() < 8 ? 1 : 0), start = Math.min(...ys), long = /\b(?:MEng|MSci|MPhys|MChem|MMath)\b|year in industry|placement year|sandwich|\b4[- ]year/i.test(all) ? 4 : 3, end = ys.length > 1 ? Math.max(...ys) : (going || /predicted/i.test(all)) && ys.length ? start + long : ys[0];
  if (ys.length) { const left = end - acad; if (/\bM(?:A|Sc|BA)\b/.test(piece) && left >= 1) out.year = "master's"; else out.year = left <= 0 ? 'recent graduate' : left === 1 ? 'final-year' : left === 2 ? (long === 3 || end - start === 3 ? 'second-year' : 'penultimate-year') : ''; }
  return out;
}
export function detailsFrom(cv) {
  const t = String(cv || ''), first = t.split('\n').map(l => l.trim()).find(Boolean) || '';
  return { ...studiesFrom(t), email: t.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i)?.[0] || '', phone: t.match(/(?:\+44\s?7\d{3}|\b07\d{3})[\s-]?\d{3}[\s-]?\d{3}\b/)?.[0] || '', linkedin: t.match(/(?:www\.)?linkedin\.com\/in\/[\w%-]+/i)?.[0] || '',
    name: /^[\p{L}'’-]+(?: [\p{L}'’.-]+){1,3}$/u.test(first) && !/curriculum|vitae|resume/i.test(first) ? first.replace(/\S+/g, w => w === w.toUpperCase() && w.length > 2 ? w[0] + w.slice(1).toLowerCase() : w) : '' };
}
