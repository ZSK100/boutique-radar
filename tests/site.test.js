import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs/promises';
await fs.copyFile(new URL('../shared/vocab.js', import.meta.url), new URL('../site/vocab.js', import.meta.url));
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
test('contact details are lifted from the top of a CV', () => assert.deepEqual(detailsFrom(ECON), { email: 'sam@example.com', phone: '07123 456789', linkedin: 'linkedin.com/in/sam-taylor', name: 'Sam Taylor' }));
test('emails never invent a detail', () => {
  const m = writeEmail({}, { company: 'Acme', title: 'Analyst', places: ['London'] }); assert.match(m.body, /\[your name\]/); assert.match(m.body, /\[your university\]/); assert.match(m.body, /^Dear hiring team,/); assert.equal(missing({}).length, 4);
  const full = { name: 'Sam', university: 'City', course: 'Economics', year: 'final-year', style: 'deal', hook: 'the sale of X.', focus: 'media', grade: '2:1' }, t = writeEmail(full, { company: 'Acme Partners', title: 'Analyst', places: ['London'] }).body;
  assert.ok(!/[[\]]|undefined|\.\./.test(t), t); assert.match(t, /Acme Partners’ focus on media/); assert.match(t, /I am a final-year Economics student at City, on track for a 2:1\./);
  assert.match(writeEmail({ ...full, year: 'recent graduate', grade: '1st', style: 'post' }, null).body, /recently graduated in Economics from City, with a first\./); assert.ok(mailLinks('a@b.co', { subject: 'A & B', body: 'x\ny' }).gmail.includes('A%20%26%20B'));
});
