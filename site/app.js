import { readProfile, scoreRole, detailsFrom } from './match.js';
import { writeEmail, missing, mailLinks, finders, NEEDED } from './email.js';
import { readCv } from './cv.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const link = u => (/^https?:\/\//i.test(u || '') ? esc(u) : '#');
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
const daysTo = d => Math.round((Date.parse(d) - Date.parse(today())) / 864e5);
const nice = (d, y = true) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', ...(y && { year: 'numeric' }), timeZone: 'UTC' }).format(new Date(`${d.slice(0, 10)}T00:00:00Z`));
const gbp = n => `£${Number(n).toLocaleString('en-GB', { maximumFractionDigits: 2 })}`;

// ---------- what this browser remembers ----------
const KEY = 'boutique-radar:v1';
const store = { profile: {}, saved: {}, applied: {}, mail: {}, view: {} };
try { Object.assign(store, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* storage blocked: everything still works for this visit */ }
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* as above */ } };
let toastTimer; const toast = t => { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('on'), 2600); };

let jobs = [], byId = new Map(), scores = new Map(), shown = 20, view = 'all', meta = {};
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
function showResult(m) {
  const box = $('cv-result'); box.hidden = !m.ready; $('eg').hidden = m.ready; if (!m.ready) return;
  const all = jobs.filter(j => j.type !== 'Spring week').map(j => scores.get(j.id).score), strong = all.filter(s => s >= 7).length, best = Math.max(0, ...all);
  box.innerHTML = `<strong>${strong ? `${strong} strong ${strong === 1 ? 'match' : 'matches'} at 7 or above` : `Your best match today is ${best} out of 10`}</strong><span>${m.skills.size ? 'Found on your CV:' : 'We could not pick out any skills. Name your tools and tasks plainly on your CV.'}</span><div class="chips">${[...m.skills].slice(0, 18).map(s => `<span>${esc(s)}</span>`).join('')}</div><div><a class="btn sun" href="#roles" id="see-best">See my best matches</a></div>`;
}

// ---------- roles ----------
const PROG = { grad: ['Graduate and early careers', j => !/Internship|Spring week/.test(j.type)], intern: ['Internships', j => j.type === 'Internship'], spring: ['Spring weeks', j => j.type === 'Spring week'] };
// What to add in brackets after the title, so nobody wastes time on something they cannot apply for.
const WHO = { final: 'final-year students can apply', graduates: 'recent graduates can apply', first: 'for first-year students' };
const who = j => (j.type === 'Internship' ? WHO[j.who] || 'check which years can apply' : j.type === 'Spring week' ? WHO[j.who] || 'check which years can apply' : '');
const F = ['prog', 'place', 'sector', 'size', 'close', 'pay', 'mode', 'score'], T = ['stated', 'visa'];
function filtered() {
  const v = Object.fromEntries(F.map(k => [k, $(`f-${k}`).value])), q = $('q').value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return jobs.filter(j => {
    if (view === 'saved' && !store.saved[j.id]) return false;
    if (view === 'applied' && !store.applied[j.id]) return false;
    if (v.place && !j.places.includes(v.place)) return false;
    if (v.sector && j.sector !== v.sector) return false; if (v.prog && !PROG[v.prog][1](j)) return false;
    if (v.size && j.size !== v.size) return false; if (v.mode && j.mode !== v.mode) return false;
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
  const c = closes(j), s = scores.get(j.id), saved = !!store.saved[j.id], done = !!store.applied[j.id], fresh = meta.stats?.boards && j.firstSeen === today();
  const est = j.estimate ? `${j.estimate.max > j.estimate.min ? `${j.estimate.label || 'Similar roles'}: ${gbp(j.estimate.min)} to ${gbp(j.estimate.max)}` : `${j.estimate.label || 'Industry average'}: ${gbp(j.estimate.min)}`} (${j.estimate.url ? `<a href="${link(j.estimate.url)}" target="_blank" rel="noopener">${esc(j.estimate.source)}</a>` : esc(j.estimate.source)})` : j.type === 'Spring week' ? 'Spring weeks are often unpaid, so ask about travel costs' : j.type === 'Internship' ? 'No reliable estimate for internships' : 'No reliable estimate for this industry';
  return `<article class="job" id="role-${j.id}" data-id="${j.id}">${logo(j, 'lg')}
  <div><h3>${esc(j.title)}${who(j) ? ` <span class="who${j.who === 'final' || j.who === 'graduates' ? ' yes' : ''}">(${esc(who(j))})</span>` : ''}</h3><p class="co"><b>${esc(j.company)}</b>, ${esc(j.places.length > 3 ? `${j.places.slice(0, 3).join(', ')} and ${j.places.length - 3} more` : j.places.join(', '))}</p></div>
  ${s ? `<div class="dial" style="--p:${s.score};--c:${colour(s.score)}" role="img" aria-label="Match score ${s.score} out of 10${s.rough ? ', rough' : ''}">${s.score}<small>${s.rough ? 'rough' : 'of 10'}</small></div>` : `<button class="dial none" type="button" data-act="cv">Get my score</button>`}
  <div class="wide">
    <dl class="facts"><div><dt>Pay</dt><dd>${j.salary ? esc(payText(j.salary)) : j.unpaid ? 'Unpaid<small>Stated in the advert</small>' : `${j.competitive ? 'Competitive' : 'Not stated'}<small>${est}</small>`}</dd></div><div><dt>Closes</dt><dd${c.hot ? ' class="hot"' : ''}>${esc(c.text)}<small${c.hot ? ' class="hot"' : ''}>${esc(c.sub)}</small></dd></div><div><dt>Opened</dt><dd>${j.posted ? esc(nice(j.posted)) : 'Not stated'}</dd></div></dl>
    <p class="sum">${esc(j.summary || 'Open the full description for details of this role.')}</p>
    <div class="tags">${fresh ? '<span class="new">New today</span>' : ''}<span>${esc(j.sector)}</span><span>${esc(j.type)}</span>${j.size ? `<span>${esc(j.size)} firm</span>` : ''}${j.mode ? `<span>${esc(j.mode)}</span>` : ''}${j.minDegree ? `<span>${esc(j.minDegree)} needed</span>` : ''}${j.sponsorship === 'no' ? '<span class="no">No visa sponsorship</span>' : j.sponsorship === 'yes' ? '<span>Sponsorship mentioned</span>' : ''}</div>
    ${j.note ? `<p class="note">${esc(j.note)}</p>` : ''}
    ${s ? `<div class="why-score">${s.good.map(x => `<span class="g">${esc(x)}</span>`).join('')}${s.gaps.map(x => `<span class="m">${esc(x)}</span>`).join('')}</div>` : ''}
    <div class="acts"><a class="btn blue" href="${link(j.applyUrl)}" target="_blank" rel="noopener" data-act="apply">Apply</a><button class="btn plain" type="button" data-act="full" aria-expanded="false">View full description</button><button class="btn plain" type="button" data-act="mail">Email the decision maker</button><i class="brk"></i><a class="btn plain" href="${link(j.url)}" target="_blank" rel="noopener">Original advert</a><button class="btn plain" type="button" data-act="save" aria-pressed="${saved}">${saved ? 'Saved' : 'Save'}</button><button class="btn plain" type="button" data-act="done" aria-pressed="${done}">${done ? 'Applied' : 'Mark as applied'}</button></div>
    <div class="full" hidden></div>
  </div></article>`;
}
function render() {
  const list = filtered(), n = F.filter(k => k !== 'prog' && $(`f-${k}`).value).length + T.filter(k => $(`f-${k}`).checked).length;
  document.querySelectorAll('[data-prog]').forEach(b => b.setAttribute('aria-pressed', b.dataset.prog === $('f-prog').value));
  $('filter-n').textContent = n ? `(${n})` : ''; $('count').textContent = `${list.length} ${list.length === 1 ? 'role' : 'roles'}${list.length !== jobs.length ? ` of ${jobs.length}` : ''}`;
  $('list').innerHTML = list.length ? list.slice(0, shown).map(card).join('') : `<div class="empty"><strong>${view === 'saved' ? 'Nothing saved yet' : view === 'applied' ? 'No applications logged yet' : 'No roles fit all of those filters'}</strong><span>${view === 'all' ? 'Try removing one, or widen the city or closing date.' : 'Use the buttons on any role and it will appear here.'}</span><button class="btn blue" type="button" data-act="reset">Show all roles</button></div>`;
  $('more').hidden = list.length <= shown; $('saved-n').textContent = jobs.filter(j => store.saved[j.id]).length; goal();
}
const again = () => { shown = 20; store.view = Object.fromEntries([...F.map(k => [k, $(`f-${k}`).value]), ...T.map(k => [k, $(`f-${k}`).checked]), ['sort', $('sort').value]]); keep(); render(); };
function clear() { F.forEach(k => { $(`f-${k}`).value = ''; }); T.forEach(k => { $(`f-${k}`).checked = false; }); $('q').value = ''; again(); }
function setView(v) { view = v; document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === v)); shown = 20; render(); }
function goTo(id) {
  let list = filtered(); if (!list.some(j => j.id === id)) { view = 'all'; clear(); setView('all'); list = filtered(); }
  const at = list.findIndex(j => j.id === id); if (at < 0) return; if (at >= shown) { shown = at + 5; render(); }
  const el = $(`role-${id}`); el.scrollIntoView({ block: 'start' }); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
}
async function toggleFull(btn, art, j) {
  const box = art.querySelector('.full'), open = box.hidden; btn.setAttribute('aria-expanded', open); btn.textContent = open ? 'Hide description' : 'View full description'; box.hidden = !open;
  if (!open || box.dataset.ready) return; box.innerHTML = '<p class="src">Loading</p>';
  try {
    const r = await fetch(`data/d/${encodeURIComponent(j.id)}.json`); if (!r.ok) throw 0; const d = await r.json(), own = d.descSource === 'original';
    box.innerHTML = `<p class="src">${own ? `The employer’s own wording, from ${esc(j.source)}. Last checked ${nice(j.checked)}.` : d.descSource === 'extract' ? `Extract supplied by ${esc(j.source)}. The full advert is on their site.` : `Summarised from the live advert on ${nice(j.checked)}. The original has the exact wording.`}</p><div class="txt"></div><p><a href="${link(j.url)}" target="_blank" rel="noopener">Read it on the original site</a></p>`;
    box.querySelector('.txt').textContent = d.text || 'The employer gives no further text. Open the original advert for details.'; box.dataset.ready = 1;
  } catch { box.innerHTML = `<p>The description did not load. <a href="${link(j.url)}" target="_blank" rel="noopener">Read the original advert</a>.</p>`; }
}
function markApplied(j, on) { if (on) store.applied[j.id] = today(); else delete store.applied[j.id]; keep(); }
$('list').addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return; const a = b.dataset.act, art = b.closest('.job'), j = byId.get(art?.dataset.id);
  if (a === 'cv') { $('match').scrollIntoView(); $('cv-file').focus({ preventScroll: true }); }
  else if (a === 'reset') { clear(); setView('all'); }
  else if (a === 'full') toggleFull(b, art, j);
  else if (a === 'mail') openMail(j);
  else if (a === 'save') { const on = !store.saved[j.id]; if (on) store.saved[j.id] = today(); else delete store.saved[j.id]; keep(); if (view === 'saved') render(); else { b.setAttribute('aria-pressed', on); b.textContent = on ? 'Saved' : 'Save'; $('saved-n').textContent = jobs.filter(x => store.saved[x.id]).length; } toast(on ? 'Saved' : 'Removed from saved'); }
  else if (a === 'done') { const on = !store.applied[j.id]; markApplied(j, on); if (view === 'applied') render(); else { b.setAttribute('aria-pressed', on); b.textContent = on ? 'Applied' : 'Mark as applied'; goal(); } toast(on ? `Logged. Good luck with ${j.company}.` : 'Removed from applied'); }
  else if (a === 'apply' && !store.applied[j.id]) toast('When you’ve sent it, press “Mark as applied”.');
});

// ---------- hero, closing first, daily goal ----------
function hero() {
  const seen = new Set(), pick = [...jobs].sort(byClose).filter(j => !seen.has(j.company) && seen.add(j.company)), rings = [[], [], []];
  for (const j of pick) { const n = j.closing ? daysTo(j.closing) : 999, r = n <= 14 ? 0 : n <= 45 ? 1 : 2, room = [4, 5, 7][r]; if (rings[r].length < room) rings[r].push(j); }
  const R = [11.5, 25.8, 42], from = [52, 58, 30], place = (r, i, n) => { const t = (n > 1 ? from[r] + i * (360 - 2 * from[r]) / (n - 1) : 90) * Math.PI / 180; return `left:${(50 + R[r] * Math.sin(t)).toFixed(1)}%;top:${(50 - R[r] * Math.cos(t)).toFixed(1)}%`; };
  $('blips').innerHTML = rings.flatMap((ring, r) => ring.map((j, i) => `<button class="blip" type="button" data-go="${j.id}" style="${place(r, i, ring.length)};animation-delay:${(.5 + r * .15 + i * .07).toFixed(2)}s" aria-label="${esc(`${j.title} at ${j.company}. ${closes(j).sub}`)}">${j.logo ? `<img src="${esc(j.logo)}" alt="" data-ini="${esc(initials(j.company))}">` : `<span class="ini">${esc(initials(j.company))}</span>`}<span class="tip">${esc(j.company)}<br>${esc(closes(j).sub)}</span></button>`)).join('');
  $('hero-count').textContent = `Search ${jobs.length} ${jobs.length === 1 ? 'role' : 'roles'}`; $('h-place').innerHTML = $('f-place').innerHTML;
  $('quick').innerHTML = `<button type="button" data-quick="cv">Score my CV</button>` + Object.entries(PROG).map(([k, [n, f]]) => `<button type="button" data-quick="${k}">${n} (${jobs.filter(f).length})</button>`).join('');
  const firms = new Set(jobs.map(j => j.company)).size, when = nice(meta.updated), late = meta.stats?.boards && Date.now() - Date.parse(meta.updated) > 3 * 864e5;
  $('fresh').textContent = !meta.stats?.boards ? `Preview list: ${jobs.length} roles at ${firms} employers, each found live by ${nice(jobs.map(j => j.checked).sort().at(-1) || meta.updated)}. The daily search begins once the site is online.` : `${firms} employers. ${late ? 'Last refreshed' : 'Refreshed'} ${when}${late ? ', so check adverts are still open' : ''}.`;
  const soon = jobs.filter(j => j.closing).sort(byClose).slice(0, 5); document.querySelector('.soon').hidden = !soon.length;
  $('soon').innerHTML = soon.map(j => `<button type="button" data-go="${j.id}"><b>${esc(j.company)}</b><span>${esc(j.title)}</span><em>${daysTo(j.closing) > 1 ? `<i>${daysTo(j.closing)}</i>days left` : esc(closes(j).sub)}</em></button>`).join('');
}
document.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g) goTo(g.dataset.go); if (e.target.closest('#see-best')) { $('sort').value = 'match'; again(); } });
function goal() {
  const n = Object.values(store.applied).filter(d => d === today()).length, all = Object.keys(store.applied).length;
  $('pips').innerHTML = [0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}"></i>`).join(''); $('pips').setAttribute('aria-label', `${n} of 3 applications today`);
  $('goal-text').textContent = n >= 3 ? `That’s ${n} today and ${all} in total. Close the laptop, you’ve earned it.` : n ? `${n} down, ${3 - n} to go. Pick one where you already meet most of what they ask for.` : all ? `${all} sent so far. Every one is a firm that now knows your name. Start today’s first.` : 'You don’t need every firm to say yes. You need one. Aim for three applications a day that you’d be proud to send.';
  $('goal-btn').textContent = n >= 3 ? 'One more?' : n ? 'Pick the next one' : 'Start with one';
}

// ---------- CV and grades ----------
const P = ['course', 'degree', 'alevels', 'gcseMaths', 'gcseEnglish'];
function fillProfile() { P.forEach(k => { $(`p-${k}`).value = store.profile[k] || ''; }); $('p-visa').checked = !!store.profile.visa; $('cv-text').value = store.profile.cv || ''; if (store.profile.cv) { $('drop-title').textContent = store.profile.file || 'Your CV is loaded'; $('drop-sub').textContent = 'Choose another file to replace it.'; } else { $('drop-title').textContent = 'Choose your CV'; $('drop-sub').textContent = 'or drop it here. PDF, Word or text, up to 10 MB.'; } }
const say = (t, c = '') => { $('cv-msg').textContent = t; $('cv-msg').className = `msg ${c}`; };
async function takeFile(f) {
  if (!f) return; say(`Reading ${f.name}`);
  try { store.profile.cv = await readCv(f); store.profile.file = f.name; keep(); fillProfile(); rescore(); $('sort').value = 'match'; again(); say('CV read. Every role now has a score.', 'ok'); } catch (e) { say(e.message || 'That file could not be read. Paste the text instead.', 'bad'); }
}
$('cv-file').addEventListener('change', e => { takeFile(e.target.files[0]); e.target.value = ''; });
for (const t of ['dragenter', 'dragover']) $('drop').addEventListener(t, e => { e.preventDefault(); $('drop').classList.add('over'); });
for (const t of ['dragleave', 'drop']) $('drop').addEventListener(t, e => { e.preventDefault(); $('drop').classList.remove('over'); });
$('drop').addEventListener('drop', e => takeFile(e.dataTransfer.files[0]));
$('profile').addEventListener('input', e => { const k = e.target.id.replace('p-', ''); if (P.includes(k)) store.profile[k] = e.target.value; else if (k === 'visa') store.profile.visa = e.target.checked; else if (e.target.id === 'cv-text') { store.profile.cv = e.target.value; store.profile.file = ''; } keep(); });
$('profile').addEventListener('change', () => { if (me().ready) { rescore(); render(); } });
$('profile').addEventListener('submit', e => { e.preventDefault(); rescore(); if (!me().ready) { say('Add your CV first: choose a file or paste the text.', 'bad'); return; } say(''); $('sort').value = 'match'; again(); $('roles').scrollIntoView(); });
$('forget').addEventListener('click', () => { store.profile = {}; store.mail = {}; keep(); fillProfile(); rescore(); if ($('sort').value === 'match') $('sort').value = 'closing'; again(); say('Your CV, grades and email details have been wiped from this browser.', 'ok'); });

// ---------- email writer ----------
const M = ['company', 'contact', 'to', 'name', 'university', 'course', 'year', 'grade', 'available', 'phone', 'linkedin', 'hook', 'focus', 'experience'], ABOUT = ['name', 'university', 'course', 'year', 'grade', 'available', 'phone', 'linkedin', 'experience'];
let mailJob = null, draft = null;
function openMail(j) {
  mailJob = j || null; const cv = detailsFrom(store.profile.cv);
  for (const k of M) $(`m-${k}`).value = ABOUT.includes(k) ? store.mail[k] || cv[k] || (k === 'course' ? store.profile.course : k === 'grade' && store.profile.degree !== '3rd' ? store.profile.degree : '') || '' : '';
  $('m-to').value = j?.contact?.email || ''; $('m-style-role').checked = true; $('m-company-wrap').hidden = !!j;
  $('mail-sub').textContent = j ? `${j.title} at ${j.company}` : 'Any firm, whether or not they are advertising';
  const w = $('mail-warn'); w.hidden = !j?.noContact; w.textContent = j?.noContact ? `This advert asks applicants not to contact ${j.company} directly. Apply through the advert, and use an email only for roles they aren’t advertising.` : '';
  drawMail(); $('mail').showModal(); $('mail').scrollTop = 0;
}
function drawMail() {
  const f = Object.fromEntries(M.map(k => [k, $(`m-${k}`).value])); f.style = document.querySelector('[name=style]:checked').value;
  for (const k of ABOUT) store.mail[k] = f[k]; keep();
  $('m-hook-wrap').hidden = f.style === 'role'; $('m-hook-label').textContent = f.style === 'post' ? 'What was the post about?' : 'Which deal or project?'; $('m-hook').placeholder = f.style === 'post' ? 'e.g. summer internships in your London office' : 'e.g. the sale of Acme Foods to Bolt';
  draft = writeEmail(f, mailJob); const gaps = missing(f); if (!mailJob && !f.company.trim()) gaps.unshift('company'); if (f.style !== 'role' && !f.hook.trim()) gaps.push('hook');
  const mark = t => esc(t).replace(/\[[^\]]+\]/g, m => `<mark>${m}</mark>`); $('m-subject').innerHTML = mark(draft.subject); $('m-body').innerHTML = mark(draft.body);
  $('m-left').textContent = gaps.length ? `Still to add: ${gaps.map(k => ({ company: 'the firm', hook: f.style === 'post' ? 'what the post was about' : 'the deal or project' })[k] || NEEDED[k]).join(', ')}` : 'Ready to send';
  const L = mailLinks(f.to.trim(), draft), S = finders(f.company.trim() || mailJob?.company || ''); $('m-gmail').href = L.gmail; $('m-outlook').href = L.outlook; $('m-app').href = L.app; $('find-li').href = S.linkedin; $('find-web').href = S.web;
  for (const id of ['m-copy', 'm-gmail', 'm-outlook', 'm-app']) { $(id).setAttribute('aria-disabled', !!gaps.length); $(id).tabIndex = gaps.length ? -1 : 0; }
}
$('mail-form').addEventListener('input', drawMail); $('mail-form').addEventListener('submit', e => e.preventDefault()); $('mail-x').addEventListener('click', () => $('mail').close()); $('mail').addEventListener('click', e => { if (e.target === $('mail')) $('mail').close(); });
$('m-copy').addEventListener('click', async () => {
  if ($('m-copy').getAttribute('aria-disabled') === 'true') return; const t = `Subject: ${draft.subject}\n\n${draft.body}`;
  try { await navigator.clipboard.writeText(t); toast('Email copied'); } catch { const r = document.createRange(); r.selectNodeContents($('m-body')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); toast('Text selected. Press copy on your keyboard.'); }
});
$('email-any').addEventListener('click', () => openMail(null));
$('sample').textContent = writeEmail({ style: 'deal', contact: 'Ms Patel', hook: 'the sale of Acme Foods', focus: 'mid-market food and drink deals', name: 'Sam Taylor', university: 'City, University of London', course: 'Political Economy', year: 'final-year', grade: '2:1', available: 'July 2027', experience: 'As an active member of the investment banking society, I have built valuation models and presented two deal analyses' }, { company: 'Example Partners', title: 'Graduate Analyst', places: ['London'] }).body;

// ---------- controls ----------
const fresh = (set) => { F.forEach(k => { $(`f-${k}`).value = ''; }); T.forEach(k => { $(`f-${k}`).checked = false; }); $('q').value = ''; set(); setView('all'); again(); $('roles').scrollIntoView(); };
$('find').addEventListener('submit', e => { e.preventDefault(); fresh(() => { $('q').value = $('h-q').value; $('f-place').value = $('h-place').value; }); });
$('quick').addEventListener('click', e => { const v = e.target.closest('[data-quick]')?.dataset.quick; if (v === 'cv') $('match').scrollIntoView(); else if (v) fresh(() => { $('f-prog').value = v; }); });
$('filters').addEventListener('change', again); $('filters').addEventListener('submit', e => e.preventDefault()); $('q').addEventListener('input', () => { shown = 20; render(); }); $('clear').addEventListener('click', clear);
$('sort').addEventListener('change', () => { if ($('sort').value === 'match' && !me().ready) { toast('Add your CV to sort by match'); $('sort').value = 'closing'; $('match').scrollIntoView(); } again(); });
$('more').addEventListener('click', () => { shown += 20; render(); });
$('progs').addEventListener('click', e => { const b = e.target.closest('[data-prog]'); if (b) { $('f-prog').value = b.dataset.prog; again(); } });
document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => setView(b.dataset.view)));
$('saved-btn').addEventListener('click', () => { setView('saved'); $('roles').scrollIntoView(); });
$('filter-btn').addEventListener('click', () => $('filter-btn').setAttribute('aria-expanded', $('filters').classList.toggle('open')));
addEventListener('claude:export', e => e.detail.setRows('#list', jobs.map(j => ({ Role: j.title, Firm: j.company, Location: j.places.join(', '), Pay: j.salary ? payText(j.salary) : j.unpaid ? 'Unpaid' : j.competitive ? 'Competitive' : 'Not stated', Closes: closes(j).text, Industry: j.sector, Type: j.type, 'Who can apply': who(j), Score: scores.get(j.id)?.score ?? '', Saved: store.saved[j.id] ? 'Yes' : '', Applied: store.applied[j.id] || '', Link: j.url }))));

const options = (id, any, vals) => { $(id).innerHTML = `<option value="">${any}</option>${vals.map(([v, n]) => `<option value="${esc(v)}">${esc(v)} (${n})</option>`).join('')}`; };
const tally = f => Object.entries(jobs.flatMap(f).reduce((a, k) => (k && (a[k] = (a[k] || 0) + 1), a), {}));
async function start() {
  fillProfile(); goal();
  try {
    const r = await fetch('data/jobs.json', { cache: 'no-cache' }); if (!r.ok) throw new Error(r.status); const d = await r.json(); meta = d;
    jobs = d.jobs.filter(j => !j.closing || j.closing >= today()); byId = new Map(jobs.map(j => [j.id, j]));
  } catch { $('list').innerHTML = '<div class="empty"><strong>The roles did not load</strong><span>Check your connection and reload the page.</span></div>'; return; }
  options('f-place', 'Anywhere in the UK', tally(j => j.places).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))); options('f-sector', 'Every industry', tally(j => [j.sector]).sort((a, b) => a[0].localeCompare(b[0])));
  $('progs').innerHTML = [['', 'All roles', () => true], ...Object.entries(PROG).map(([k, [n, f]]) => [k, n, f])].map(([k, n, f]) => `<button type="button" data-prog="${k}">${n} <b>${jobs.filter(f).length}</b></button>`).join('');
  for (const k of F) if ([...$(`f-${k}`).options].some(o => o.value === store.view[k])) $(`f-${k}`).value = store.view[k]; for (const k of T) $(`f-${k}`).checked = !!store.view[k];
  rescore(); $('sort').value = store.view.sort && (store.view.sort !== 'match' || me().ready) ? store.view.sort : me().ready ? 'match' : 'closing';
  hero(); render(); const h = location.hash.match(/^#role-([a-f0-9]{12})$/); if (h) goTo(h[1]);
}
start();
