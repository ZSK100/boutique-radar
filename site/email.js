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
  return { subject: role ? `${role}: ${g('name')}, ${g('university')}` : `Graduate opportunities at ${company}: ${g('name')}, ${g('university')}`,
    body: `Dear ${v.contact || 'hiring team'},\n\nI hope you are well.\n\n${open}\n\n${who}${proof}\n\n${ask}\n\nI have attached my CV. Thank you for your time and consideration.\n\nKind regards,\n${sign}` };
}
const e = encodeURIComponent;
export const mailLinks = (to, { subject, body }) => ({ gmail: `https://mail.google.com/mail/?view=cm&fs=1&to=${e(to || '')}&su=${e(subject)}&body=${e(body)}`, outlook: `https://outlook.office.com/mail/deeplink/compose?to=${e(to || '')}&subject=${e(subject)}&body=${e(body)}`, app: `mailto:${e(to || '').replace('%40', '@')}?subject=${e(subject)}&body=${e(body)}` });
export const finders = company => ({ linkedin: `https://www.linkedin.com/search/results/people/?keywords=${e(`${company} founder OR partner OR director OR "head of"`)}`, web: `https://www.google.com/search?q=${e(`"${company}" UK team OR people OR "about us" partner OR founder`)}` });
