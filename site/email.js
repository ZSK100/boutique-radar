// Writes the cold email from what the visitor typed. Anything missing shows as a [gap], never as an invented fact.
export const NEEDED = { name: 'your name', university: 'your university', course: 'your course', year: 'your year' };
const an = w => (/^(?:[aeio]|u(?!ni|se|k\b))/i.test(w) ? 'an' : 'a');
const clean = s => String(s || '').trim().replace(/\s+/g, ' '), stop = s => (/[.!?]$/.test(s) ? s : `${s}.`);
export const missing = f => Object.keys(NEEDED).filter(k => !clean(f[k]));
export function writeEmail(f, job) {
  const v = Object.fromEntries(Object.entries(f).map(([k, x]) => [k, clean(x)])), g = k => v[k] || `[${NEEDED[k]}]`, company = v.company || job?.company || '[company name]', role = job?.title, place = job?.places?.[0] || '';
  const town = place && !/^(uk-wide|remote)/i.test(place) ? place.split(',')[0] : '', hook = v.hook?.replace(/[.\s]+$/, '') || '', focus = v.focus?.replace(/[.\s]+$/, '') || '';
  const open = v.style === 'post' && hook ? `I am writing after seeing your recent post about ${hook}.${role ? ` It led me to the ${role} role, and I wanted to get in touch directly.` : ' I wanted to get in touch directly to ask whether you have room for a graduate on the team.'}`
    : v.style === 'deal' && hook ? `I was particularly interested in your recent work on ${hook}. ${focus ? `It underlined ${company}${/s$/i.test(company) ? '’' : '’s'} focus on ${focus}, which is the area I most want to build my career in.` : `It is the kind of work I want to build my career in.`}`
    : role ? `I am writing about the ${role} role${town ? ` in ${town}` : ''}. ${focus ? `What draws me to ${company} is your focus on ${focus}.` : `I wanted to introduce myself directly as well as applying.`}` : `I am writing to ask whether ${company} has room for a graduate on the team.${focus ? ` What draws me to you is your focus on ${focus}.` : ''}`;
  const grade = v.grade ? `, ${v.year === 'recent graduate' ? 'with' : 'on track for'} ${an(v.grade === '1st' ? 'first' : v.grade)} ${v.grade === '1st' ? 'first' : v.grade}` : '';
  const who = v.year === 'recent graduate' ? `By way of introduction, I recently graduated in ${g('course')} from ${g('university')}${grade}.` : `By way of introduction, I am ${v.year ? an(v.year) : 'a'} ${g('year')} ${g('course')} student at ${g('university')}${grade}.`;
  const proof = v.experience ? ` ${stop(v.experience[0].toUpperCase() + v.experience.slice(1))}` : '';
  const ask = `I would welcome the chance to contribute to ${town ? `the ${town} team` : 'the team'}${v.available ? ` from ${v.available.replace(/^from /i, '').replace(/\.$/, '')}` : ''}. Would you be open to a short call, or could you point me to the right person? I am also happy to discuss a later date if that suits you better.`;
  const sign = [v.name || '[your name]', v.phone, v.linkedin].filter(Boolean).join('\n');
  return { subject: (v.fao === 'true' && v.contact ? `For ${v.contact}: ` : '') + (role ? `${role}: ${g('name')}, ${g('university')}` : `Graduate opportunities at ${company}: ${g('name')}, ${g('university')}`),
    body: `Dear ${v.contact || 'hiring team'},\n\nI hope you are well.\n\n${open}\n\n${who}${proof}\n\n${ask}\n\nI have attached my CV. Thank you for your time and consideration.\n\nKind regards,\n${sign}` };
}
/** A short nudge for when a week has gone by. Best sent as a reply to the first email. */
export function writeFollowUp(f, job) {
  const v = Object.fromEntries(Object.entries(f).map(([k, x]) => [k, clean(x)])), first = writeEmail(f, job), company = v.company || job?.company || '[company name]', about = job ? `the ${job.title} role` : `whether ${company} has room for a graduate on the team`, focus = v.focus?.replace(/[.\s]+$/, '');
  const wrote = f.wrote || !f.applied, role = job?.title, opening = wrote ? `I wrote to you recently about ${about}, and wanted to follow up in case my email got buried.` : `I applied for the ${role} role recently, and wanted to check that my application reached you.`;
  return { wrote, subject: wrote ? `Re: ${first.subject}` : `Following up: ${first.subject}`,
    body: `Dear ${v.contact || 'hiring team'},\n\nI hope you are well. ${opening}\n\nI am still very keen${focus ? `, particularly because of your focus on ${focus}` : ''}.${v.experience ? ` ${stop(v.experience[0].toUpperCase() + v.experience.slice(1))}` : ''} If you have ten minutes for a call in the next couple of weeks, I would really appreciate it. If someone else is the right person to speak to, I would be grateful if you could point me to them.\n\nI have attached my CV ${wrote ? 'again ' : ''}to save you looking for it. Thank you for your time.\n\nKind regards,\n${[v.name || '[your name]', v.phone, v.linkedin].filter(Boolean).join('\n')}` };
}
/** A LinkedIn connection note. Kept under 200 characters where it can be, because free accounts have the tightest limit. */
export function writeNote(f, job) {
  const v = Object.fromEntries(Object.entries(f).map(([k, x]) => [k, clean(x)])), g = k => v[k] || `[${NEEDED[k]}]`, company = v.company || job?.company || '[company name]', hi = `Hi${v.contact ? ` ${v.contact}` : ''}, `, name = (v.name || '[your name]').split(' ')[0], me = v.year === 'recent graduate' ? `I’m a ${g('course')} graduate` : `I’m a ${g('year')} ${g('course')} student`;
  const long = job ? `${hi}${me} and ${f.applied ? 'I’ve applied' : 'I’m applying'} for your ${job.title} role. I’d love to hear what the team at ${company} looks for. Would you be open to a quick question? Thanks, ${name}` : `${hi}${me} and really interested in the work ${company} does. Could I ask you one quick question about how you got started there? Thanks, ${name}`;
  const short = job ? `${hi}${me}, keen on the ${job.title} role at ${company}. Could I ask you one quick question? Thanks, ${name}` : `${hi}${me}, very interested in ${company}. Could I ask you one quick question? Thanks, ${name}`;
  return { subject: '', body: long.length <= 200 ? long : short.length <= 300 ? short : `${hi}${me}, very interested in ${company}. Could I ask you one quick question? Thanks, ${name}`.slice(0, 300) };
}
const e = encodeURIComponent;
export const mailLinks = (to, { subject, body }) => ({ gmail: `https://mail.google.com/mail/?view=cm&fs=1&to=${e(to || '')}&su=${e(subject)}&body=${e(body)}`, outlook: `https://outlook.office.com/mail/deeplink/compose?to=${e(to || '')}&subject=${e(subject)}&body=${e(body)}`, app: `mailto:${e(to || '').replace('%40', '@')}?subject=${e(subject)}&body=${e(body)}` });
export const finders = company => ({ linkedin: `https://www.linkedin.com/search/results/people/?keywords=${e(`${company} founder OR partner OR director OR "head of"`)}`, web: `https://www.google.com/search?q=${e(`"${company}" UK team OR people OR "about us" partner OR founder`)}` });
