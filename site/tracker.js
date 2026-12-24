// The applications tracker: what stage each application is at and what to do next. Everything lives in the visitor's own browser.
// key, name, what the date means, how it reads in "Coming up"
export const STAGES = [['applied', 'Applied', 'Expect to hear by', 'Expect a reply from'], ['test', 'Online assessment', 'Assessment due', 'Online assessment for'], ['phone', 'Phone interview', 'Phone interview', 'Phone interview with'], ['video', 'Video interview', 'Video interview', 'Video interview for'], ['centre', 'Assessment centre', 'Assessment centre', 'Assessment centre at'], ['interview', 'In-person interview', 'Interview', 'Interview with'], ['final', 'Final interview', 'Final interview', 'Final interview with'], ['offer', 'Offer', 'Reply to offer by', 'Reply to']];
export const OUTCOMES = [['', 'Waiting'], ['yes', 'Successful'], ['no', 'Unsuccessful']];
const at = s => STAGES.find(x => x[0] === s) || STAGES[0];
export const stageName = s => at(s)[1], dateLabel = s => at(s)[2];
/** The one label that matters most: how it ended, or where it has got to. */
export const statusName = t => (t.outcome === 'yes' ? 'Successful' : t.outcome === 'no' ? 'Unsuccessful' : stageName(t.stage));
/** Brings applications saved by an earlier version up to date. */
export function upgradeTrack(t) { if (t.stage === 'no') { t.stage = 'applied'; t.outcome = 'no'; } t.outcome ||= ''; return t; }
const gap = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5);
/** What needs doing next, soonest first. */
export function comingUp({ track, saved = [], today }) {
  const out = [];
  for (const [id, t] of Object.entries(track)) {
    if (t.stage === 'no' || t.outcome) continue; const n = t.date ? gap(t.date, today) : null;
    if (n !== null && n >= 0) out.push({ id, n, do: at(t.stage)[3], who: t.company, title: t.title, kind: t.stage });
    else if (n !== null && !['applied', 'offer'].includes(t.stage) && n >= -30) out.push({ id, n, do: `How did the ${/test|centre/.test(t.stage) ? 'assessment' : 'interview'} go?`, who: t.company, title: t.title, kind: 'update' });
    if (t.stage === 'applied' && !t.chased && gap(today, t.on) >= 7 && gap(today, t.on) <= 45 && !(n > 0)) out.push({ id, n: 0, do: 'No reply yet? Follow up with', who: t.company, title: t.title, kind: 'chase' });
  }
  for (const j of saved) if (j.closing && !track[j.id]) { const n = gap(j.closing, today); if (n >= 0 && n <= 21) out.push({ id: j.id, n, do: 'Apply to', who: j.company, title: j.title, kind: 'apply' }); }
  return out.sort((a, b) => a.n - b.n || a.who.localeCompare(b.who));
}
export const when = n => (n < 0 ? `${-n} ${n === -1 ? 'day' : 'days'} ago` : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`);
/** An all-day calendar event with a reminder the day before. */
export function calendar(t, id) {
  const d = t.date.replace(/-/g, ''), end = new Date(Date.parse(t.date) + 864e5).toISOString().slice(0, 10).replace(/-/g, ''), x = s => String(s).replace(/([\\,;])/g, '\\$1').replace(/\n/g, '\\n');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Boutique Radar//EN', 'BEGIN:VEVENT', `UID:${id}-${d}@boutique-radar`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${end}`, `SUMMARY:${x(`${t.stage === 'applied' ? 'Hear back' : stageName(t.stage)}: ${t.company}, ${t.title}`)}`, `DESCRIPTION:${x([t.note, t.url].filter(Boolean).join('\n'))}`, 'BEGIN:VALARM', 'TRIGGER:-PT15H', 'ACTION:DISPLAY', `DESCRIPTION:${x(`Tomorrow: ${t.company}`)}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}
/** Hard skills the roles a visitor wants keep asking for and their CV does not show. */
export function skillGaps(jobs, mine, learnable) {
  const n = {}; for (const j of jobs) for (const s of j.skills || []) if (!mine.has(s) && learnable.has(s)) n[s] = (n[s] || 0) + 1;
  return Object.entries(n).filter(([, c]) => c >= Math.max(2, jobs.length * .08)).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 6).map(([skill, count]) => ({ skill, count, of: jobs.length }));
}
export const LEARNABLE = new Set(['Excel', 'PowerPoint', 'Financial modelling', 'Valuation', 'Accounting', 'Financial reporting', 'Budgeting', 'Econometrics', 'Risk analysis', 'Bloomberg', 'Data analysis', 'SQL', 'Python', 'R', 'Power BI', 'Tableau', 'Statistics', 'Machine learning', 'JavaScript', 'React', 'Java', 'C++', 'C#', 'HTML/CSS', 'Git', 'Cloud', 'Testing', 'AI tools', 'CAD', 'Revit', 'MATLAB', 'GIS', 'CRM', 'SEO', 'Paid ads', 'Email marketing', 'Graphic design', 'UX design', 'Video editing', 'Project management', 'Report writing', 'Stakeholder management', 'Presenting', 'Languages']);
const TIP = { Excel: 'Say what you built with it: a budget, a tracker or a model.', PowerPoint: 'Mention a deck you made and who you presented it to.', SQL: 'A small project on public data is enough to list it honestly.', Python: 'One finished project you can talk through beats a list of courses.', R: 'Coursework counts. Name the dataset and what you found.', 'Data analysis': 'Point to your dissertation, a module or a society project with numbers.', 'Project management': 'Running a society event counts. Give the budget, team size and result.', 'Stakeholder management': 'Describe a time you kept several groups happy at once.', 'Report writing': 'Your dissertation or a coursework report counts.', Presenting: 'Say what you presented, and to how many people.', CRM: 'HubSpot and Salesforce both have free training you can finish in a weekend.', 'AI tools': 'Say which tool you used and what it helped you do faster.' };
export const tip = s => TIP[s] || 'If you’ve used it, say where. If not, a small project is enough to mention it honestly.';
