import { readProfile, scoreRole, detailsFrom } from './match.js';
import { writeEmail, writeFollowUp, writeNote, missing, mailLinks, NEEDED } from './email.js';
import { keyPoints } from './points.js';
import { niceSelects } from './select.js';
import { readCv } from './cv.js';
import { tailor, linesFor, review, termsFor, places, addSkill, addPoint, addFact, reword, roleText, settle, theirsOnly, seenIn, noteLines, noteAsk, sumUp, tidyNote, intentOf, targetOf, dropItem, orderAsk, editAsk, tidyLine, bestPlaces, setLine } from './tailoring.js';
import { findSkills } from './vocab.js';
import { fromText, mend, keptFile, keepFile, holdFile, textOf, plain } from './cvdoc.js';
import { drawPage, toPdf, toWord, layout, fit } from './cvout.js';
import { askWriter, hasWriter } from './ai.js';
import { hasAccounts, contact, user, shelf, signUp, signIn, resetPassword, forgetMe, removeAccount, pull, push as sendCopy, join, explain, storedFile } from './account.js';
import { STAGES, OUTCOMES, stageName, statusName, upgradeTrack, dateLabel, comingUp, when, calendar, skillGaps, LEARNABLE, tip } from './tracker.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const link = u => (/^https?:\/\//i.test(u || '') ? esc(u) : '#');
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
const daysTo = d => Math.round((Date.parse(d) - Date.parse(today())) / 864e5);
const nice = (d, y = true) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', ...(y && { year: 'numeric' }), timeZone: 'UTC' }).format(new Date(`${d.slice(0, 10)}T00:00:00Z`));
const gbp = n => `£${Number(n).toLocaleString('en-GB', { maximumFractionDigits: 2 })}`;

// ---------- what this browser remembers ----------
const KEY = 'boutique-radar:v1';
const blank = () => ({ profile: {}, saved: {}, applied: {}, mail: {}, view: {}, cvs: {}, track: {}, emailed: {}, seen: null, doc: null, mine: {}, cvAt: 0, fileId: '', owner: '' }), store = blank();
try { Object.assign(store, JSON.parse(shelf().getItem(KEY) || '{}')); } catch { /* storage blocked: everything still works for this visit */ }
if (user() && !user().stays) holdFile(true);
const jot = () => { try { shelf().setItem(KEY, JSON.stringify(store)); } catch { /* as above */ } };
const keep = () => { jot(); if (user()) saveSoon(); };
let toastTimer; const toast = t => { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('on'), 2600); };

let jobs = [], byId = new Map(), scores = new Map(), page = 1, view = 'all', meta = {}, newIds = new Set();
const PER = { year: 'a year', month: 'a month', week: 'a week', day: 'a day', hour: 'an hour' }, FULL = { year: 1, month: 12, week: 52, day: 230, hour: 1950 };
const payText = s => `${gbp(s.min)}${s.max > s.min ? ` to ${gbp(s.max)}` : ''} ${PER[s.period]}`;
const payNum = j => (j.salary ? j.salary.max * FULL[j.salary.period] : j.estimate?.max || 0);
const initials = n => n.replace(/^the /i, '').split(/[\s(]+/).filter(w => /^[\p{L}\d]/u.test(w)).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const logo = (j, cls = '') => (j.logo ? `<span class="${cls}"><img src="${esc(j.logo)}" alt="" width="48" height="48" loading="lazy" data-ini="${esc(initials(j.company))}"></span>` : `<span class="${cls} ini" aria-hidden="true">${esc(initials(j.company))}</span>`);
document.addEventListener('error', e => { const i = e.target; if (i.tagName === 'IMG' && i.dataset.ini) { const p = i.parentElement; p.classList.add('ini'); p.textContent = i.dataset.ini; } }, true);

function closes(j) {
  if (!j.closing) return { text: 'Not stated', sub: 'May close any day, so apply early' };
  const n = daysTo(j.closing); return { text: nice(j.closing), sub: n === 0 ? 'Closes today' : n === 1 ? 'Closes tomorrow' : `${n} days left`, hot: n <= 14 };
}

// ---------- scoring ----------
const me = () => readProfile(store.profile);
function rescore() { const m = me(); scores = new Map(jobs.map(j => [j.id, scoreRole(m, j)])); $('f-score-wrap').hidden = !m.ready; if (!m.ready) $('f-score').value = ''; showResult(m); }
let gaps = [], gapFrom = '';
function findGaps(m) {
  const mine = jobs.filter(j => store.saved[j.id] || store.track[j.id]), mineGaps = mine.length >= 3 ? skillGaps(mine, m.skills, LEARNABLE) : []; gapFrom = mineGaps.length > 1 ? 'saved and applied roles' : 'best matches';
  return mineGaps.length > 1 ? mineGaps : skillGaps(jobs.filter(j => j.type !== 'Spring week').sort((a, b) => scores.get(b.id).score - scores.get(a.id).score).slice(0, 40), m.skills, LEARNABLE);
}
function showResult(m) {
  $('cvbar-t').textContent = m.ready ? 'Your CV is ready to tailor' : 'Add your CV to have it tailored to each role and boost your chances!'; $('cvbar-s').textContent = m.ready ? `${store.profile.file || 'Pasted text'}. Press “Tailor CV” on any role.` : 'You also get a match score out of 10. It takes a minute, and your name and contact details stay in your browser.'; $('cvbar-b').textContent = m.ready ? 'Change' : 'Add my CV';
  gaps = m.ready ? findGaps(m) : []; if (m.ready && store.doc?.kind === 'pdf' && !(store.doc.v >= 3 && !store.doc.old)) { $('cvbar-t').textContent = 'Upload your CV once more'; $('cvbar-s').textContent = 'We now copy your exact spacing, dates and page size. It takes a few seconds, and your grades are still saved.'; } else if (gaps.length) $('cvbar-s').textContent += ` Often asked for, but missing: ${gaps.slice(0, 3).map(g => g.skill).join(', ')}.`;
  const box = $('cv-result'); box.hidden = !m.ready; $('eg').hidden = m.ready; if (!m.ready) return;
  const all = jobs.filter(j => j.type !== 'Spring week').map(j => scores.get(j.id).score), strong = all.filter(s => s >= 7).length, best = Math.max(0, ...all);
  box.innerHTML = `<strong>${strong ? `${strong} strong ${strong === 1 ? 'match' : 'matches'} at 7 or above` : `Your best match today is ${best} out of 10`}</strong><span>${m.skills.size ? 'Found on your CV:' : 'We could not pick out any skills. Name your tools and tasks plainly on your CV.'}</span><div class="chips">${[...m.skills].slice(0, 18).map(s => `<span>${esc(s)}</span>`).join('')}</div>${gaps.length ? `<div class="gaps"><b>What to work on next</b><p>These come up most in your ${gapFrom}, and we can’t see them on your CV.</p><ul>${gaps.map(g => `<li><button type="button" data-gap="${esc(g.skill)}">${esc(g.skill)}</button><span>Asked for by ${g.count} of ${g.of}. ${esc(tip(g.skill))}</span></li>`).join('')}</ul></div>` : ''}<div><a class="btn sun" href="#roles" id="see-best">See my best matches</a></div>`;
}

// ---------- roles ----------
const PROG = { grad: ['Graduate and early careers', j => !/Internship|Spring week/.test(j.type)], intern: ['Internships', j => j.type === 'Internship'], spring: ['Spring weeks', j => j.type === 'Spring week'] };
// What to add in brackets after the title, so nobody wastes time on something they cannot apply for.
const WHO = { final: 'final-year students can apply', graduates: 'recent graduates can apply', first: 'for first-year students' };
const who = j => (j.type === 'Internship' ? WHO[j.who] || 'check which years can apply' : j.type === 'Spring week' ? WHO[j.who] || 'check which years can apply' : '');
/** The coding label. It appears on every role, so nobody finds out at the interview. */
function coding(j) {
  const c = j.coding, l = c?.langs?.length ? (c.langs.length > 4 ? `${c.langs.slice(0, 3).join(', ')} and ${c.langs.length - 3} more` : c.langs.join(', ')) : '';
  if (!c) return { cls: '', text: 'No coding mentioned' }; if (c.level === 'none') return { cls: 'ok', text: 'No coding experience needed' };
  return c.level === 'needed' ? { cls: 'need', text: `Coding needed${l ? `: ${l}` : ''}` } : c.level === 'helpful' ? { cls: 'help', text: `Coding helpful${l ? `: ${l}` : ''}` } : { cls: 'help', text: `Uses ${l}` };
}
const wantsCode = (j, v) => { const c = j.coding; return v === 'no' ? !c || c.level === 'none' : v === 'yes' ? c?.level === 'needed' : !!c && [...c.langs, ...(c.also || [])].includes(v); };
const F = ['prog', 'place', 'sector', 'close', 'pay', 'code', 'mode', 'score'], T = ['stated', 'visa'];
function filtered() {
  const v = Object.fromEntries(F.map(k => [k, $(`f-${k}`).value])), q = $('q').value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return jobs.filter(j => {
    if (view === 'saved' && !store.saved[j.id]) return false;
    if (view === 'new' && !newIds.has(j.id)) return false; if (v.code && !wantsCode(j, v.code)) return false;
    if (v.place && !j.places.includes(v.place)) return false;
    if (v.sector && j.sector !== v.sector) return false; if (v.prog && !PROG[v.prog][1](j)) return false;
    if (v.mode && j.mode !== v.mode) return false;
    if (v.close === 'none' ? j.closing : v.close && !(j.closing && daysTo(j.closing) <= +v.close)) return false;
    if (v.pay && payNum(j) < +v.pay) return false; if (v.score && !(scores.get(j.id)?.score >= +v.score)) return false;
    if ($('f-stated').checked && !j.salary) return false; if ($('f-visa').checked && j.sponsorship === 'no') return false;
    if (q.length) { const hay = `${j.title} ${j.company} ${j.places.join(' ')} ${j.sector} ${j.type} ${who(j)} ${j.skills.join(' ')} ${j.summary}`.toLowerCase(); if (!q.every(w => hay.includes(w))) return false; }
    return true;
  }).sort(ORDER[$('sort').value] || ORDER.closing);
}
const byClose = (a, b) => (a.closing || '9999').localeCompare(b.closing || '9999') || a.company.localeCompare(b.company);
const ORDER = { closing: byClose, match: (a, b) => (a.type === 'Spring week') - (b.type === 'Spring week') || (scores.get(b.id)?.score || 0) - (scores.get(a.id)?.score || 0) || byClose(a, b), new: (a, b) => (b.posted || b.firstSeen || '').localeCompare(a.posted || a.firstSeen || '') || byClose(a, b), pay: (a, b) => !!b.salary - !!a.salary || payNum(b) - payNum(a) || byClose(a, b), az: (a, b) => a.company.localeCompare(b.company) || a.title.localeCompare(b.title) };
const colour = s => (s >= 7 ? 'var(--good)' : s >= 4.5 ? '#dd9a12' : 'var(--soft)');
function card(j) {
  const c = closes(j), s = scores.get(j.id), saved = !!store.saved[j.id], t = store.track[j.id], code = coding(j), K = j.coding, e = j.estimate, range = e && (e.max > e.min ? `${gbp(e.min)} to ${gbp(e.max)}` : gbp(e.min));
  const est = e ? `${e.label || (e.max > e.min ? 'Similar roles' : 'Industry average')}: ${range} (${e.url ? `<a href="${link(e.url)}" target="_blank" rel="noopener">${esc(e.source)}</a>` : esc(e.source)})` : j.type === 'Spring week' ? 'Spring weeks are often unpaid, so ask about travel costs' : j.type === 'Internship' ? 'No reliable estimate for internships' : 'No reliable estimate for this industry';
  const pay = j.salary ? esc(payText(j.salary)) : j.unpaid ? 'Unpaid' : j.competitive ? 'Competitive pay' : 'Pay not stated';
  return `<article class="job" id="role-${j.id}" data-id="${j.id}">${logo(j, 'lg')}
  <div class="main"><h3><button type="button" data-act="full" class="title" aria-expanded="false">${esc(j.title)}</button>${who(j) ? ` <span class="who${j.who === 'final' || j.who === 'graduates' ? ' yes' : ''}">(${esc(who(j))})</span>` : ''}</h3><p class="co"><b>${esc(j.company)}</b>, ${esc(j.places.length > 3 ? `${j.places.slice(0, 3).join(', ')} and ${j.places.length - 3} more` : j.places.join(', '))}</p>
    <p class="key">${t ? `<span class="on ${t.outcome}">${esc(statusName(t))}</span>` : newIds.has(j.id) ? '<span class="on">New</span>' : ''}<span><b>${pay}</b>${!j.salary && range && !j.unpaid ? `, similar roles ${range}` : ''}</span><span class="${c.hot ? 'hot' : ''}">${j.closing ? `Closes ${esc(nice(j.closing, false))}, ${esc(c.sub.toLowerCase().replace('closes ', ''))}` : '<b>No closing date</b> given'}</span><span class="code ${code.cls}">${K ? esc(code.text) : '<b>No coding</b> mentioned'}</span></p></div>
  ${s ? `<div class="dial" style="--p:${s.score};--c:${colour(s.score)}" role="img" aria-label="Match score ${s.score} out of 10${s.rough ? ', rough' : ''}">${s.score}<small>${s.rough ? 'rough' : 'of 10'}</small></div>` : `<button class="dial none" type="button" data-act="cv">Get score</button>`}
  <div class="acts"><button class="btn sun" type="button" data-act="tailor">Tailor CV</button><a class="btn blue" href="${link(j.applyUrl)}" target="_blank" rel="noopener" data-act="apply">Apply</a><button class="btn plain det" type="button" data-act="full" aria-expanded="false">Description</button><button class="btn plain" type="button" data-act="save" aria-pressed="${saved}">${saved ? 'Saved' : 'Save'}</button></div>
  <div class="fold" hidden>
    <dl class="facts"><div><dt>Pay</dt><dd>${pay}${j.salary ? '' : `<small>${j.unpaid ? 'Stated in the advert' : est}</small>`}</dd></div><div><dt>Closes</dt><dd${c.hot ? ' class="hot"' : ''}>${esc(c.text)}<small>${esc(c.sub)}</small></dd></div><div><dt>Opened</dt><dd>${j.posted ? esc(nice(j.posted)) : 'Not stated'}${j.posted && daysTo(j.posted) < -120 ? '<small>This has been up a while, so check it’s still open</small>' : ''}</dd></div>
    <div class="cd"><dt>Coding</dt><dd>${esc(code.text)}${K?.also?.length ? `<small>Also helpful: ${esc(K.also.join(', '))}</small>` : ''}${K?.says ? `<small>The advert says: “${esc(K.says)}”</small>` : ''}</dd></div></dl>
    <div class="points"></div>
    <p class="key also">${[esc(j.sector), esc(j.type), j.size && `${esc(j.size)} firm`, j.mode && esc(j.mode), j.minDegree && `${esc(j.minDegree)} needed`, j.sponsorship === 'no' ? '<b class="hot">No visa sponsorship</b>' : j.sponsorship === 'yes' && 'Sponsorship mentioned'].filter(Boolean).map(x => `<span>${x}</span>`).join('')}</p>
    ${j.note ? `<p class="note">${esc(j.note)}</p>` : ''}
    ${s ? `<div class="why-score">${s.good.slice(0, 2).map(x => `<span class="g">${esc(x)}</span>`).join('')}${s.gaps.slice(0, 2).map(x => `<span class="m">${esc(x)}</span>`).join('')}</div>` : ''}
    <a class="btn blue whole" href="${link(j.url)}" target="_blank" rel="noopener">Read the full job description from ${esc(j.company)}<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M6 3h7v7M13 3 4 12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></a>
    <div class="acts more-acts"><button class="btn sun" type="button" data-act="done" aria-pressed="${!!t}">${t ? 'In my applications' : 'Mark as applied'}</button><button class="btn plain" type="button" data-act="mail">Write to the firm</button></div></div></article>`;
}
// ---------- page numbers ----------
const SIZE = 10, narrow = matchMedia('(max-width:600px)');
/** Every number when they fit. On a phone, or with a very long list, the first, last and nearby ones. */
function pageList(n) {
  const near = narrow.matches ? 1 : 3; if (n <= (narrow.matches ? 6 : 20)) return Array.from({ length: n }, (_, i) => i + 1);
  const out = []; for (let i = 1; i <= n; i++) if (i === 1 || i === n || Math.abs(i - page) <= near) { if (out.length && i - out.at(-1) > 1) out.push(0); out.push(i); } return out;
}
function drawPages(n, total) {
  $('pager').hidden = n < 2; if (n < 2) return;
  const arrow = (to, name, d) => `<button type="button" data-page="${to}" aria-label="${name} page"${to < 1 || to > n ? ' disabled' : ''}><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;
  $('pages').innerHTML = arrow(page - 1, 'Previous', 'M10 3 5 8l5 5') + pageList(n).map(p => (p ? `<button type="button" data-page="${p}" aria-label="Page ${p}"${p === page ? ' aria-current="page"' : ''}>${p}</button>` : '<span aria-hidden="true">…</span>')).join('') + arrow(page + 1, 'Next', 'M6 3l5 5-5 5');
  $('page-note').textContent = `Showing ${(page - 1) * SIZE + 1} to ${Math.min(total, page * SIZE)} of ${total} roles`;
}
function render() {
  const list = filtered(), n = F.filter(k => k !== 'prog' && $(`f-${k}`).value).length + T.filter(k => $(`f-${k}`).checked).length;
  document.querySelectorAll('[data-prog]').forEach(b => b.setAttribute('aria-pressed', b.dataset.prog === $('f-prog').value));
  $('filter-n').textContent = n ? `(${n})` : ''; const vn = jobs.filter(j => newIds.has(j.id)).length; $('view-new').hidden = !vn; $('view-new').textContent = `New (${vn})`; $('track-n').textContent = Object.keys(store.track).length;
  const app = view === 'applied'; $('roles-h').textContent = app ? 'My applications' : 'Open roles'; $('fresh').hidden = app; $('board').hidden = !app; for (const x of ['layout', 'progs', 'sort-wrap', 'match']) $(x).hidden = app; $('filter-btn').style.display = app ? 'none' : ''; $('saved-n').textContent = jobs.filter(j => store.saved[j.id]).length; if (app) { const k = Object.keys(store.track).length; $('count').textContent = `${k} ${k === 1 ? 'application' : 'applications'}`; drawBoard(); return; }
  $('count').textContent = `${list.length} ${list.length === 1 ? 'role' : 'roles'}${list.length !== jobs.length ? ` of ${jobs.length}` : ''}`;
  const pages = Math.max(1, Math.ceil(list.length / SIZE)); page = Math.min(page, pages);
  $('list').innerHTML = list.length ? list.slice((page - 1) * SIZE, page * SIZE).map(card).join('') : `<div class="empty"><strong>${view === 'saved' && !n ? 'Nothing saved yet' : 'No roles fit all of those filters'}</strong><span>${view === 'saved' && !n ? 'Press Save on any role and it will appear here.' : 'Try removing one, or widen the city or closing date.'}</span><button class="btn blue" type="button" data-act="reset">Show all roles</button></div>`;
  drawPages(pages, list.length);
}
const again = () => { page = 1; store.view = Object.fromEntries([...F.map(k => [k, $(`f-${k}`).value]), ...T.map(k => [k, $(`f-${k}`).checked]), ['sort', $('sort').value]]); keep(); render(); };
function clear() { F.forEach(k => { $(`f-${k}`).value = ''; }); T.forEach(k => { $(`f-${k}`).checked = false; }); $('q').value = ''; again(); }
function setView(v) { view = v; document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === v)); page = 1; render(); }
function goTo(id) {
  let list = filtered(); if (!list.some(j => j.id === id)) { view = 'all'; clear(); setView('all'); list = filtered(); }
  const at = list.findIndex(j => j.id === id); if (at < 0) return; const p = Math.floor(at / SIZE) + 1; if (p !== page) { page = p; render(); }
  const el = $(`role-${id}`); el.scrollIntoView({ block: 'start' }); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
}
async function toggleFull(art, j) {
  const fold = art.querySelector('.fold'), box = fold.querySelector('.points'), open = fold.hidden; art.querySelectorAll('[data-act=full]').forEach(b => b.setAttribute('aria-expanded', open)); art.querySelector('.det').textContent = open ? 'Hide' : 'Description'; art.classList.toggle('open', open); fold.hidden = !open;
  if (!open || box.dataset.ready) return; box.innerHTML = '<p class="src">Loading</p>';
  const list = (t, a) => (a.length ? `<div><h4>${t}</h4><ul>${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '');
  try {
    const k = keyPoints(await advertOf(j));
    box.innerHTML = `${k.tasks.length ? '' : `<div><h4>In short</h4><p>${esc(j.summary || 'Open the full job description to see what this role involves.')}</p></div>`}${list('What you’d do', k.tasks)}${list('What they’re looking for', k.asks)}`; box.dataset.ready = 1;
  } catch { box.innerHTML = `<p>${esc(j.summary || 'The key points did not load. The full job description is below.')}</p>`; }
}
const snap = j => ({ title: j.title, company: j.company, url: j.applyUrl || j.url || '' });
function markApplied(j, on) { if (on) { store.applied[j.id] = today(); store.track[j.id] = { stage: 'applied', outcome: '', on: today(), date: '', note: '', ...snap(j) }; } else { delete store.applied[j.id]; delete store.track[j.id]; } keep(); $('track-n').textContent = Object.keys(store.track).length; }

// ---------- applications tracker ----------
const jobFor = id => byId.get(id) || { id, ...store.track[id], places: [] };
function drawUp() {
  const up = comingUp({ track: store.track, saved: jobs.filter(j => store.saved[j.id]), today: today() });
  $('up').innerHTML = up.length ? `<ol>${up.slice(0, 8).map(u => `<li class="${u.n <= 2 ? 'now' : ''}"><b>${u.kind === 'chase' ? 'Now' : when(u.n)}</b><span>${u.kind === 'update' ? `${esc(u.do)} <strong>${esc(u.who)}</strong>` : `${esc(u.do)} <strong>${esc(u.who)}</strong>`}<small>${esc(u.title)}</small></span>${u.kind === 'chase' ? `<button class="btn plain" type="button" data-b="chase" data-id="${u.id}">Write follow-up</button>` : u.kind === 'apply' ? `<button class="btn plain" type="button" data-go="${u.id}">See role</button>` : u.kind === 'update' ? '' : `<button class="btn plain" type="button" data-b="cal" data-id="${u.id}">Add to calendar</button>`}</li>`).join('')}</ol>` : '<p class="why">Nothing due. Add dates to your applications, or save roles, and what’s next will show here.</p>';
}
const opts = (list, now) => list.map(([v, l]) => `<option value="${v}"${v === (now || '') ? ' selected' : ''}${v === 'yes' ? ' data-tone="good"' : v === 'no' ? ' data-tone="bad"' : ''}>${l}</option>`).join('');
const chaseDue = t => !t.outcome && t.stage === 'applied' && !t.chased && daysTo(t.on) <= -7;
function row([id, t]) {
  const j = byId.get(id), gone = !j && /^[a-f\d]{12}$/.test(id), name = esc(`${t.title} at ${t.company}`);
  return `<tr class="app" data-id="${id}" data-out="${t.outcome}"><td class="c-co" data-label="Company"><span class="firm">${logo(j || t, 'lg')}<b>${esc(t.company)}</b></span></td>
    <td data-label="Role">${esc(t.title)}<small>Applied ${esc(nice(t.on, false))}${gone ? '. Advert has come down' : ''}</small></td>
    <td data-label="Stage"><select data-f="stage" aria-label="Stage for ${name}">${opts(STAGES, t.stage)}</select></td>
    <td data-label="Outcome" class="c-out"><select data-f="outcome" aria-label="Outcome for ${name}">${opts(OUTCOMES, t.outcome)}</select></td>
    <td data-label="Next date"><input type="date" data-f="date" aria-label="${dateLabel(t.stage)}, ${name}" title="${dateLabel(t.stage)}" value="${esc(t.date || '')}"><button class="cal-link" type="button" data-b="cal"${t.date && !t.outcome ? '' : ' hidden'}>Add to calendar</button></td>
    <td data-label="Notes" class="c-note"><textarea data-f="note" rows="1" aria-label="Notes for ${name}" placeholder="Add a note">${esc(t.note || '')}</textarea></td>
    <td class="c-act"><button class="btn ${chaseDue(t) ? 'sun' : 'plain'}" type="button" data-b="chase"${t.outcome ? ' hidden' : ''}>Follow up</button>${/^https?:/i.test(t.url) ? `<a class="btn plain" href="${link(t.url)}" target="_blank" rel="noopener">Advert</a>` : ''}<button class="bin" type="button" data-b="del" aria-label="Remove ${name}" title="Remove"><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M3.500 5.500h13M8 5.500V3.500h4v2M5.500 5.500l.7 11h7.600l.7-11M8.500 9v4.500M11.500 9v4.500" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round"/></svg><span></span></button></td></tr>`;
}
function drawBoard() {
  // Still in play first, then offers and wins, then the ones that did not work out. Newest first within each.
  const rank = t => (t.outcome === 'no' ? 2 : t.outcome === 'yes' ? 1 : 0), T = Object.entries(store.track).sort((a, b) => rank(a[1]) - rank(b[1]) || b[1].on.localeCompare(a[1].on) || a[1].company.localeCompare(b[1].company)), n = f => T.filter(([, t]) => f(t)).length;
  const totals = [['Applications', T.length, ''], ['In progress', n(t => !t.outcome), ''], ['Successful', n(t => t.outcome === 'yes'), 'good'], ['Unsuccessful', n(t => t.outcome === 'no'), 'bad']];
  $('board').innerHTML = `<div class="steps">${totals.map(([l, c, k]) => `<div class="${c ? `has ${k}` : ''}"><b>${c}</b><span>${l}</span></div>`).join('')}</div>
  ${T.length ? `<div class="tbl"><table><thead><tr><th>Company</th><th>Role</th><th>Stage</th><th>Outcome</th><th>Next date</th><th>Notes</th><th><span class="vh">Actions</span></th></tr></thead><tbody>${T.map(row).join('')}</tbody></table></div>` : '<div class="empty"><strong>No applications logged yet</strong><span>Open a role’s description and press “Mark as applied”. You can also add one from anywhere else below.</span><button class="btn blue" type="button" data-b="browse">Browse roles</button></div>'}
  <form id="add-app" class="add"><h3>Add one from elsewhere</h3><label>Company<input id="add-co" required maxlength="80"></label><label>Role<input id="add-ti" required maxlength="120"></label><label>Link to the advert<input id="add-url" type="url" placeholder="https://"></label><button class="btn blue">Add</button></form>
  <section class="up" aria-labelledby="up-h"><h3 id="up-h">Coming up</h3><div id="up"></div></section>`;
  niceSelects($('board')); $('board').querySelectorAll('textarea').forEach(grow); drawUp();
}
const grow = x => { x.style.height = 'auto'; x.style.height = `${Math.min(86, x.scrollHeight + 3)}px`; };
$('board').addEventListener('change', e => {
  const f = e.target.dataset.f, id = e.target.closest('.app')?.dataset.id, t = store.track[id]; if (!t || f === 'note') return;
  t[f] = e.target.value; if (f === 'stage') { t.date = ''; if (t.stage === 'offer' && !t.outcome) t.outcome = 'yes'; } keep();
  if (f === 'date') { drawUp(); e.target.closest('.app').querySelector('[data-b=cal]').hidden = !t.date || !!t.outcome; return; }
  drawBoard(); document.querySelector(`.app[data-id="${id}"] [data-f=${f}]`)?.focus({ preventScroll: true });
  toast(t.outcome === 'yes' ? `Congratulations! ${t.company} said yes.` : t.outcome === 'no' ? 'Their loss. Ask for feedback, it helps with the next one.' : f === 'outcome' ? 'Back in progress' : `Moved to ${stageName(t.stage)}. Add the date so it shows in Coming up.`);
});
$('board').addEventListener('input', e => { if (e.target.dataset.f === 'note') { store.track[e.target.closest('.app').dataset.id].note = e.target.value; keep(); grow(e.target); } });
$('board').addEventListener('submit', e => {
  e.preventDefault(); const company = $('add-co').value.trim(), title = $('add-ti').value.trim(), url = $('add-url').value.trim(); if (!company || !title) return;
  const id = `own-${Date.now().toString(36)}`; store.track[id] = { stage: 'applied', on: today(), date: '', note: '', outcome: '', company, title, url: /^https?:\/\//i.test(url) ? url : '' }; store.applied[id] = today(); keep(); render(); toast(`${company} added`);
});
let removing = '';
$('board').addEventListener('click', e => {
  const b = e.target.closest('[data-b]'); if (!b) return; const id = b.dataset.id || b.closest('.app')?.dataset.id, t = store.track[id], a = b.dataset.b;
  if (a === 'browse') setView('all'); else if (a === 'chase') openMail(jobFor(id), 'follow');
  else if (a === 'cal') { save(new Blob([calendar(t, id)], { type: 'text/calendar' }), `${t.company} ${dateLabel(t.stage)}`.replace(/[^\p{L}\d ._-]/gu, ''), 'ics'); toast('Open the file to add it to your calendar'); }
  else if (a === 'del') { if (removing !== id) { removing = id; b.classList.add('sure'); b.lastChild.textContent = 'Sure?'; setTimeout(() => { removing = ''; if (b.isConnected) { b.classList.remove('sure'); b.lastChild.textContent = ''; } }, 4000); return; } removing = ''; delete store.track[id]; delete store.applied[id]; keep(); render(); toast('Removed'); }
});
let dl; const downloads = () => (dl ??= window.claude?.use ? Promise.race([window.claude.use('downloads').catch(() => null), new Promise(r => setTimeout(r, 8000, null))]) : Promise.resolve(null)); downloads();
async function save(blob, name, ext) { const d = await downloads(); if (d) { await d.save({ filename: `${name}.${ext}`, data: blob }); return; } const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${name}.${ext}`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); }
$('list').addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return; const a = b.dataset.act, art = b.closest('.job'), j = byId.get(art?.dataset.id);
  if (a === 'cv') openCv();
  else if (a === 'tailor') openTailor(j);
  else if (a === 'reset') { clear(); setView('all'); }
  else if (a === 'full') toggleFull(art, j);
  else if (a === 'mail') openMail(j);
  else if (a === 'save') { const on = !store.saved[j.id]; if (on) store.saved[j.id] = today(); else delete store.saved[j.id]; keep(); if (view === 'saved') render(); else { b.setAttribute('aria-pressed', on); b.textContent = on ? 'Saved' : 'Save'; $('saved-n').textContent = jobs.filter(x => store.saved[x.id]).length; } toast(on ? 'Saved' : 'Removed from saved'); }
  else if (a === 'done') { if (store.track[j.id]) { setView('applied'); $('roles').scrollIntoView(); return; } markApplied(j, true); b.setAttribute('aria-pressed', true); b.textContent = 'In my applications'; art.querySelector('.key .on')?.remove(); art.querySelector('.key').insertAdjacentHTML('afterbegin', '<span class="on">Applied</span>'); toast(cheer(j)); }
  else if (a === 'apply') waitForReturn(j);
});

// ---------- the nudge when someone comes back from applying ----------
let sentOff = null, nudgeJob = null, nudgeTimer;
const hideNudge = () => { clearTimeout(nudgeTimer); $('nudge').classList.remove('on'); };
function nudge() {
  const j = sentOff; sentOff = null; if (!j || document.querySelector('dialog[open]')) return; nudgeJob = j;
  // Some adverts ask people not to get in touch, so those get a different message.
  $('nudge-h').textContent = j.noContact ? 'Nice one, that’s another step closer!' : 'Applied? Now make them remember you!'; $('nudge-t').textContent = j.noContact ? `Log ${j.company} in your applications so you never lose track.` : `Send ${j.company} a quick, personal email and boost your chances. We’ll do the heavy lifting and write it for you.`;
  $('nudge-mail').hidden = !!j.noContact; $('nudge').classList.toggle('quiet', !!j.noContact); $('nudge-done').hidden = !!store.track[j.id]; if (j.noContact && store.track[j.id]) return;
  const n = $('nudge'); n.classList.remove('on'); void n.offsetWidth; n.classList.add('on'); clearTimeout(nudgeTimer); nudgeTimer = setTimeout(hideNudge, 10000);
}
function waitForReturn(j) { sentOff = j; hideNudge(); setTimeout(() => { if (!document.hidden && document.hasFocus()) nudge(); }, 2500); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) nudge(); }); addEventListener('focus', () => { if (!document.hidden) nudge(); }); addEventListener('pageshow', e => { if (e.persisted) nudge(); });
$('nudge-x').addEventListener('click', hideNudge); $('nudge-mail').addEventListener('click', () => { hideNudge(); openMail(nudgeJob); });
$('nudge-done').addEventListener('click', () => { hideNudge(); if (!store.track[nudgeJob.id]) markApplied(nudgeJob, true); render(); toast(cheer(nudgeJob)); });

// ---------- hero, closing first, daily goal ----------
function hero() {
  // Roles with a closing date are placed by urgency. The rest take turns: companies found today first, then a different set each day.
  const day = today(), turn = j => { let h = 2166136261; for (const c of day + j.company) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ h >>> 13) >>> 0; };
  const seen = new Set(), pick = [...jobs].sort((a, b) => (a.closing || b.closing ? byClose(a, b) : !!b.logo - !!a.logo || (b.firstSeen === day) - (a.firstSeen === day) || turn(a) - turn(b))).filter(j => !seen.has(j.company) && seen.add(j.company)), rings = [[], [], []];
  for (const j of pick) { const n = j.closing ? daysTo(j.closing) : 999, r = n <= 14 ? 0 : n <= 45 ? 1 : 2, room = [3, 4, 6][r]; if (rings[r].length < room) rings[r].push(j); }
  const R = [16, 28.5, 42.5], from = [68, 50, 28], place = (r, i, n) => { const t = (n > 1 ? from[r] + i * (360 - 2 * from[r]) / (n - 1) : 90) * Math.PI / 180; return `left:${(50 + R[r] * Math.sin(t)).toFixed(1)}%;top:${(50 - R[r] * Math.cos(t)).toFixed(1)}%`; };
  $('blips').innerHTML = rings.flatMap((ring, r) => ring.map((j, i) => `<button class="blip" type="button" data-go="${j.id}" style="${place(r, i, ring.length)};animation-delay:${(.5 + r * .15 + i * .07).toFixed(2)}s" aria-label="${esc(`${j.title} at ${j.company}. ${closes(j).sub}`)}">${j.logo ? `<img src="${esc(j.logo)}" alt="" data-ini="${esc(initials(j.company))}">` : `<span class="ini">${esc(initials(j.company))}</span>`}<span class="tip">${esc(j.company)}<br>${esc(closes(j).sub)}</span></button>`)).join('');
  
  $('quick').innerHTML = Object.entries(PROG).map(([k, [n, f]]) => `<button type="button" data-quick="${k}"><b>${jobs.filter(f).length}</b><span>${n}</span></button>`).join('');
  const firms = new Set(jobs.map(j => j.company)).size, when = nice(meta.updated), late = meta.stats?.boards && Date.now() - Date.parse(meta.updated) > 3 * 864e5;
  $('fresh').textContent = !meta.stats?.boards ? `Preview list: ${jobs.length} roles at ${firms} employers, each found live by ${nice(jobs.map(j => j.checked).sort().at(-1) || meta.updated)}. The daily search begins once the site is online.` : `${firms} employers. ${newIds.size ? `${newIds.size} new ${newIds.size === 1 ? 'role' : 'roles'} since your last visit on ${nice(store.seen.baseAt, false)}. ` : ''}${late ? 'Last refreshed' : 'Refreshed'} ${when}${late ? ', so check adverts are still open' : ''}.`;
  const soon = jobs.filter(j => j.closing).sort(byClose).slice(0, 5); document.querySelector('.soon').hidden = !soon.length;
  $('soon').innerHTML = soon.map(j => `<button type="button" data-go="${j.id}"><b>${esc(j.company)}</b><span>${esc(j.title)}</span><em>${daysTo(j.closing) > 1 ? `<i>${daysTo(j.closing)}</i>days left` : esc(closes(j).sub)}</em></button>`).join('');
}
document.querySelectorAll('a[href="#match"]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); openCv(); }));
document.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g) goTo(g.dataset.go); const k = e.target.closest('[data-gap]')?.dataset.gap; if (k) { fresh(() => { $('q').value = k; }); $('match').open = false; } if (e.target.closest('#see-best')) { $('sort').value = 'match'; again(); } });
function cheer(j) {
  const n = Object.values(store.applied).filter(d => d === today()).length;
  return n === 1 ? `Logged. That’s your first today. Good luck with ${j.company}.` : n < 3 ? `Logged. ${n} today, and three good ones beat thirty rushed.` : `Logged. ${n} today. That’s a proper day’s work.`;
}
const openCv = () => { $('cv-go').textContent = waiting ? `Tailor my CV for ${waiting.company}` : 'Save and score the roles'; $('match').open = true; $('match').scrollIntoView(); $('cv-file').focus({ preventScroll: true }); };

// ---------- CV and grades ----------
const P = ['course', 'degree', 'alevels', 'gcseMaths', 'gcseEnglish'];
function fillProfile() { P.forEach(k => { $(`p-${k}`).value = store.profile[k] || ''; }); $('p-visa').checked = !!store.profile.visa; $('cv-text').value = store.profile.cv || ''; if (store.profile.cv) { $('drop-title').textContent = store.profile.file || 'Your CV is loaded'; $('drop-sub').textContent = 'Choose another file to replace it.'; $('cv-view').hidden = false; } else { $('cv-view').hidden = true; $('drop-title').textContent = 'Choose your CV'; $('drop-sub').textContent = 'or drop it here. PDF, Word or text, up to 10 MB.'; } }
const say = (t, c = '') => { $('cv-msg').textContent = t; $('cv-msg').className = `msg ${c}`; };
async function takeFile(f) {
  if (!f) return; say(`Reading ${f.name}`);
  try { const got = await readCv(f); store.profile.cv = got.text; store.doc = got.doc; store.profile.file = f.name; store.cvs = {}; store.cvAt = Date.now(); store.fileId = Math.random().toString(36).slice(2, 12); keep(); fillProfile(); rescore(); $('sort').value = 'match'; again(); say(waiting ? `CV read. Add grades if you like, then press the button below.` : 'CV read. Every role now has a score.', 'ok'); } catch (e) { say(e.message || 'That file could not be read. Paste the text instead.', 'bad'); }
}
/** Shows the CV they gave us: the real file for a PDF, or our copy of it for anything else. */
$('cv-view').addEventListener('click', async () => {
  const d = store.doc ? master() : store.profile.cv ? fromText(store.profile.cv) : null, box = $('see-page'); if (!d) return; $('see-name').textContent = store.profile.file || 'Pasted text'; $('see-open').hidden = true; box.replaceChildren(); if (!$('see').open) $('see').showModal(); $('see').scrollTop = 0; const buf = d.kind === 'pdf' ? await keptFile() : null;
  if (buf) try {
    const url = URL.createObjectURL(new Blob([buf], { type: 'application/pdf' })); $('see-open').href = url; $('see-open').hidden = false; $('see').addEventListener('close', () => setTimeout(() => URL.revokeObjectURL(url), 60000), { once: true });
    const pdf = await import('./vendor/pdf.js'); pdf.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf.worker.js', import.meta.url).href; const f = await pdf.getDocument({ data: new Uint8Array(buf.slice(0)), isEvalSupported: false }).promise;
    for (let n = 1; n <= Math.min(f.numPages, 6); n++) { const p = await f.getPage(n), v = p.getViewport({ scale: 1600 / p.getViewport({ scale: 1 }).width }), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; c.className = 'sheet'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', `Your CV, page ${n}`); await p.render({ canvasContext: c.getContext('2d'), viewport: v }).promise; box.append(c); } return;
  } catch (e) { console.warn('view', e?.message); box.replaceChildren(); }
  let L = null; try { L = await layout(d, d.blocks); } catch { /* shown without page breaks */ } drawPage(box, d, d.blocks.map(b => ({ ...b, changed: false })), L, true);
});
$('see-x').addEventListener('click', () => $('see').close()); $('see').addEventListener('click', e => { if (e.target === $('see')) $('see').close(); });
$('cv-file').addEventListener('change', e => { takeFile(e.target.files[0]); e.target.value = ''; });
for (const t of ['dragenter', 'dragover']) $('drop').addEventListener(t, e => { e.preventDefault(); $('drop').classList.add('over'); });
for (const t of ['dragleave', 'drop']) $('drop').addEventListener(t, e => { e.preventDefault(); $('drop').classList.remove('over'); });
$('drop').addEventListener('drop', e => takeFile(e.dataTransfer.files[0]));
$('profile').addEventListener('input', e => { const k = e.target.id.replace('p-', ''); if (P.includes(k)) store.profile[k] = e.target.value; else if (k === 'visa') store.profile.visa = e.target.checked; else if (e.target.id === 'cv-text') { store.profile.cv = e.target.value; store.profile.file = ''; store.cvs = {}; store.doc = null; store.cvAt = Date.now(); store.fileId = ''; } keep(); });
$('profile').addEventListener('change', () => { if (me().ready) { rescore(); render(); } });
$('profile').addEventListener('submit', e => { e.preventDefault(); rescore(); if (!me().ready) { say('Add your CV first: choose a file or paste the text.', 'bad'); return; } say(''); $('sort').value = 'match'; again(); $('match').open = false; $('roles').scrollIntoView(); if (waiting) { const j = waiting; waiting = null; openTailor(j); } });
$('forget').addEventListener('click', () => { store.profile = {}; store.mail = {}; store.mine = {}; store.doc = null; store.cvAt = Date.now(); store.fileId = ''; keepFile(null); gaps = []; store.cvs = {}; waiting = null; keep(); fillProfile(); rescore(); if ($('sort').value === 'match') $('sort').value = 'closing'; again(); say(`Your CV, grades and email details have been wiped${user() ? ' from this browser and your account' : ' from this browser'}.`, 'ok'); });

// ---------- CV tailoring ----------
let waiting = null, tJob = null, run = 0, texts = new Map(), firms = null;
const advertOf = async j => { if (!texts.has(j.id)) texts.set(j.id, await fetch(`data/d/${encodeURIComponent(j.id)}.json`).then(r => (r.ok ? r.json() : null)).then(d => d?.text || j.summary || '', () => j.summary || '')); return texts.get(j.id); };
const firmOf = async name => { firms ??= await fetch('data/firms.json').then(r => (r.ok ? r.json() : {}), () => ({})); return Object.hasOwn(firms, name) ? firms[name] : { contacts: [], values: '' }; };
const master = () => mend(store.doc) || (store.profile.cv ? fromText(store.profile.cv) : null);
function openTailor(j) {
  if (!me().ready) { waiting = j; openCv(); say(`Add your CV and we’ll tailor it for ${j.company}.`); return; }
  if (!store.doc && store.profile.file) { waiting = j; openCv(); say('Please choose your CV file once more. We can now keep its own design, so we need to read it again.'); return; }
  tJob = j; $('tailor-sub').textContent = `${j.title} at ${j.company}`; if (!$('tailor').open) $('tailor').showModal(); $('tailor').scrollTop = 0; const kept = store.cvs[j.id]; prop = null; $('confirm').hidden = true; if (kept?.v === 6) showTailored(kept); else makeTailored(j);
}
const myName = () => detailsFrom(store.profile.cv).name;
/** A second, smaller pass at the words the first one missed. The first answer stands if this fails. */
async function push(ans, j, doc, advert, firm) {
  const t = tailor(doc, j, advert, ans), left = termsFor(t.blocks, j, advert, true), again = new Set(t.refused.map(r => String(r.id))), some = again.size > 1; if (!some && (t.score > 89 || left.length < 3)) return ans;
  try { const more = await askWriter({ title: j.title, company: j.company, advert: roleText(advert).slice(0, 2500), values: firm.values.slice(0, 500), lines: linesFor({ blocks: t.blocks }, myName()).map(l => ({ ...l, edit: l.edit && (some ? again.has(String(l.id)) : !/skills/.test(t.blocks.find(b => b.id === l.id)?.kind)) })), terms: some ? termsFor(doc.blocks, j, advert) : left, again: true }); return { ...ans, lines: [...ans.lines, ...more.lines] }; } catch { return ans; }
}
const pause = ms => new Promise(r => setTimeout(r, ms));
/** The checklist beside the animation. Each stage is ticked when that piece of work has really finished. */
function stages(list) {
  const all = list.reduce((a, x) => a + x.size, 0), li = []; let now = -1, base = 0, goal = 0, shown = 0, since = 0, live = true;
  $('wait-l').innerHTML = list.map(x => `<li><i></i><span>${esc(x.name)}<small></small></span></li>`).join(''); li.push(...$('wait-l').children);
  const paint = t => {
    if (!live) return; const x = list[now]; if (x && li[now].className === 'on') goal = base + x.size / all * 100 * .94 * (1 - Math.exp(-(performance.now() - since) / (x.size * 260))); shown += (goal - shown) * .09; if (goal > 99.9 && shown > 99.4) shown = 100;
    $('wait-bar').firstElementChild.style.transform = `scaleX(${shown / 100})`; $('wait-p').textContent = `${Math.round(shown)}%`; $('wait-bar').setAttribute('aria-valuenow', Math.round(shown)); requestAnimationFrame(paint);
  }; requestAnimationFrame(paint);
  return {
    start(i) { now = i; since = performance.now(); li[i].className = 'on'; li[i].setAttribute('aria-current', 'step'); },
    async end(note = '', state = 'done', least = 700) { const left = least - (performance.now() - since); if (left > 0) await pause(left); base += list[now].size / all * 100; goal = base; li[now].className = state; li[now].removeAttribute('aria-current'); if (note) li[now].querySelector('small').textContent = note; },
    stop() { live = false; },
  };
}
async function makeTailored(j) {
  const mine = ++run, doc = master(), c = j.company, own = `${c}${/s$/i.test(c) ? '’' : '’s'}`, ai = hasWriter(), pages = doc.pages || 1, gone = () => mine !== run || !$('tailor').open; prop = null; $('confirm').hidden = true; $('tailor-done').hidden = true; $('tailor-wait').hidden = false; $('wait-s').textContent = ai ? 'This usually takes under a minute.' : 'This only takes a few seconds.';
  const S = stages([{ name: `Reading ${own} job description`, size: 6 }, { name: `Checking what ${c} values`, size: 6 }, { name: 'Matching your experience to what they want', size: 8 }, ...(ai ? [{ name: 'Rewriting your points in their words', size: 46 }, { name: 'Working in the keywords they screen for', size: 18 }] : [{ name: 'Putting your most relevant points first', size: 10 }]), { name: 'Checking every line is still true', size: 8 }, { name: `Keeping it to ${pages} ${pages === 1 ? 'page' : 'pages'} in your design`, size: 8 }]);
  let ans = null, why = ai ? '' : 'off', n = 0; const step = async (work, note) => { S.start(n++); const r = await work(); await S.end(...[].concat(note?.(r) ?? '')); return r; };
  const advert = await step(() => advertOf(j)); if (gone()) return S.stop(); const firm = await step(() => firmOf(c), f => (f.values ? '' : 'Using what the advert says, as their values aren’t on file')); if (gone()) return S.stop();
  const before = await step(async () => ({ r: review(doc.blocks, j, advert), terms: termsFor(doc.blocks, j, advert) }), x => `${x.r.gaps.length} thing${x.r.gaps.length === 1 ? '' : 's'} to work on`); if (gone()) return S.stop();
  if (ai) {
    ans = await step(async () => { try { return await askWriter({ title: j.title, company: c, advert, values: firm.values, lines: linesFor(doc, myName()), terms: before.terms }); } catch (e) { why = e.message === 'busy' || e.code === 'rate_limited' ? 'busy' : 'error'; return null; } }, a => (a ? '' : ['Our AI writer didn’t answer, so your wording stays the same', 'skip'])); if (gone()) return S.stop();
    ans = await step(async () => (ans ? push(ans, j, doc, advert, firm) : null), a => (a ? '' : ['Skipped', 'skip'])); if (gone()) return S.stop();
  } else await step(async () => {});
  let t = await step(async () => tailor(doc, j, advert, ans)); if (gone()) return S.stop();
  t = await step(async () => { try { const f = await fit(doc, t.blocks); return { ...t, blocks: f.blocks }; } catch (e) { console.warn('layout', e?.message); return t; } }); Object.assign(t, { why, on: today(), v: 6, score: review(t.blocks, j, advert, t.values).score, was: review(doc.blocks, j, advert, t.values).score }); await pause(650); S.stop(); if (gone()) return;
  store.cvs[j.id] = t; const old = Object.entries(store.cvs).sort((a, b) => String(b[1].on).localeCompare(String(a[1].on))); for (const [k] of old.slice(8)) if (k !== j.id) delete store.cvs[k]; keep(); showTailored(t);
}
function showTailored(t) {
  const c = tJob.company, doc = master(); $('tailor-wait').hidden = true; $('tailor-done').hidden = false; drawScore(t); drawFixes(t);
  $('opt-h').textContent = t.ai ? `Built to get noticed by ${c}` : `Lined up for ${c}`;
  $('opt-p').textContent = t.ai ? `We’ve optimised your CV so it lines up with exactly what ${c} and the hiring manager are looking for, using their job description, what they value and their own words.` : `We’ve put the experience and skills ${c} asks for first, using the job description.`;
  $('opt-l').innerHTML = (t.notes.length ? t.notes : ['Your CV already leads with what this role asks for, so we kept the order']).map(x => `<li>${esc(x)}</li>`).join('');
  const shown = seenIn(t.values, t.blocks); $('opt-v').innerHTML = shown.length ? `<h4>What they value, now on your CV</h4><div class="chips">${shown.map(x => `<span>${esc(x)}</span>`).join('')}</div>` : '';
  $('opt-w').hidden = t.ai; $('opt-w').textContent = t.why === 'busy' ? 'Our AI writer has used up today’s free allowance, so your wording hasn’t changed. Try again tomorrow for the full rewrite.' : t.why === 'error' ? 'Our AI writer didn’t answer, so your wording hasn’t changed. Press “Tailor it again” to retry.' : 'Your wording hasn’t changed in this version.';
  $('opt-n').textContent = `${doc.kind === 'docx' ? 'Word keeps your exact file and design. The PDF is a close match.' : doc.kind === 'pdf' ? `Both files are rebuilt to match your PDF’s design.${doc.columns ? ' Your side column now follows the main one, because CV software misreads columns.' : ''}` : 'You pasted text, so we’ve used a clean standard design. Upload a file to keep your own.'} The score is our estimate, not the company’s.`;
  paper(t.blocks);
}
function drawScore(t) { const d = $('ats'); d.style.setProperty('--p', t.score / 10); d.style.setProperty('--c', colour(t.score / 10)); d.innerHTML = `${t.score}<small>of 100</small>`; $('ats-s').textContent = t.score > t.was ? `Up from ${t.was} before tailoring` : t.ai ? 'This role asks for things your CV doesn’t show yet' : 'Matched against this advert'; }
/** Draws the CV on its real pages and says how many there are. */
let drawn = 0;
async function paper(blocks, locked = false) {
  const me3 = ++drawn, doc = master(); let L = null; try { L = await layout(doc, blocks); } catch (e) { console.warn('layout', e?.message); } if (me3 !== drawn) return L; drawPage($('page'), doc, blocks, L, locked); pageNote(L); return L;
}
function pageNote(L) { const up = master().pages, n = L?.goal; $('page-n').hidden = !L; if (!L) return; $('page-n').className = `small${L.over ? ' hot' : ''}`; $('page-n').textContent = master().old ? 'Upload your CV once more to get your exact spacing and layout back. We’ve got better at reading them.' : L.over ? `This now runs past ${n} ${n === 1 ? 'page' : 'pages'}. Shorten or delete a line and it’ll fit again.` : `${n} ${n === 1 ? 'page' : 'pages'}${up ? `, the same as the CV you uploaded` : ''}.`; }

// ---------- why the score is not 100, and a button to fix each reason ----------
const maskName = s => (myName() ? s.replaceAll(myName(), 'I') : s);
/** Turns whatever the visitor typed, however long or messy, into one CV point. A long answer is never pasted in as it is. */
async function writeUp(said, base, blocks, theirs, say = '') {
  const own = tidyNote(said); if (!hasWriter()) return own ? { text: own } : { why: 'That’s too long for one CV point. Cut it to a sentence or two: what you did and what came of it.' };
  const spots = new Set(places(blocks).map(p => p.id)), here = linesFor({ blocks }, myName(), true).filter(l => spots.has(l.id)).slice(0, 14), any = linesFor({ blocks }, myName(), true).find(l => l.edit), notes = noteLines(said.replaceAll(myName() || '\u0000', 'I')); let busy = false;
  for (const again of [false, true]) { try { const a = await askWriter({ ...base, lines: [...here, ...(any ? [any] : []), ...notes], fact: noteAsk(base.company, say, again, said.split(/\s+/).length) }), n = a.lines.find(l => l.id === 'NEW'), r = sumUp(n?.text, said, plain(blocks), theirs); if (r.text) return { text: r.text, under: n.under }; console.info('write-up', r.why); } catch (e) { busy = e.message === 'busy' || e.code === 'rate_limited'; break; } }
  return own ? { text: own } : { why: busy ? 'Our writer is busy right now. Your answer is still here, so try again in a few minutes.' : 'We couldn’t sum that up accurately. Add a line on what you did and what came of it, then try again.' };
}
let fixing = 0, prop = null; const typed = new Map(), noteKey = i => `${tJob?.id}|${i}`; const short = s => (s.length > 90 ? `${s.slice(0, 88).replace(/\s\S*$/, '')}…` : s);
async function drawFixes(t) {
  const j = tJob, me2 = ++fixing, advert = await advertOf(j); if (me2 !== fixing || j !== tJob || prop) return; const { gaps } = review(t.blocks, j, advert, t.values), q = x => `“${esc(x)}”`, c = esc(j.company), go = (k, w = 'Write it for me', list = false) => `<button class="btn sun" type="button" data-fix="${k}">${w}</button>${list ? `<button class="btn plain" type="button" data-fix="${k}" data-list="1">Just list it in my skills</button>` : ''}`, look = hasWriter(), ask = (what, eg, k = '') => `<label>${what}<small>Write as much as you like. We’ll pick out what ${c} looks for and turn it into one strong CV point.</small><textarea rows="4" maxlength="6000" data-say="${esc(k)}"${eg ? ` placeholder="${eg}"` : ''}>${esc(typed.get(noteKey(k)) || '')}</textarea></label>`;
  const line = id => textOf(t.blocks.find(b => b.id === id));
  const show = (g, i) => { let h, b; const did = t.tried?.[g.kind + (g.skill || '')];
    if (g.kind === 'skill' && !g.soft) { h = `${esc(g.say)} isn’t on your CV`; b = `<p>${g.theirs && g.theirs.toLowerCase() !== g.say.toLowerCase() ? `${c} asks for ${q(g.theirs)}.` : `${c} asks for this.`} If you’ve used it, add it. If not, leave it, because they may ask about it at interview.</p>${ask('Tell us about a time you used it (optional, but stronger)', 'e.g. tested survey results for my dissertation', `skill${g.skill}`)}${go(i, 'Write it for me', true)}`; }
    else if (g.kind === 'skill') { h = `Nothing shows ${g.say.toLowerCase()}`; b = `<p>${c} asks for this. ${did ? 'We couldn’t find it in your existing points, so tell us one time you did it.' : look ? 'Tell us one time you did it, or leave this empty and we’ll look for it in your existing points.' : 'Tell us one time you did it and we’ll add the point.'}</p>${ask('Tell us about a time you did this', 'e.g. presented our findings to a panel of four', `skill${g.skill}`)}${go(i, 'Write it for me', true)}`; }
    else if (g.kind === 'words') { h = `Use more of ${c}’s own words`; b = `<p>${did ? 'We’ve used every one that honestly fits your CV as it is. If you’ve done something that matches these, tell us and we’ll place it.' : 'Their advert repeats these and your CV doesn’t say them yet:'}</p><div class="chips">${g.words.slice(0, 10).map(w => `<span>${esc(w)}</span>`).join('')}</div>${!did && look ? go(i, 'Work them in for me') : `${ask('Tell us about something you’ve done that fits', 'e.g. tested pricing ideas for a student start-up', 'words')}${go(i)}`}`; }
    else if (g.kind === 'values') { h = `Show more of what ${c} values`; b = `<p>They care about ${(g.missing || g.values).map(q).join(', ')}. </p>${ask('Tell us about a time you showed this', '', 'values')}${go(i)}`; }
    else if (g.kind === 'numbers') { h = `Add numbers to ${g.ids.length === 1 ? 'a point' : `${g.ids.length} points`}`; b = `<p>Recruiters trust results they can measure. How many, how much or how often?</p>${g.ids.map(id => `<label>${esc(short(line(id)))}<input data-num="${esc(id)}" placeholder="e.g. for 40 clients"></label>`).join('')}${go(i, 'Add them for me')}`; }
    else if (g.kind === 'stock') { h = `Replace ${q(g.word)}`; b = '<p>It reads like AI wrote it. Click the line on your CV and use a plainer word.</p>'; } else { h = esc(g.title); b = `<p>${esc(g.tip)}</p>`; }
    return `<details class="fix" name="fix"><summary><span>${h}</span><i>+${Math.max(1, Math.round(g.pts))}</i></summary><div>${b}</div></details>`; };
  $('fixes').innerHTML = gaps.length ? `<h3>Why it isn’t 100 yet</h3><p>Open one and we’ll suggest the change. Nothing is added until you say yes.</p>${gaps.slice(0, 5).map(show).join('')}${gaps.length > 5 ? `<details class="fix-more"><summary>Show ${gaps.length - 5} smaller ${gaps.length === 6 ? 'one' : 'ones'}</summary>${gaps.slice(5).map((g, i) => show(g, i + 5)).join('')}</details>` : ''}` : '<h3>Nothing left to fix</h3><p>This CV covers everything our score checks for this role.</p>';
  $('fixes').insertAdjacentHTML('beforeend', `<details class="fix any" name="fix"><summary><span>Ask for any other change</span></summary><div><label>Tell us what you want, in your own words<small>For example: “add Python to my skills”, “make the Deloitte dashboard point shorter” or “I also ran a charity event for 60 people”.</small><textarea rows="3" maxlength="6000" data-say="any">${esc(typed.get(noteKey('any')) || '')}</textarea></label><button class="btn sun" type="button" data-fix="${gaps.length}">Do it for me</button></div></details>`);
  $('fixes').gaps = [...gaps, { kind: 'any' }];
}
/** Applies suggested changes to a set of lines. `own` is the visitor's master CV, which only takes new facts, never one role's wording. */
function apply(blocks, items, own = false) {
  for (const x of items) if (x.on) {
    if (x.kind === 'skill') blocks = addSkill(blocks, x.name); else if (x.kind === 'new') blocks = addPoint(blocks, x.spots[x.at].id, x.text, '', x.id); else if (own) { if (x.fact) blocks = addFact(blocks, x.id, x.fact); } else blocks = setLine(blocks, x.id, x.text);
  } return blocks;
}
/** The new version with each suggested line marked, so it can be shown on the page before anybody agrees to it. */
function proposed() { const t = store.cvs[tJob.id], next = apply(t.blocks, prop.items), was = new Map(t.blocks.map(b => [String(b.id), textOf(b)])); return next.map(b => (!was.has(String(b.id)) ? { ...b, prop: 'new' } : was.get(String(b.id)) !== textOf(b) ? { ...b, prop: 'edit' } : b)); }
const entryOf = (blocks, id) => { let name = ''; for (const b of blocks) { if (b.head) name = textOf(b); else if (!b.bullet && b.kind !== 'skills') name = places(blocks).find(p => p.id === b.id)?.name || name; if (String(b.id) === String(id)) return b.kind === 'skills' ? 'your skills' : name; } return 'your CV'; };
/** Marks the words that are new. */
function fresher(old, next) { const have = new Map(); for (const w of old.toLowerCase().match(/[\p{L}\d£%'’+-]+/gu) || []) have.set(w, (have.get(w) || 0) + 1); return esc(next).replace(/&#?\w+;|[\p{L}\d£%'’+-]+/gu, w => { if (w[0] === '&') return w; const k = w.toLowerCase(), n = have.get(k) || 0; if (n) { have.set(k, n - 1); return w; } return `<ins>${w}</ins>`; }).replace(/<\/ins>( ?)<ins>/g, '$1'); }
async function showProposal(jump = true) {
  const j = tJob, t = store.cvs[j.id], advert = await advertOf(j); if (!prop || j !== tJob) return; const next = proposed(), on = prop.items.filter(x => x.on), score = review(next, j, advert, t.values).score, L = await paper(next, true); if (!prop) return;
  $('fixes').innerHTML = `<h3>Here’s what we’d change</h3><p>${on.length ? 'It’s highlighted on your CV. Keep only what’s true.' : 'Tick at least one to keep it.'}</p>${prop.items.map((x, i) => {
    const b = next.find(b => String(b.id) === String(x.id)), text = x.kind === 'skill' ? x.name : b ? textOf(b) : x.text, where = x.kind === 'new' ? x.spots[x.at].name : x.kind === 'skill' ? 'your skills' : entryOf(t.blocks, x.id);
    return `<div class="chg${x.on ? '' : ' off'}"><label><input type="checkbox" data-keep="${i}"${x.on ? ' checked' : ''}><b>${x.kind === 'new' ? 'New point under' : x.kind === 'skill' ? 'Added to' : 'Reworded in'} ${esc(where)}</b></label><p>${x.kind === 'edit' ? fresher(x.old, x.text) : `<ins>${esc(text)}</ins>`}</p><span>${x.on ? `<button type="button" data-show="${esc(x.kind === 'skill' ? next.find(b => b.prop && b.kind === 'skills' && !b.head)?.id ?? '' : x.id)}">Show me</button>` : ''}${x.kind === 'new' && x.on && x.spots.length > 1 ? `<button type="button" data-spot="${i}">Not there? Try another place</button>` : ''}</span></div>`; }).join('')}`;
  $('confirm').hidden = false; $('confirm-yes').disabled = !on.length || !!L?.over; $('confirm-t').textContent = L?.over ? 'There’s no room for this' : on.length === 1 ? 'Happy with this change?' : `Happy with these ${on.length} changes?`; $('confirm-yes').textContent = on.length === 1 ? 'Yes, keep it' : 'Yes, keep them';
  $('confirm-s').textContent = L?.over ? `Your CV is full at ${L.goal} ${L.goal === 1 ? 'page' : 'pages'}. Undo, delete a weaker line, then try again.` : `${score > t.score ? `Score goes from ${t.score} to ${score}` : `Score stays at ${score}`}. ${L ? `Still ${L.goal} ${L.goal === 1 ? 'page' : 'pages'}.` : ''}`;
  if (jump) spotlight(on.find(x => x.kind !== 'skill')?.id ?? next.find(b => b.prop)?.id);
}
const spotlight = id => { const el = [...$('page').querySelectorAll('.ln')].find(x => x.dataset.line === String(id)); if (!el) return; el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); el.classList.remove('look'); void el.offsetWidth; el.classList.add('look'); };
function dropProposal() { prop = null; $('confirm').hidden = true; const t = store.cvs[tJob?.id]; if (t) { drawFixes(t); paper(t.blocks); } }
$('confirm-no').addEventListener('click', dropProposal);
$('confirm-yes').addEventListener('click', async () => {
  const j = tJob, t = store.cvs[j.id], was = t.score, items = prop.items, next = proposed(), ids = next.filter(b => b.prop).map(b => b.id), m = master(); m.blocks = apply(m.blocks, items, true); store.doc = m; store.profile.cv = plain(m.blocks); t.blocks = apply(t.blocks, items); typed.delete(prop.key); prop = null; $('confirm').hidden = true;
  t.score = review(t.blocks, j, await advertOf(j), t.values).score; keep(); rescore(); drawScore(t); drawFixes(t); await paper(t.blocks); for (const id of ids) [...$('page').querySelectorAll('.ln')].find(x => x.dataset.line === String(id))?.classList.add('look'); toast(t.score > was ? `Added. Your score went from ${was} to ${t.score}` : 'Added to your CV');
});
$('fixes').addEventListener('input', e => { if (e.target.dataset.say !== undefined) typed.set(noteKey(e.target.dataset.say), e.target.value); });
$('fixes').addEventListener('change', e => { const i = e.target.dataset.keep; if (i === undefined || !prop) return; prop.items[i].on = e.target.checked; showProposal(false); });
$('fixes').addEventListener('click', async e => {
  const see = e.target.closest('[data-show]'), move = e.target.closest('[data-spot]'); if (see) return spotlight(see.dataset.show); if (move && prop) { const x = prop.items[move.dataset.spot]; x.at = (x.at + 1) % x.spots.length; await showProposal(false); return spotlight(x.id); }
  const btn = e.target.closest('[data-fix]'); if (!btn || prop) return; const j = tJob, t = store.cvs[j.id], g = $('fixes').gaps[btn.dataset.fix], box = btn.closest('.fix'), advert = await advertOf(j), tag = g.kind + (g.skill || ''), base = { title: j.title, company: j.company, advert: roleText(advert).slice(0, 2500), values: '' }, items = [], hard = g.kind === 'skill' && !g.soft;
  let said = box.querySelector('[data-say]')?.value.trim() || ''; if (btn.dataset.list) said = `add ${g.say} to my skills`; const nums = [...box.querySelectorAll('[data-num]')].filter(x => x.value.trim()), needs = m => { toast(m); (box.querySelector('textarea,input') || btn).focus(); }, look = hasWriter() && !t.tried?.[tag];
  if (g.kind === 'numbers' && !nums.length) return needs('Type a number for at least one point'); if (box.querySelector('[data-say]') && !said && !hard && !(g.kind === 'skill' && look)) return needs('Tell us what you did first');
  const label = btn.textContent, stop = m => { if (j !== tJob) return; btn.disabled = false; btn.textContent = label; toast(m); }; btn.disabled = true; btn.textContent = 'Working on it…'; const ask = x => (hasWriter() ? askWriter({ ...base, ...x }).catch(() => null) : Promise.resolve(null)), theirs = theirsOnly(plain(t.blocks), j, advert), lines = (b, labels) => linesFor({ blocks: b }, myName(), labels), terms = termsFor(t.blocks, j, advert, true), edits = r => { const old = new Map(t.blocks.map(b => [String(b.id), textOf(b)])); for (const b of r) if (old.get(String(b.id)) !== textOf(b)) items.push({ id: b.id, kind: 'edit', old: old.get(String(b.id)), text: textOf(b), on: true }); };
  if (g.kind === 'numbers') { let b = t.blocks; for (const x of nums) b = addFact(b, x.dataset.num, x.value.trim()); const ids = nums.map(x => x.dataset.num), a = await ask({ lines: lines(b).filter(l => ids.includes(String(l.id))), terms: [] }); edits(reword(b, a?.lines, '', theirs).blocks); for (const x of items) x.fact = nums.find(n => n.dataset.num === String(x.id))?.value.trim(); }
  else {
    // First work out what they are asking for. "Add it to my skills" is an instruction, not something to write on the CV.
    const gapName = g.kind === 'skill' ? g.say : ''; let want = said ? intentOf(said, gapName) : { do: '' }, point = null;
    if (want.do === 'edit') {
      const b = targetOf(t.blocks, said), old = b && textOf(b), shorter = /\b(?:short|trim|cut|concise|brief)/i.test(said); if (!b) return stop('Which line do you mean? Name the job, or use a few words from the line.'); if (!hasWriter()) return stop('Click that line on your CV to change it yourself.');
      let text = '', busy = false; for (let i = 0; i < 2 && !text; i++) try { const a = await askWriter({ ...base, terms: [], lines: [{ id: b.id, text: maskName(old), edit: true }, ...noteLines(maskName(said))], fact: editAsk(b.id, shorter) }), n = a.lines.find(l => l.id === 'NEW') || a.lines.find(l => String(l.id) === String(b.id)), r = sumUp(String(n?.text || '').replace(/^(?:EDIT\s+)?\w*\d+\s*:\s*/, ''), `${old}\n${said}`, '', theirs, { keep: shorter ? ' ' : old }); if (r.text && (!shorter || r.text.length < old.length * .95)) text = r.text; else console.info('edit', r.why || 'not shorter'); } catch (e) { busy = e.message === 'busy'; break; }
      const lab = old.match(/^[^:.]{3,60}:\s+/)?.[0] || ''; if (text && lab && !text.startsWith(lab.trim())) text = lab + text.replace(/^[A-Z][^:.]{2,60}:\s+/, ''); if (/\.$/.test(old) && text && !/[.!?]$/.test(text)) text += '.'; if (!text || text === old) return stop(busy ? 'Our writer is busy right now. Your request is still here, so try again in a few minutes.' : 'We couldn’t make that change safely. Click the line on your CV to change it yourself.'); items.push({ id: b.id, kind: 'edit', old, text, on: true, asked: true });
    }
    if (want.do === 'remove') { const d = dropItem(t.blocks, want.what); if (!d) return stop('Click that line on your CV and delete it. It saves as you go.'); items.push({ id: d.id, kind: 'edit', old: textOf(t.blocks.find(b => b.id === d.id)), text: d.text, on: true, asked: true }); }
    if (want.do === 'ask') {
      let r = ''; if (hasWriter()) try { const a = await askWriter({ ...base, terms: [], lines: [...lines(t.blocks, true).filter(l => l.place || l.edit).slice(0, 40), ...noteLines(maskName(said))], fact: orderAsk(gapName) }); r = String(a.lines.find(l => l.id === 'NEW')?.text || ''); point = { raw: r.replace(/^POINT:\s*/i, ''), under: a.lines.find(l => l.id === 'NEW')?.under }; } catch { /* treat it as something they did */ }
      const s = r.match(/^SKILL:\s*(.{2,50})$/i)?.[1]?.replace(/[."“”]/g, '').trim(); if (/^NONE\b/i.test(r)) want = { do: 'none' }; else if (s && (s.toLowerCase() === gapName.toLowerCase() || said.toLowerCase().includes(s.toLowerCase()))) want = { do: 'skill', names: [s[0].toUpperCase() + s.slice(1)] }; else want = { do: 'point' };
    }
    if (want.do === 'none') { typed.delete(noteKey(box.querySelector('[data-say]')?.dataset.say)); toast('No problem, we’ve left it as it is.'); return drawFixes(t); }
    if (want.do === 'skill') { const on = plain(t.blocks.filter(b => b.kind === 'skills' && !b.head)).toLowerCase(), add = want.names.filter(n => !on.includes(n.toLowerCase())); if (!add.length) return stop(`${want.names.join(' and ')} is already in your skills.`); add.forEach((name, i) => items.push({ id: `skill${i}`, kind: 'skill', name, on: true })); }
    if (!said || want.do === 'point') {
    if (hard) { const brief = said && said.split(/\s+/).length < 9 && (said.split(/\s+/).length < 5 || /^(?:my|in|at|during|on|for|the|a|an)\b/i.test(said)); items.push({ id: 'skill', kind: 'skill', name: brief ? `${g.say} (${said.replace(/^(?:in |at |during |on |for )?(?:my |the |an? )?/i, '').replace(/[.,;]+/g, '')})` : g.say, on: true }); if (brief) said = ''; }
    if (said) {
      btn.textContent = 'Writing it up…'; const wide = g.kind === 'words' || g.kind === 'values', more = wide && hasWriter() ? ask({ lines: lines(t.blocks), terms, again: true }) : null, done = point && sumUp(point.raw, said, '', theirs), got = done?.text ? { text: done.text, under: point.under } : await writeUp(said, { ...base, terms }, t.blocks, theirs, gapName);
      if (!got.text) return stop(got.why);
      const shows = g.kind !== 'skill' || hard || findSkills(got.text).includes(g.skill), text = shows ? got.text : `${g.say}: ${got.text.replace(/^[A-Z][^:.]{2,38}:\s+/, '')}`, spots = bestPlaces(t.blocks, said, got.under); if (spots.length) items.push({ id: `N${Date.now().toString(36).slice(-6)}`, kind: 'new', text, spots, at: 0, on: true }); const b = await more; if (b) edits(reword(t.blocks, b.lines, '', theirs).blocks);
    } else if (!hard) { const a = await ask({ lines: lines(t.blocks), terms: g.kind === 'skill' ? [(g.theirs || g.say).toLowerCase(), ...terms.slice(0, 8)] : terms, again: true }), r = reword(t.blocks, a?.lines, '', theirs).blocks; if (g.kind !== 'skill' || findSkills(plain(r)).includes(g.skill)) edits(r); (t.tried ??= {})[tag] = 1; keep(); }
    }
  }
  if (j !== tJob || !$('tailor').open || prop) return; if (!items.length) { toast(g.kind === 'skill' ? 'We couldn’t find that in your points. Tell us one time you did it.' : 'Nothing else on your CV honestly fits. Tell us something you’ve done.'); return drawFixes(t); }
  const own = box.querySelector('[data-say]'); prop = { items, key: own && noteKey(own.dataset.say) }; try { const lim = Math.max(6, (await layout(master(), t.blocks)).step); while (items.some(x => x.kind === 'edit' && x.on && !x.asked) && (await layout(master(), proposed())).step > lim) { const x = items.filter(x => x.kind === 'edit' && !x.asked).sort((a, b) => (b.text.length - b.old.length) - (a.text.length - a.old.length))[0]; items.splice(items.indexOf(x), 1); } } catch { /* the page note says if it is too long */ }
  btn.textContent = label; showProposal();
});
let rescoring; $('page').addEventListener('input', e => {
  const el = e.target.closest('.tx'), t = store.cvs[tJob.id], b = t?.blocks.find(x => String(x.id) === el?.dataset.id); if (!b) return; const spans = [...el.querySelectorAll(':scope > span')], text = el.textContent.replace(/\s*\n\s*/g, ' ');
  b.runs = spans.length === b.runs.length && spans.map(x => x.textContent).join('') === el.textContent ? b.runs.map((x, i) => ({ ...x, t: spans[i].textContent })).filter(x => x.t) : [{ ...(b.runs.at(-1) || { b: false, i: false, c: '#111111', s: b.size }), t: text }]; if (!b.runs.length) b.runs = [{ b: false, i: false, c: '#111111', s: b.size, t: '' }]; b.changed = true; keep();
  clearTimeout(rescoring); rescoring = setTimeout(async () => { t.score = review(t.blocks, tJob, await advertOf(tJob), t.values).score; drawScore(t); if (!$('fixes').contains(document.activeElement)) drawFixes(t); keep(); layout(master(), t.blocks).then(pageNote, () => {}); }, 700);
});
$('page').addEventListener('focusout', () => setTimeout(() => { const t = store.cvs[tJob?.id]; if (t && !prop && !$('page').contains(document.activeElement) && $('tailor').open) paper(t.blocks); }, 60));
$('page').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } }); $('page').addEventListener('paste', e => { e.preventDefault(); document.execCommand('insertText', false, (e.clipboardData.getData('text/plain') || '').replace(/\s*\n\s*/g, ' ')); });
$('tailor-reset').addEventListener('click', () => { delete store.cvs[tJob.id]; makeTailored(tJob); }); const shut = () => { run++; prop = null; $('tailor').close(); }; $('tailor-x').addEventListener('click', shut); $('tailor').addEventListener('cancel', () => { run++; }); $('tailor').addEventListener('click', e => { if (e.target === $('tailor')) shut(); });
const cvName = () => `${detailsFrom(store.profile.cv).name || 'My'} CV ${tJob.company}`.replace(/[^\p{L}\d ._-]/gu, '').replace(/\s+/g, ' ').trim(), ready = () => store.cvs[tJob.id].blocks.filter(b => textOf(b).trim());
async function download(btn, make, ext) { btn.disabled = true; try { await save(await make(), cvName(), ext); toast('Your CV is ready. Attach it to your application and email.'); } catch (e) { console.error(e?.message || e); if (e?.code !== 'declined' && e?.code !== 'cancelled') toast('That download didn’t work. Try the other format.'); } btn.disabled = false; }
$('tailor-pdf').addEventListener('click', e => download(e.currentTarget, async () => (await toPdf(master(), ready(), cvName())).blob, 'pdf'));
$('tailor-word').addEventListener('click', e => download(e.currentTarget, async () => toWord(master(), ready(), store.doc?.kind === 'docx' ? await keptFile() : null), 'docx'));
$('tailor-mail').addEventListener('click', () => { const j = tJob; shut(); openMail(j); });
document.querySelector('.lifter.go').innerHTML = document.querySelector('#nudge .lifter').innerHTML;

// ---------- email writer ----------
const M = ['company', 'contact', 'to', 'name', 'university', 'course', 'year', 'grade', 'available', 'phone', 'linkedin', 'hook', 'focus', 'experience'], ABOUT = ['name', 'university', 'course', 'year', 'grade', 'available', 'phone', 'linkedin', 'experience'];
let mailJob = null, draft = null;
const PEOPLE = c => [['Talent or recruitment', 'The team that reads applications', `${c} talent acquisition OR recruitment`], ['Founder or partner', 'At a small company, they often decide', `${c} founder OR partner OR director`], ['Your future team lead', 'The person you’d work for', `${c} head OR manager`]];
async function drawPeople() {
  const j = mailJob, box = $('m-people'), c = j?.company || $('m-company').value.trim(), firm = j ? await firmOf(j.company) : { contacts: [] }; if (j !== mailJob) return; const list = j?.noContact ? [] : [...firm.contacts]; if (j?.contact?.email && !j.noContact && !list.some(x => x.email === j.contact.email.toLowerCase())) list.unshift({ email: j.contact.email.toLowerCase(), name: j.contact.name, kind: 'advert', url: j.url });
  const c2 = esc(c), site = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return 'the advert'; } }, inbox = list.find(x => x.email && !x.name && x.kind !== 'office') || list.find(x => x.email && !x.name), rows = list.filter(x => x.name || x === inbox || (x.email && x.kind !== 'office'));
  const what = { advert: 'Named in this advert', hiring: 'Reads job applications', office: 'Main office inbox' }, li = x => x.linkedin || `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`${x.name} ${c}`)}`;
  const row = (x, i) => { const to = x.email || inbox?.email || ''; return `<div class="person"><label><input type="radio" name="to" value="${i}" data-email="${esc(to)}" data-name="${esc(x.name || '')}" data-via="${x.email || !to ? '' : 1}"${i ? '' : ' checked'}><span><b>${esc(x.name || `${c} ${x.kind === 'office' ? 'office' : 'hiring team'}`)}</b><small>${esc(x.name ? x.role || what[x.kind] : what[x.kind] || 'Hiring team')}</small>${x.why ? `<small class="because">${esc(x.why)}</small>` : ''}<em>${x.email ? esc(x.email) : to ? `${esc(to)}, marked for ${esc(x.name.split(' ')[0])}` : 'No published email. Message them on LinkedIn'}</em></span></label>${x.name ? `<a href="${link(li(x))}" target="_blank" rel="noopener" aria-label="${esc(x.name)} on LinkedIn">LinkedIn</a>` : ''}</div>`; };
  const src = [...new Map(rows.filter(x => x.url).map(x => [site(x.url), x.url]))], finders = `<div class="people">${PEOPLE(c).map(([t, d, q]) => `<a class="person" href="https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(q)}" target="_blank" rel="noopener"><span><b>${t}</b><small>${d}</small></span><i>Find on LinkedIn</i></a>`).join('')}</div>`;
  box.innerHTML = j?.noContact ? `<p class="why">${c2}’s advert asks for applications to go through <a href="${link(j.applyUrl || j.url)}" target="_blank" rel="noopener">its own page</a>, so we haven’t listed anyone here.</p>` : rows.length ? `<div class="people">${rows.map(row).join('')}<div class="person other"><label><input type="radio" name="to" value="own"><span><b>Someone else</b><small>Add a name and email yourself</small></span></label></div></div><p class="why">${src.length ? 'Published on ' : ''}${src.slice(0, 2).map(([n, u]) => `<a href="${link(u)}" target="_blank" rel="noopener">${esc(n)}</a>`).join(' and ')}${src.length ? '. ' : ''}We never guess an address.</p>${rows.some(x => x.name) ? '' : `<details class="more-people"><summary>Find a named person</summary>${finders}</details>`}`
    : `<p class="why">${c ? firm.page ? `${c2} shows its email address on <a href="${link(firm.page)}" target="_blank" rel="noopener">this page</a>. Copy it into the box below.` : `${c2} doesn’t publish a hiring contact that we could find, and we never make one up. These open the right people on LinkedIn.` : 'Type the company name above.'}</p>${c ? finders : ''}`;
  if (c) box.insertAdjacentHTML('beforeend', `<a class="firm-in" href="${firm.linkedin ? link(firm.linkedin) : `https://www.linkedin.com/search/results/companies/?keywords=${encodeURIComponent(c)}`}" target="_blank" rel="noopener"><span aria-hidden="true">in</span><b>${firm.linkedin ? `${c2}’s LinkedIn page` : `Find ${c2} on LinkedIn`}</b><small>${firm.linkedin ? 'See who works there and follow them' : 'Opens a company search'}</small></a>`);
  $('m-own').hidden = !!rows.length; pickPerson();
}
function pickPerson() { const p = document.querySelector('[name=to]:checked'); if (p && p.value !== 'own') { $('m-to').value = p.dataset.email; $('m-contact').value = p.dataset.name; $('m-own').hidden = true; } else if (p) { $('m-to').value = ''; $('m-contact').value = ''; $('m-own').hidden = false; $('m-contact').focus(); } drawMail(); }
$('m-people').addEventListener('change', e => { e.stopPropagation(); pickPerson(); });
// A long answer is cut down to a line for the email. Their own words can always be put back.
let whole = '', cutting = 0; const setProof = v => { $('m-experience').value = v; $('m-experience').dispatchEvent(new Event('input', { bubbles: true })); }, wordy = v => v.trim().split(/\s+/).length > 34;
function tidyBtn() { const v = $('m-experience').value; if (!cutting) { $('m-tidy').disabled = false; $('m-tidy').hidden = !whole && !wordy(v); $('m-tidy').textContent = whole ? 'Put my own words back' : 'Sum it up for me'; } }
async function cutProof() {
  const v = $('m-experience').value.trim(), j = mailJob, co = j?.company || $('m-company').value.trim() || 'a graduate employer'; if (cutting || !wordy(v)) return; const id = ++cutting; $('m-tidy').hidden = false; $('m-tidy').disabled = true; $('m-tidy').textContent = 'Summing it up…'; const advert = j ? await advertOf(j) : '', doc = store.doc ? master() : { blocks: [] };
  const got = await writeUp(v, { title: j?.title || 'graduate role', company: co, advert: roleText(advert).slice(0, 2500), values: '', terms: [] }, doc.blocks, j ? theirsOnly(plain(doc.blocks), j, advert) : new Set()); cutting = 0;
  if (id && mailJob === j && $('mail').open && $('m-experience').value.trim() === v) { if (got.text) { const t = got.text.replace(/^[A-Z][^:.]{2,38}:\s+/, ''); whole = ''; setProof(`I ${t[0].toLowerCase()}${t.slice(1).replace(/\.?$/, '.')}`); whole = v; } else toast(got.why); } tidyBtn();
}
$('m-tidy').addEventListener('click', () => { if (whole) { const v = whole; whole = ''; setProof(v); tidyBtn(); } else cutProof(); }); $('m-experience').addEventListener('change', () => { if (!whole) cutProof(); }); $('m-experience').addEventListener('input', e => { if (e.isTrusted) whole = ''; tidyBtn(); });
$('m-idea').addEventListener('click', () => { $('m-experience').value = store.cvs[mailJob.id].proof; $('m-experience').dispatchEvent(new Event('input', { bubbles: true })); $('m-experience').focus(); });
function openMail(j, kind = 'first') {
  mailJob = j || null; const cv = detailsFrom(store.profile.cv), t = store.cvs[j?.id];
  for (const k of M) $(`m-${k}`).value = ABOUT.includes(k) ? store.mine[k] ?? (cv[k] || (k === 'course' ? store.profile.course : k === 'grade' && store.profile.degree !== '3rd' ? store.profile.degree : '') || store.mail[k] || '') : '';
  $('m-focus').value = t?.focus || ''; if (!store.mine.experience && (t?.proof || Object.values(store.cvs).some(x => x.proof === $('m-experience').value))) $('m-experience').value = t?.proof || ''; $('m-idea').hidden = !t?.proof || $('m-experience').value === t.proof; $('m-style-role').checked = true; $(`m-kind-${kind}`).checked = true; $('m-company-wrap').hidden = !!j; $('m-people').innerHTML = ''; $('m-own').hidden = true;
  $('mail-sub').textContent = j ? `${j.title} at ${j.company}` : 'Any company, whether or not they are advertising';
  const w = $('mail-warn'); w.hidden = !j?.noContact; w.textContent = j?.noContact ? `This advert asks applicants not to contact ${j.company} directly. Apply through the advert, and use an email only for roles they aren’t advertising.` : '';
  whole = ''; tidyBtn(); drawMail(); $('m-more').open = ['name', 'university', 'course', 'year'].some(k => !$(`m-${k}`).value); $('m-extra').open = false; if (!$('mail').open) $('mail').showModal(); $('mail').scrollTop = 0; drawPeople();
}
function drawMail() {
  const f = Object.fromEntries(M.map(k => [k, $(`m-${k}`).value])); f.style = document.querySelector('[name=style]:checked').value; const kind = document.querySelector('[name=kind]:checked').value, note = kind === 'note', t = store.track[mailJob?.id]; f.applied = !!t; f.wrote = !!store.emailed[mailJob?.id]; f.fao = !!document.querySelector('[name=to]:checked')?.dataset.via;
  for (const k of ABOUT) store.mail[k] = f[k]; keep(); $('m-more-s').textContent = ['name', 'university', 'course', 'year'].some(k => !f[k].trim()) ? 'We need one or two things' : 'Filled in from your CV';
  $('m-hook-wrap').hidden = kind !== 'first' || f.style === 'role'; $('m-extra').hidden = kind !== 'first'; $('m-specific').hidden = note; $('m-subj').hidden = note; for (const id of ['m-gmail', 'm-outlook', 'm-app']) $(id).hidden = note; $('m-copy').textContent = note ? 'Copy message' : 'Copy email'; $('m-hook-label').textContent = f.style === 'post' ? 'What was the post about?' : 'Which deal or project?'; $('m-hook').placeholder = f.style === 'post' ? 'e.g. summer internships in your London office' : 'e.g. the sale of Acme Foods to Bolt';
  draft = (note ? writeNote : kind === 'follow' ? writeFollowUp : writeEmail)(f, mailJob); const gaps = missing(f).filter(k => kind === 'first' || k === 'name' || (kind === 'follow' ? !draft.wrote && k === 'university' : k !== 'university')); if (!mailJob && !f.company.trim()) gaps.unshift('company'); if (kind === 'first' && f.style !== 'role' && !f.hook.trim()) gaps.push('hook');
  const mark = t => esc(t).replace(/\[[^\]]+\]/g, m => `<mark>${m}</mark>`); $('m-subject').innerHTML = mark(draft.subject); $('m-body').innerHTML = mark(draft.body);
  $('m-left').textContent = gaps.length ? `Still to add: ${gaps.map(k => ({ company: 'the firm', hook: f.style === 'post' ? 'what the post was about' : 'the deal or project' })[k] || NEEDED[k]).join(', ')}` : note ? `Ready to send, ${draft.body.length} characters` : f.experience.trim() ? 'Ready to send' : 'Nearly there: add the sentence that makes you different';
  $('m-tip').textContent = note ? (draft.body.length > 200 ? 'Free LinkedIn accounts can be limited to 200 characters in a connection note. Send this as a message instead, or trim it.' : 'Short enough for a connection note. Find the person, press Connect, then add a note.') : kind === 'follow' ? (draft.wrote ? 'Send this as a reply to your first email, so they can see it underneath. One follow-up is enough.' : 'Wait at least a week after applying. One follow-up is enough.') : 'Attach your tailored CV before you send, and read it through once.';
  const L = mailLinks(f.to.trim(), draft); $('m-gmail').href = L.gmail; $('m-outlook').href = L.outlook; $('m-app').href = L.app;
  for (const id of ['m-copy', 'm-gmail', 'm-outlook', 'm-app']) { $(id).setAttribute('aria-disabled', !!gaps.length); $(id).tabIndex = gaps.length ? -1 : 0; }
}
// Remember what was sent, so the follow-up wording is true and nobody gets chased twice.
function sent() { const id = mailJob?.id, k = document.querySelector('[name=kind]:checked').value; if (!id) return; if (k === 'first') store.emailed[id] ||= today(); if (k === 'follow' && store.track[id]) store.track[id].chased = today(); keep(); if (view === 'applied') drawUp(); }
for (const id of ['m-gmail', 'm-outlook', 'm-app']) $(id).addEventListener('click', sent);
$('mail-form').addEventListener('input', e => { const k = e.target.id?.replace('m-', ''); if (ABOUT.includes(k)) store.mine[k] = e.target.value; if (k === 'company') { clearTimeout(rescoring); rescoring = setTimeout(drawPeople, 500); } drawMail(); }); $('mail-form').addEventListener('submit', e => e.preventDefault()); $('mail-x').addEventListener('click', () => $('mail').close()); $('mail').addEventListener('click', e => { if (e.target === $('mail')) $('mail').close(); });
$('m-copy').addEventListener('click', async () => {
  if ($('m-copy').getAttribute('aria-disabled') === 'true') return; const t = draft.subject ? `Subject: ${draft.subject}\n\n${draft.body}` : draft.body; sent();
  try { await navigator.clipboard.writeText(t); toast(draft.subject ? 'Email copied' : 'Message copied'); } catch { const r = document.createRange(); r.selectNodeContents($('m-body')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); toast('Text selected. Press copy on your keyboard.'); }
});
$('email-any').addEventListener('click', () => openMail(null));
$('sample').innerHTML = esc(writeEmail({ style: 'deal', contact: 'XXX', hook: '[a recent deal or project]', focus: '[what they’re known for]', name: '[Your name]', university: '[your university]', course: '[your course]', year: '[your year]', grade: '[your grade]', available: '[your start date]', experience: '[One or two lines from your experience that fit the role]' }, { company: '[firm name]', title: '[role]', places: ['[city]'] }).body).replace(/\[[^\]]+\]|XXX/g, m => `<mark>${m.replace(/[[\]]/g, '')}</mark>`);

// ---------- controls ----------
const fresh = (set) => { F.forEach(k => { $(`f-${k}`).value = ''; }); T.forEach(k => { $(`f-${k}`).checked = false; }); $('q').value = ''; set(); setView('all'); again(); $('roles').scrollIntoView(); };
$('quick').addEventListener('click', e => { const v = e.target.closest('[data-quick]')?.dataset.quick; if (v) fresh(() => { $('f-prog').value = v; }); });
$('filters').addEventListener('change', e => { if (e.target.id !== 'q') again(); }); 
// The text box already filters as you type. Redrawing on blur would swallow the next click.
$('filters').addEventListener('submit', e => e.preventDefault()); $('q').addEventListener('input', () => { page = 1; render(); }); $('clear').addEventListener('click', clear);
$('sort').addEventListener('change', () => { if ($('sort').value === 'match' && !me().ready) { toast('Add your CV to sort by match'); $('sort').value = 'closing'; openCv(); } again(); });
$('pages').addEventListener('click', e => { const b = e.target.closest('[data-page]'); if (!b || b.disabled) return; page = +b.dataset.page; render(); $('list').focus({ preventScroll: true }); $('list').scrollIntoView({ block: 'start' }); });
narrow.addEventListener('change', () => { if (jobs.length && view !== 'applied') render(); });
$('progs').addEventListener('click', e => { const b = e.target.closest('[data-prog]'); if (b) { $('f-prog').value = b.dataset.prog; again(); } });
document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => setView(b.dataset.view)));
$('track-btn').addEventListener('click', () => { setView('applied'); $('roles').scrollIntoView(); });
$('saved-btn').addEventListener('click', () => { setView('saved'); $('roles').scrollIntoView(); });
$('filter-btn').addEventListener('click', () => $('filter-btn').setAttribute('aria-expanded', $('filters').classList.toggle('open')));
addEventListener('claude:export', e => e.detail.setRows('#list', jobs.map(j => ({ Role: j.title, Firm: j.company, Location: j.places.join(', '), Pay: j.salary ? payText(j.salary) : j.unpaid ? 'Unpaid' : j.competitive ? 'Competitive' : 'Not stated', Closes: closes(j).text, Industry: j.sector, Type: j.type, 'Who can apply': who(j), Score: scores.get(j.id)?.score ?? '', Saved: store.saved[j.id] ? 'Yes' : '', Applied: store.track[j.id]?.on || '', Stage: store.track[j.id] ? statusName(store.track[j.id]) : '', Coding: coding(j).text, Link: j.url }))));

const options = (id, any, vals) => { $(id).innerHTML = `<option value="">${any}</option>${vals.map(([v, n]) => `<option value="${esc(v)}">${esc(v)} (${n})</option>`).join('')}`; };
const tally = f => Object.entries(jobs.flatMap(f).reduce((a, k) => (k && (a[k] = (a[k] || 0) + 1), a), {}));
// White logos vanish on a white tile, so those tiles go dark.
document.addEventListener('load', e => {
  const i = e.target; if (i.tagName !== 'IMG' || !i.dataset.ini) return;
  try { const c = document.createElement('canvas'); c.width = c.height = 24; const x = c.getContext('2d'); x.drawImage(i, 0, 0, 24, 24); const p = x.getImageData(0, 0, 24, 24).data; let seen = 0, pale = 0; for (let k = 0; k < p.length; k += 4) if (p[k + 3] > 60) { seen++; if (Math.min(p[k], p[k + 1], p[k + 2]) > 225) pale++; } if (seen && pale / seen > .97) i.parentElement.classList.add('dark-tile'); } catch { /* leave the tile white */ }
}, true);
async function start() {
  niceSelects();
  fillProfile();
  try {
    const r = await fetch('data/jobs.json', { cache: 'no-cache' }); if (!r.ok) throw new Error(r.status); const d = await r.json(); meta = d;
    jobs = d.jobs.filter(j => !j.closing || j.closing >= today()); for (const j of jobs) { const m = j.title.match(/^(.{6,}?)\s*(?:[-–,|]\s*|\()([^-–,|()]+)\)?$/); if (m && j.places.some(p => p.toLowerCase() === m[2].trim().toLowerCase())) j.title = m[1].trim(); } // the city is shown underneath
    byId = new Map(jobs.map(j => [j.id, j]));
    // Applications logged before the tracker existed.
    for (const [id, on] of Object.entries(store.applied)) if (!store.track[id]) store.track[id] = { stage: 'applied', on, date: '', note: '', ...(byId.has(id) ? snap(byId.get(id)) : { title: 'The advert has come down', company: 'Earlier application', url: '' }) };
    Object.values(store.track).forEach(upgradeTrack);
    // What is new since last time. A reload within four hours counts as the same visit, so the labels stay put.
    const now = Date.now(), S = store.seen; store.seen = !S ? { base: [], baseAt: '', at: now, first: true } : now - S.at > 4 * 36e5 ? { base: S.ids, baseAt: new Date(S.last).toISOString(), at: now } : S; Object.assign(store.seen, { ids: jobs.map(j => j.id), last: now });
    if (!store.seen.first) { const old = new Set(store.seen.base); newIds = new Set(jobs.filter(j => !old.has(j.id)).map(j => j.id)); } jot();
  } catch { $('list').innerHTML = '<div class="empty"><strong>The roles did not load</strong><span>Check your connection and reload the page.</span></div>'; return; }
  options('f-place', 'Anywhere in the UK', tally(j => j.places).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))); options('f-sector', 'Every industry', tally(j => [j.sector]).sort((a, b) => a[0].localeCompare(b[0])));
  $('progs').innerHTML = [['', 'All roles', () => true], ...Object.entries(PROG).map(([k, [n, f]]) => [k, n, f])].map(([k, n, f]) => `<button type="button" data-prog="${k}">${n} <b>${jobs.filter(f).length}</b></button>`).join('');
  for (const k of F) if ([...$(`f-${k}`).options].some(o => o.value === store.view[k])) $(`f-${k}`).value = store.view[k]; for (const k of T) $(`f-${k}`).checked = !!store.view[k];
  rescore(); $('sort').value = store.view.sort && (store.view.sort !== 'match' || me().ready) ? store.view.sort : me().ready ? 'match' : 'closing';
  hero(); render(); const h = location.hash.match(/^#role-([a-f0-9]{12})$/); if (h) goTo(h[1]);
}

// ---------- accounts: optional, and only offered once Firebase has been set up ----------
let saveTimer, saving = null, lastSent = '', lastStatus = 'Everything is saved', want = false;
const goods = () => { const { view: a, seen: b, owner: c, ...rest } = store; return rest; }, mark = t => { lastStatus = t; $('acct-s').textContent = t; };
function saveSoon() { try { shelf().setItem(`${KEY}:late`, '1'); } catch { /* fine */ } clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 2500); }
/** Puts data from the account on the page. */
function adopt(next) { const v = store.view, S = [store.seen, next.seen].filter(Boolean).sort((a, b) => (b.last || 0) - (a.last || 0))[0]; for (const k of Object.keys(store)) delete store[k]; Object.assign(store, blank(), next, { view: v, seen: S || null, owner: user()?.uid || '' }); Object.values(store.track).forEach(upgradeTrack); jot(); fillProfile(); if (jobs.length) { rescore(); hero(); render(); } }
/** Fetches the account's copy when another device has changed it. */
async function fetchNow(mix) {
  const p = await pull({ since: !mix }); if (p?.same) return; if (!p) return; const { out, newer } = mix ? join(goods(), p.state) : { out: p.state, newer: false };
  if (!newer) await keepFile(p.file); adopt({ ...out, fileId: newer ? store.fileId : p.fileId });
}
async function saveNow() {
  clearTimeout(saveTimer); if (!user()) return true; if (saving) { await saving; return saveNow(); }
  const text = JSON.stringify(goods()); if (text === lastSent) { try { shelf().removeItem(`${KEY}:late`); } catch { /* fine */ } mark('Everything is saved'); return true; }
  mark('Saving…'); saving = (async () => {
    for (let i = 0; i < 4; i++) try { const body = goods(), now = JSON.stringify(body), file = store.fileId === storedFile() ? undefined : store.fileId ? await keptFile() : null; await sendCopy({ ...body, seen: store.seen }, file, store.fileId); lastSent = now; try { shelf().removeItem(`${KEY}:late`); } catch { /* fine */ } mark('Everything is saved'); return true; } catch (e) {
      if (e.code === 'moved') { await fetchNow(true).catch(() => {}); continue; } if (e.code === 'ended') { ended(); return false; } console.warn('account', e.code); mark(e.code === 'offline' ? 'Not saved yet. We’ll try again when you’re back online.' : explain(e)); return false;
    } mark('Not saved yet. We’ll try again soon.'); return false;
  })(); try { return await saving; } finally { saving = null; }
}
function ended() { forgetMe(); showUser(); toast('Please log in again to keep your account up to date.'); }
async function catchUp() { if (!user() || saving || document.querySelector('dialog[open]')) return; try { let late = ''; try { late = shelf().getItem(`${KEY}:late`); } catch { /* fine */ } if (late) { if (lastSent !== JSON.stringify(goods())) await saveNow(); } else { await fetchNow(false); lastSent = JSON.stringify(goods()); if (store.doc && !user().stays && !(await keptFile()) && store.fileId) { const p = await pull(); if (p?.file) await keepFile(p.file); } } mark(late ? lastStatus : 'Everything is saved'); } catch (e) { if (e.code === 'ended') ended(); } }
function showUser() {
  const u = user(); $('me-btn').hidden = !hasAccounts; $('me-t').textContent = u ? 'Account' : 'Log in'; $('me-btn').classList.toggle('in', !!u); $('acct-e').textContent = u?.email || ''; if (u) want = false;
  for (const e of document.querySelectorAll('.acc-only')) e.hidden = !hasAccounts; $('priv-c').textContent = contact ? ` Questions about your data? Email ${contact}.` : '';
}
let newHere = true;
function joinMode(isNew) { newHere = isNew; $('join-h').textContent = isNew ? 'Don’t lose the roles you’ve found' : 'Welcome back'; $('join-p').textContent = isNew ? 'Make a free account and pick up right where you left off.' : 'Log in and everything will be right where you left it.'; $('j-go').textContent = isNew ? 'Create my free account' : 'Log in'; $('j-sw').textContent = isNew ? 'Already have an account? Log in' : 'New here? Create a free account'; $('j-pass').autocomplete = isNew ? 'new-password' : 'current-password'; $('j-hint').hidden = !isNew; $('j-terms').hidden = !isNew; $('j-lost').hidden = isNew; joinSay(''); }
function joinSay(t, ok) { $('j-msg').textContent = t; $('j-msg').className = `msg ${ok ? 'ok' : t ? 'bad' : ''}`; }
function openJoin(isNew) { joinMode(isNew); $('j-pass').value = ''; $('j-pass').type = 'password'; $('j-see').textContent = 'Show'; $('join').showModal(); if (matchMedia('(min-width:700px)').matches) $('j-email').focus(); }
$('me-btn').addEventListener('click', () => { if (user()) { $('acct-m').textContent = ''; $('acct-del').hidden = true; $('acct').showModal(); } else openJoin(false); });
$('j-sw').addEventListener('click', () => joinMode(!newHere)); $('j-see').addEventListener('click', () => { const p = $('j-pass'), on = p.type === 'password'; p.type = on ? 'text' : 'password'; $('j-see').textContent = on ? 'Hide' : 'Show'; $('j-see').setAttribute('aria-label', on ? 'Hide password' : 'Show password'); });
$('j-lost').addEventListener('click', async () => { const m = $('j-email').value.trim(); if (!m) { joinSay('Type your email above first, then press this again.'); $('j-email').focus(); return; } try { await resetPassword(m); joinSay('If that email has an account, a reset link is on its way. Check your junk folder too.', true); } catch (e) { joinSay(explain(e)); } });
$('join-f').addEventListener('submit', async e => {
  e.preventDefault(); const b = $('j-go'), t = b.textContent, stays = $('j-stay').checked, isNew = newHere; if (b.disabled) return; joinSay(''); b.disabled = true; b.textContent = isNew ? 'Creating your account…' : 'Logging you in…';
  try {
    const file = await keptFile(), was = store.owner; await (isNew ? signUp : signIn)($('j-email').value, $('j-pass').value, stays); const mineHere = !was || was === user().uid; $('j-pass').value = '';
    // On a shared computer the visitor's things move out of permanent storage straight away.
    if (!stays) { try { localStorage.removeItem(KEY); localStorage.removeItem(`${KEY}:late`); } catch { /* fine */ } await keepFile(null); holdFile(true); if (file && mineHere) await keepFile(file); }
    try { if (!isNew) { const p = await pull(); if (p && mineHere) { const { out, newer } = join(goods(), p.state); if (!newer) await keepFile(p.file); adopt({ ...out, seen: p.state.seen, fileId: newer ? store.fileId : p.fileId }); } else if (p) { await keepFile(p.file); adopt({ ...p.state, fileId: p.fileId }); } else if (!mineHere) { await keepFile(null); adopt({}); } } else if (!mineHere) { await keepFile(null); adopt({}); } } catch (x) { forgetMe(); holdFile(false); throw x; }
    store.owner = user().uid; lastSent = ''; jot(); showUser(); $('join').close(); toast(isNew ? 'You’re in! Everything you save now stays with you.' : 'Welcome back!'); saveNow();
  } catch (x) { joinSay(explain(x)); if (x.code === 'EMAIL_EXISTS') { const m = $('j-msg').textContent; joinMode(false); joinSay(m); } } finally { b.disabled = false; if (b.textContent.endsWith('…')) b.textContent = newHere ? 'Create my free account' : 'Log in'; }
});
/** Leaves nothing of theirs in this browser, then reloads to a clean page. */
async function leave(note) { clearTimeout(saveTimer); await keepFile(null); holdFile(false); try { await keepFile(null); for (const x of [localStorage, sessionStorage]) { x.removeItem(KEY); x.removeItem(`${KEY}:late`); } } catch { /* fine */ } forgetMe(); try { sessionStorage.setItem(`${KEY}:note`, note); } catch { /* fine */ } location.hash = ''; location.reload(); }
let sureOut = false; $('acct-out').addEventListener('click', async () => { const b = $('acct-out'); b.disabled = true; const ok = await saveNow(); b.disabled = false; if (!ok && !sureOut && user()) { sureOut = true; $('acct-m').textContent = 'Your last changes haven’t been saved to your account yet. Press Log out again to lose them.'; return; } leave('You’re logged out'); });
$('acct-pw').addEventListener('click', async () => { try { await resetPassword(user().email); $('acct-m').textContent = 'We’ve emailed you a link to set a new password. Check your junk folder too.'; } catch (e) { $('acct-m').textContent = explain(e); } });
$('acct-rm').addEventListener('click', () => { $('acct-del').hidden = false; $('acct-p').value = ''; $('acct-p').focus(); });
$('acct-del').addEventListener('submit', async e => { e.preventDefault(); const b = $('acct-yes'); b.disabled = true; try { clearTimeout(saveTimer); if (saving) await saving; await removeAccount($('acct-p').value); await leave('Your account and everything in it has been deleted'); } catch (x) { $('acct-m').textContent = explain(x); b.disabled = false; } });
for (const [d, x] of [['join', 'join-x'], ['acct', 'acct-x']]) { $(x).addEventListener('click', () => $(d).close()); $(d).addEventListener('click', e => { if (e.target === $(d)) $(d).close(); }); } $('j-later').addEventListener('click', () => $('join').close());
// The invitation comes after five presses of the main buttons, never on top of something they are in the middle of.
const ASK = 'boutique-radar:ask', tally5 = () => { try { return JSON.parse(localStorage.getItem(ASK) || '{}'); } catch { return {}; } }, setTally = t => { try { localStorage.setItem(ASK, JSON.stringify(t)); } catch { /* fine */ } }; let waitFor = null, invited = false;
document.addEventListener('click', e => { if (!hasAccounts || user() || !e.target.closest('[data-act=tailor],[data-act=full],[data-act=apply],[data-act=save],[data-act=mail],[data-act=done]')) return; const t = tally5(); t.n = (t.n || 0) + 1; setTally(t); if (t.n >= (t.next || 5) && (t.times || 0) < 3) { want = true; waitFor ||= setInterval(invite, 700); } }, true);
function invite() { if (!want || user()) { clearInterval(waitFor); waitFor = null; return; } if (document.hidden || !document.hasFocus() || document.querySelector('dialog[open]') || $('nudge').classList.contains('on') || sentOff) return; clearInterval(waitFor); waitFor = null; want = false; invited = true; openJoin(true); }
$('join').addEventListener('close', () => { if (!invited || user()) return; invited = false; const t = tally5(); setTally({ n: t.n || 0, next: (t.n || 0) + 15, times: (t.times || 0) + 1 }); });
showUser(); joinMode(true); try { const n = sessionStorage.getItem(`${KEY}:note`); if (n) { sessionStorage.removeItem(`${KEY}:note`); setTimeout(() => toast(n), 400); } } catch { /* fine */ }
addEventListener('storage', e => { if (e.key === 'boutique-radar:me' && user()?.stays && !e.newValue) location.reload(); }); addEventListener('online', () => user() && saveNow());
document.addEventListener('visibilitychange', () => { if (!user()) return; if (document.hidden) saveNow(); else catchUp(); });
start().then(catchUp);
