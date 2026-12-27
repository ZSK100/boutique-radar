import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs/promises';
await fs.copyFile(new URL('../shared/prompt.js', import.meta.url), new URL('../site/prompt.js', import.meta.url)); await fs.copyFile(new URL('../shared/vocab.js', import.meta.url), new URL('../site/vocab.js', import.meta.url));
const { readProfile, scoreRole, ucas, detailsFrom } = await import('../site/match.js'); const { writeEmail, missing, mailLinks } = await import('../site/email.js'); const { findSkills } = await import('../shared/vocab.js');
const ECON = 'SAM TAYLOR\nsam@example.com 07123 456789 linkedin.com/in/sam-taylor\nBSc Economics. President of the consulting society. Internship in investment banking: built a DCF valuation and financial models in Excel and PowerPoint, presented to clients. Econometrics dissertation using Stata and Python.';
const ECO = 'Ecology graduate. Volunteer at a wildlife trust: habitat surveys, GIS mapping with QGIS, plant identification, fieldwork and report writing on protected species.';
const job = o => ({ skills: ['Financial modelling', 'Valuation', 'Excel', 'Presenting'], sector: 'Finance & investment', subjects: [], minDegree: null, sponsorship: null, ...o }), eco = job({ skills: ['Ecology surveys', 'GIS', 'Plant identification', 'Report writing'], sector: 'Environment & energy' });
test('the right CV wins the right role', () => {
  const a = readProfile({ cv: ECON }), b = readProfile({ cv: ECO }); assert.ok(scoreRole(a, job()).score > scoreRole(b, job()).score + 3); assert.ok(scoreRole(b, eco).score > scoreRole(a, eco).score + 3);
  assert.ok(scoreRole(a, job()).score >= 7); for (const m of [a, b]) for (const j of [job(), eco, job({ skills: [] })]) { const s = scoreRole(m, j).score; assert.ok(s >= 1 && s <= 10); }
});
test('grades and visas change the score, blanks do not count', () => {
  const j = job({ minDegree: '2:1' }), p = d => scoreRole(readProfile({ cv: ECON, degree: d }), j).score; assert.ok(p('2:2') <= 4.5); assert.ok(p('2:1') > p('2:2')); assert.ok(p('') > 4.5);
  assert.ok(scoreRole(readProfile({ cv: ECON, visa: true }), job({ sponsorship: 'no' })).score <= 1.5); assert.ok(scoreRole(readProfile({ cv: ECON, alevels: 'CCC' }), job({ minUcas: 128 })).score <= 5); assert.ok(scoreRole(readProfile({ cv: ECON, gcseMaths: '4', gcseEnglish: '5' }), job({ minGcse: 6 })).score <= 5);
  assert.equal(scoreRole(readProfile({ cv: '' }), j), null); assert.equal(ucas('A*AB'), 144); assert.equal(ucas('A A B'), 136); assert.equal(ucas(''), null);
});
test('skills are matched as whole words', () => { assert.ok(!findSkills('We interact and excellent travel').some(s => ['React', 'Excel'].includes(s))); assert.ok(!findSkills('javascript only').includes('Java')); assert.ok(findSkills('C++, C# and SQL').length >= 3); assert.ok(!findSkills('R&D department').includes('R')); });
test('contact details are lifted from the top of a CV', () => assert.partialDeepStrictEqual?.(detailsFrom(ECON), { email: 'sam@example.com', phone: '07123 456789', linkedin: 'linkedin.com/in/sam-taylor', name: 'Sam Taylor' }));
test('emails never invent a detail', () => {
  const m = writeEmail({}, { company: 'Acme', title: 'Analyst', places: ['London'] }); assert.match(m.body, /\[your name\]/); assert.match(m.body, /\[your university\]/); assert.match(m.body, /^Dear hiring team,/); assert.equal(missing({}).length, 4);
  const full = { name: 'Sam', university: 'City', course: 'Economics', year: 'final-year', style: 'deal', hook: 'the sale of X.', focus: 'media', grade: '2:1' }, t = writeEmail(full, { company: 'Acme Partners', title: 'Analyst', places: ['London'] }).body;
  assert.ok(!/[[\]]|undefined|\.\./.test(t), t); assert.match(t, /Acme Partners’ focus on media/); assert.match(t, /I am a final-year Economics student at City, on track for a 2:1\./);
  assert.match(writeEmail({ ...full, year: 'recent graduate', grade: '1st', style: 'post' }, null).body, /recently graduated in Economics from City, with a first\./); assert.ok(mailLinks('a@b.co', { subject: 'A & B', body: 'x\ny' }).gmail.includes('A%20%26%20B'));
});

const { fromText, textOf, plain } = await import('../site/cvdoc.js'), { tailor, problem, tidyLine, linesFor } = await import('../site/tailoring.js'), { toWord } = await import('../site/cvout.js'), { readAnswer, buildPrompt } = await import('../shared/prompt.js');
const CV2 = `SAM TAYLOR
sam@example.com | 07123 456789

PROFILE
Hard-working student.

EXPERIENCE
Acme Shop, Assistant Jun 2024 – Aug 2024
• Served customers at the till — every day
• Built an Excel model to track stock, saving 5 hours a
week for the team

EDUCATION
City, University of London, BSc Economics 2024 – 2027

SKILLS
Teamwork, French, Python, Excel`, ADVERT = 'What you will do\n• Build financial models in Excel\n• Report on inventory performance\nWhat we look for\n• Strong Excel and Python';
const J = job({ title: 'Analyst', company: 'Acme', skills: ['Excel', 'Python', 'SQL'] });
test('tailoring keeps the facts, fixes the sections and never invents', () => {
  const d = fromText(CV2), r = tailor(d, J, ADVERT, null), t = plain(r.blocks); assert.deepEqual(d.blocks.filter(b => b.head).map(b => b.kind), ['drop', 'experience', 'education', 'skills']);
  assert.deepEqual(r.blocks.filter(b => b.head).map(b => textOf(b)), ['EDUCATION', 'EXPERIENCE', 'SKILLS']); assert.ok(t.indexOf('Built an Excel') < t.indexOf('Served')); assert.match(t, /5 hours a week/); assert.match(t, /Python, Excel, Teamwork, French/); assert.doesNotMatch(t, /—|SQL|Hard-working/); assert.match(t, /Jun 2024 – Aug 2024/);
});
test('AI lines are only used when they are true to the original', () => {
  const old = 'Built an Excel model to track stock, saving 5 hours a week for the team', d = fromText(CV2), id = d.blocks.find(b => /Excel model/.test(textOf(b))).id, sid = d.blocks.find(b => /Served/.test(textOf(b))).id, kid = d.blocks.find(b => /French/.test(textOf(b))).id;
  assert.equal(problem('Built an Excel model to report on inventory performance, saving the team 5 hours a week', old, CV2), '');
  for (const [bad, why] of [['Built an Excel model saving 10 hours a week for the team', 'new number'], ['Built an Excel and SQL model to track stock, saving 5 hours a week', 'new skill'], ['Led a team building an Excel model, saving 5 hours a week', 'bigger claim'], ['Built an Excel model for Deloitte to track stock, saving 5 hours', 'new name'], ['Leveraged Excel to track stock, saving 5 hours a week', 'stock phrase'], ['Built an Excel model to track stock for the team', 'lost a number']]) assert.equal(problem(bad, old, CV2), why, bad);
  const r = tailor(d, J, ADVERT, { lines: [{ id, text: 'Built an Excel model to report on stock performance — saving the team 5 hours a week' }, { id: sid, text: 'Managed 40 customers a day at the till' }, { id: kid, text: 'Python, Excel, SQL, Teamwork, French' }], values: ['Clear thinking'], focus: 'inventory analytics', proof: 'I built an Excel model that saved my team 5 hours a week.' }), t = plain(r.blocks);
  assert.match(t, /stock performance, saving the team 5 hours/); assert.match(t, /Served customers/); assert.doesNotMatch(t, /40|SQL/); assert.equal(r.used, 1); assert.ok(r.score > r.was); assert.match(r.proof, /5 hours/);
});
test('the score only judges what the role asks for, and says why it is not 100', async () => {
  const { review, roleText, addSkill, addPoint, addFact, places, reword } = await import('../site/tailoring.js'), ad = `About us\nWe use machine learning and run events.\nWhat you will do\n• Run hypothesis testing on customer data and share findings with senior leaders every week in person\n• Build financial models in Excel and explain your insights\nWhat we look for\n• Strong Excel and problem solving skills, plus a degree in Economics\n• Clear communication with a small team of analysts across the business\nBenefits\n• Social events and a pension`;
  assert.doesNotMatch(roleText(ad), /machine learning|pension/i); const d = fromText(CV2), j = job({ title: 'Analyst', company: 'Acme', skills: ['Excel', 'Machine learning', 'Events'] }), a = review(d.blocks, j, ad), sk = a.gaps.filter(g => g.kind === 'skill').map(g => g.skill); assert.ok(sk.includes('Statistics') && !sk.includes('Machine learning') && !sk.includes('Events') && !sk.includes('Economics'), sk.join()); assert.equal(a.gaps.find(g => g.skill === 'Statistics').theirs, 'hypothesis testing');
  let b = addSkill(d.blocks, 'Statistics'); assert.match(plain(b), /Python, Excel, Statistics|French, Python, Excel, Statistics/); assert.ok(review(b, j, ad).score > a.score); const p = places(b).find(x => /Acme Shop/.test(x.name)); b = addPoint(b, p.id, 'explained our results to the owner', 'Problem solving', 'N1'); assert.match(plain(b), /• Problem solving: Explained our results to the owner/); assert.ok(b.findIndex(x => x.id === 'N1') < b.findIndex(x => /EDUCATION/.test(textOf(x))));
  b = addFact(b, b.find(x => /Served/.test(textOf(x))).id, '60 a day'); assert.match(plain(b), /every day, 60 a day/); assert.equal(reword(b, [{ id: 'N1', text: 'Problem solving: Explained our insights to the owner and 9 staff' }]).n, 0); assert.equal(reword(b, [{ id: 'N1', text: 'Problem solving: Explained our insights to the owner' }]).n, 1);
  const all = review(d.blocks, j, ad); assert.ok(Math.abs(all.score + all.gaps.reduce((n, g) => n + g.pts, 0) - 100) < 1.5, 'the points on offer add up to 100');
});
test('contact details never reach the AI', () => { const s = JSON.stringify(linesFor(fromText(CV2 + '\n\nPROJECTS\n• Sam Taylor ran this, sam@example.com 07123 456789'), 'Sam Taylor')); assert.doesNotMatch(s, /sam@|07123|Sam Taylor/i); assert.match(buildPrompt({ title: 'A', company: 'B', advert: 'x', lines: [{ id: 'L1', text: 'y', edit: true }] }).user, /\[EDIT L1\] y/); assert.equal(readAnswer('Sure! {"lines":[{"id":"L1","text":"z"}],}').lines[0].text, 'z'); assert.equal(tidyLine('Spearheaded a project — on time'), 'Led a project, on time'); });
test('the Word file is a valid zip with the CV inside', async () => { const d = fromText(CV2.replace('Acme Shop', 'A & B <c>')), b = Buffer.from(await (await toWord(d, d.blocks, null)).arrayBuffer()); assert.equal(b.readUInt32LE(0), 0x04034b50); assert.ok(b.includes('A &amp; B &lt;c&gt;')); assert.equal(b.readUInt32LE(b.length - 22), 0x06054b50); });
test('studies are read from the CV', async () => { const { studiesFrom } = await import('../site/match.js'); assert.deepEqual(studiesFrom('EDUCATION\nCity, University of London, International Political Economy BSc, 1st class predicted  Sep 2024 – Present', new Date('2026-12-23')), { university: 'City, University of London', course: 'International Political Economy', year: 'final-year', grade: '1st' }); });
test('A-level and job dates are not mistaken for degree dates', async () => { const { studiesFrom } = await import('../site/match.js'); for (const more of ['• Lead Consultant: Selected from cohort\nThe John Fisher School, A-levels: History Sep 2022 – Aug 2024', 'EXPERIENCE\nIntern, Acme Jul 2026 – Sep 2026']) assert.equal(studiesFrom(`EDUCATION\nCity, University of London, International Political Economy BSc, 1st class predicted Sep 2024 – Present\n${more}`, new Date('2026-12-23')).year, 'final-year'); assert.equal(studiesFrom('EDUCATION\nUniversity of Leeds, BA History 2021 – 2024', new Date('2026-12-23')).year, 'recent graduate'); });
test('filler is never called a keyword, and a new point goes where it fits', async () => {
  const { review, bestPlaces, addPoint, setLine, linesFor } = await import('../site/tailoring.js'), ad = `The role\nYou'll always stay calm and confident with every customer, and genuinely learn about probate.\nYou will help customers with probate, estates and complaints, and build your career.\nYou will explain estates to customers clearly, resolve complaints and learn the regulation behind probate and estates every day in a friendly team.`, d = fromText(CV2), w = review(d.blocks, job({ title: 'Adviser', company: 'Acme', skills: [] }), ad).gaps.find(g => g.kind === 'words').words;
  assert.ok(w.includes('probate'), w.join()); for (const x of ["you'll", 'always', 'stay', 'calm', 'confident', 'genuinely', 'learn', 'career']) assert.ok(!w.includes(x), x);
  const P = bestPlaces(d.blocks, 'served customers in the shop'); assert.match(P[0].name, /Shop/); assert.equal(bestPlaces(d.blocks, 'served customers in the shop', P.at(-1).id)[0].id, P.at(-1).id); assert.match(plain(addPoint(d.blocks, P[0].id, 'Service: Helped 9 people')), /Service: Helped 9 people/); assert.ok(linesFor(d).some(l => l.place && !l.edit)); assert.ok(setLine(d.blocks, d.blocks.find(b => b.bullet).id, 'A new line of text').some(b => textOf(b) === 'A new line of text' && b.changed));
});
test('the Cloudflare Worker answers only its own site', async () => {
  const w = (await import('../worker/cv-writer.js')).default, call = (o, body, env) => w.fetch(new Request('https://w.dev/', { method: 'POST', headers: { origin: o }, body: JSON.stringify(body) }), env), ok = { title: 'A', company: 'B', advert: 'x', lines: [{ id: 'L1', text: 'Did a thing', edit: true }] }, env = { AI: { run: async (m, i) => { assert.match(i.messages[0].content, /senior recruiter who hires for the role of A at B/); return { choices: [{ message: { content: '{"lines":[]}' } }] }; } } };
  assert.equal((await call('https://evil.com', ok, env)).status, 403); const r = await call('https://zsk100.github.io', ok, env); assert.equal(r.status, 200); assert.equal((await r.json()).text, '{"lines":[]}'); assert.equal((await call('https://zsk100.github.io', ok, { AI: { run: async () => { throw new Error('4006: you have used up your daily free allocation of neurons'); } } })).status, 429);
});
test('the tracker says what is next', async () => {
  const { comingUp, calendar, skillGaps } = await import('../site/tracker.js'), today = '2027-01-10', base = { note: '', company: 'A', title: 'Analyst', url: '' };
  const up = comingUp({ today, saved: [{ id: 's', company: 'S', title: 'x', closing: '2027-01-12' }], track: { a: { ...base, stage: 'interview', on: '2027-01-01', date: '2027-01-11' }, b: { ...base, stage: 'applied', on: '2027-01-02', date: '' }, c: { ...base, stage: 'no', on: '2027-01-01', date: '2027-01-11' }, d: { ...base, stage: 'applied', on: '2027-01-01', date: '', chased: today } } });
  assert.deepEqual(up.map(u => [u.id, u.kind]), [['b', 'chase'], ['a', 'interview'], ['s', 'apply']]);
  const { upgradeTrack, statusName } = await import('../site/tracker.js'); assert.equal(statusName(upgradeTrack({ stage: 'no' })), 'Unsuccessful'); assert.equal(statusName(upgradeTrack({ stage: 'test' })), 'Online assessment'); assert.deepEqual(comingUp({ today, track: { a: { ...base, stage: 'video', outcome: 'no', on: today, date: '2027-01-11' } } }), []);
  assert.match(calendar({ ...base, stage: 'interview', date: '2027-01-31' }, 'a'), /DTSTART;VALUE=DATE:20270131\r\nDTEND;VALUE=DATE:20270201/);
  assert.deepEqual(skillGaps([{ skills: ['SQL', 'Excel'] }, { skills: ['SQL', 'Sales'] }], new Set(['Excel']), new Set(['SQL', 'Excel'])), [{ skill: 'SQL', count: 2, of: 2 }]);
});
test('follow-ups and LinkedIn notes only claim what happened', async () => {
  const { writeFollowUp, writeNote } = await import('../site/email.js'), j = { title: 'Graduate Analyst', company: 'Acme', places: ['London'] }, f = { name: 'Sam Taylor', university: 'City', course: 'Economics', year: 'final-year' };
  assert.match(writeFollowUp({ ...f, wrote: true }, j).body, /I wrote to you recently/); assert.match(writeFollowUp({ ...f, applied: true }, j).body, /I applied for the Graduate Analyst role/);
  assert.match(writeFollowUp({ ...f, wrote: true }, j).subject, /^Re: /); assert.ok(writeNote(f, j).body.length <= 200); assert.ok(!/I’ve applied/.test(writeNote(f, j).body)); assert.ok(writeNote({ ...f, contact: 'Alexandra' }, { ...j, title: 'Graduate Content and Audience Strategist for Technology and Industry Research Programmes' }).body.length <= 300);
});
test('key points are short and use only the advert’s own lines', async () => {
  const { keyPoints, shorten } = await import('../site/points.js');
  const k = keyPoints('About us\nWe are big.\n\nWhat you’ll do\n• Build models in Excel\n• Write client reports\n\nWhat we’re looking for\n• 2+ years is not needed\n• A 2:1 degree in any subject\n\nBenefits\n• Free lunch\n\nWe are an equal opportunities employer');
  assert.deepEqual(k, { tasks: ['Build models in Excel', 'Write client reports'], asks: ['2+ years is not needed', 'A 2:1 degree in any subject'] });
  assert.ok(shorten('word '.repeat(80)).length <= 117); assert.deepEqual(keyPoints(''), { tasks: [], asks: [] });
});

test('real answers from the AI writer lift the score and never add anything untrue', async () => {
  const F = JSON.parse(await fs.readFile(new URL('./ai-answers.json', import.meta.url), 'utf8')); let up = 0;
  for (const x of F.jobs) {
    const d = fromText(F.cv), ans = { ...x.answer, lines: [...x.answer.lines, ...(x.second || [])] }, t = tailor(d, x.job, x.advert, ans), text = plain(t.blocks);
    assert.ok(t.used >= 5, `${x.job.company} used ${t.used}`); assert.ok(t.score >= t.was, x.job.company); up += t.score - t.was;
    for (const n of ['2,?000', '700', '10m', '250k', '5 ']) assert.match(text, new RegExp(n)); assert.match(text, /Database Management: /); assert.doesNotMatch(text, /[\u2010\u2011\u202f—]|acted as|lending|boutique/i); assert.ok((text.match(/problem.solving/gi) || []).length < 2);
    assert.ok(t.proof.length > 40); assert.doesNotMatch(t.proof, /lending|boutique|cost-saving|client-focused/i);
  }
  assert.ok(up > 25, `total ${up}`); const m = F.jobs.find(x => x.job.company === 'Fane'), t = tailor(fromText(F.cv), m.job, m.advert, { lines: F.madeUp }); assert.doesNotMatch(plain(t.blocks), /marketing|audience/i);
});

test('a long answer is summed up into one CV point, never pasted in', async () => {
  const { sumUp, tidyNote, noteLines, noteAsk } = await import('../site/tailoring.js'), brief = 'Project Brief\nArt Explora’s Mobile Museum relies on three-phase power when touring. We would like to develop a strategy for working with local councils and other stakeholders to improve access to clean, reliable energy for mobile cultural initiatives. Your task is to design a compelling proposal or strategy to encourage local councils to support sustainable mobile exhibitions. This can include infrastructure (like power connections), policy incentives, or partnerships. Consider the environmental, social, and cultural benefits. we got a very high grade and took varoius facotrs into accouint. anyways only mention this is its useful but im not too sure';
  const cafe = 'so basically i worked at my uncles cafe for like 2 summers and i was on the till but we were throwing loads of food away every night so i started writing down what was left over in a spreadsheet and after 6 weeks showed him that the pastries on mondays and tuesdays were the problem, we cut the order by 30% and it saved about £80 a week. also trained 2 new people';
  assert.match(sumUp('Project: Designed a stakeholder strategy for local councils to provide clean, reliable energy to Art Explora’s mobile museum, securing high academic grade by integrating policy incentives and sustainability benefits.', brief).text, /^Project: Designed/);
  assert.match(sumUp('Analysed weekly café food waste in a spreadsheet, identified excess pastry orders on Mondays and Tuesdays, reduced orders by 30% saving £80 per week and trained two new staff.', cafe).text, /30% saving £80/);
  assert.match(sumUp('Managed a review of food waste in a spreadsheet, cutting the pastry order by 30% and saving £80 a week', cafe).text, /^Worked on a review/);
  for (const [bad, why] of [['Cut food waste at the cafe by 45%, saving £80 a week', 'new number'], ['Used Python to track food waste and cut the pastry order by 30%', 'new skill'], ['Tracked food waste for Costa and cut the pastry order by 30%', 'new name'], [brief.slice(14, 300), 'copied']]) assert.equal(sumUp(bad, bad.length > 200 ? brief : cafe).why, why, bad);
  assert.equal(sumUp('Presented research findings to a panel of four stakeholders, for wider use within the organisation.', 'i presented our findings to a panel of four').text, ''); assert.ok(sumUp('Presenting: Presented project findings to a panel of four', 'i presented our findings to a panel of four').text);
  assert.match(sumUp('Funding bid: secured £600 from university union and coordinated consulting‑firm stakeholder engagement, arranging three speaker sessions that attracted 80 attendees, up from 45 the previous year.', 'for my society we had basically no money so i wrote a funding bid to the union and got 600 pounds, then i emailed loads of people at consulting firms and got 3 of them to come speak, about 80 people came to the biggest one which was more than the year before (think it was 45 ish)').text, /£600.*80/);
  assert.equal(tidyNote(brief), ''); assert.equal(tidyNote(cafe), ''); assert.equal(tidyNote('i presented our findings to a panel of four.'), 'Presented our findings to a panel of four'); assert.ok(noteLines(brief.repeat(4)).every(l => l.text.length <= 700)); assert.ok(noteAsk('A very long company name that goes on and on forever', 'Attention to detail and more', true).length <= 400);
  const d = fromText('SAM\nsam@example.com\nSKILLS\n• Technical: Excel, Tableau, PowerPoint\n• Interests: Tennis, boxing, stock market investing, chess'), id = d.blocks.findLast(b => b.bullet).id; assert.match(plain(tailor(d, J, ADVERT, { lines: [{ id, text: 'Chess, tennis, boxing, stock market investing' }] }).blocks), /Interests: Chess, tennis/);
});

test('a plain-English request is understood, not written on the CV', async () => {
  const { intentOf, targetOf, dropItem, places } = await import('../site/tailoring.js'), G = 'Problem solving';
  for (const [t, want] of [['just add problem solving to my skills section', 'skill'], ['add it to skills section', 'skill'], ['add it', 'skill'], ['nah leave this one', 'none'], ['make the park avenue one shorter and mention problem solving', 'edit'], ['add it to the google hackathon one, i had to solve how to keep api costs down', 'edit'], ['remove linkedin from my skills', 'remove'], ['can you mention i organised a charity run', 'ask'], ['i fixed the booking system at my society when it crashed', 'point'], ['Added a new feature to the society website that doubled sign ups', 'point'], ['Used my excel skills to build a model in my internship', 'point']]) assert.equal(intentOf(t, G).do, want, t);
  assert.deepEqual(intentOf('add it to skills section', G).names, [G]); assert.deepEqual(intentOf('put python and tableau in my skills').names, ['Python', 'Tableau']);
  const d = fromText('SAM\nsam@example.com\nEXPERIENCE\nData Internship, Deloitte Aug 2025\n• Dashboard Creation: Built a Tableau dashboard\n• Risk Analysis: Ran outlier detection\nLEADERSHIP\n• President: Ran the society\nSKILLS\n• Technical: Excel, LinkedIn, Tableau.');
  assert.match(textOf(targetOf(d.blocks, 'make the deloitte dashboard one shorter')), /^Dashboard/); assert.equal(targetOf(d.blocks, 'make the spaceship one shorter'), null); assert.equal(dropItem(d.blocks, 'linkedin').text, 'Technical: Excel, Tableau.'); assert.ok(places(d.blocks).some(p => p.name === 'LEADERSHIP'));
});
test('a rewrite cannot change who led, who was picked, or water the line down', () => {
  const old = "Selected from university cohort to lead a team designing and facilitating 'Market Diplomacy' - a business strategy, ethics and AI risk simulation";
  assert.equal(problem('Selected a team designing and facilitating a business strategy simulation on market diplomacy, incorporating ethics and AI risk considerations', old, old), 'lost an achievement');
  assert.equal(problem('Prepared weekly reports and outreach to clients for them', 'Led outreach to clients and prepared weekly reports for them', 'x'), 'lost the lead');
  assert.equal(problem('Interpreted £10m of revenue data in Excel, checking revenue patterns and cost drivers', 'Interpreted £10m of revenue data in Excel, identifying revenue patterns and cost drivers', 'Excel'), 'vaguer than before');
});

test('an account keeps everything from both devices, and the newer CV wins', async () => {
  const { pack, unpack, join, explain, hasAccounts } = await import('../site/account.js'); assert.equal(hasAccounts, false);
  const big = { profile: { cv: 'Zoë £10m – “quote” '.repeat(4000) }, saved: { a: 1 } }, z = await pack(big); assert.ok(z.length < 20000); assert.deepEqual(await unpack(z), big);
  const here = { saved: { a: '2026-12-01' }, track: { a: { stage: 'applied' } }, cvs: { a: { v: 6 } }, doc: { kind: 'pdf' }, cvAt: 5, profile: { cv: 'new', file: 'new.pdf' }, mine: {} }, there = { saved: { b: '2026-12-02' }, track: {}, cvs: { b: { v: 6 } }, doc: { kind: 'docx' }, cvAt: 9, profile: { cv: 'newest', file: 'n.docx', maths: '7' }, mine: { year: 'final' } };
  let r = join(here, there); assert.deepEqual(Object.keys(r.out.saved).sort(), ['a', 'b']); assert.equal(r.out.profile.cv, 'newest'); assert.equal(r.newer, false); assert.deepEqual(Object.keys(r.out.cvs), ['b']); assert.equal(r.out.mine.year, 'final');
  r = join({ ...here, cvAt: 12 }, there); assert.equal(r.out.profile.cv, 'new'); assert.equal(r.out.profile.maths, '7'); assert.deepEqual(Object.keys(r.out.cvs), ['a']); assert.equal(join(here, null).out, here); assert.equal(join({ saved: {}, profile: {} }, there).out.profile.file, 'n.docx');
  assert.match(explain({ code: 'INVALID_LOGIN_CREDENTIALS' }), /don’t match/); assert.match(explain({ code: 'what' }), /try again/);
});
