import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs/promises'; import os from 'node:os'; import path from 'node:path';
import { parsers } from '../backend/sources.js'; import { gradFit, ukPlaces, yearsNeeded, sectorOf, saysClosed, oneUniversity, whoFor } from '../backend/classify.js';
import { closingFrom, salaryFrom, minDegree, minUcas, minGcse, sponsorship, domainFrom, contactFrom, noContact, subjects } from '../backend/enrich.js';
import { dedupe } from '../backend/dedupe.js'; import { toText } from '../backend/text.js'; import { slugsFrom } from '../backend/discover.js'; import { stillOpen } from '../backend/verify.js'; import { HttpError } from '../backend/http.js'; import { run, toCard, isLarger } from '../backend/update.js';

test('each platform feed is read into the same shape', () => {
  const gh = parsers.greenhouse({ jobs: [{ id: 1, title: 'Graduate Analyst', company_name: 'DRW ', location: { name: 'London' }, content: '&lt;p&gt;Hi &amp;amp; bye&lt;/p&gt;', absolute_url: 'https://job-boards.greenhouse.io/a/jobs/1', first_published: '2026-11-03T16:13:56-05:00', application_deadline: null, departments: [{ name: 'Campus' }] }] }, 'drweng')[0];
  assert.equal(gh.company, 'DRW'); assert.equal(toText(gh.html), 'Hi & bye'); assert.equal(gh.department, 'Campus');
  const lv = parsers.lever([{ id: 'x', text: 'Graduate', country: 'GB', categories: { location: 'London', allLocations: ['London', 'Leeds'], commitment: 'Full-time' }, description: '<p>A</p>', lists: [{ text: 'Do', content: '<li>B</li>' }], hostedUrl: 'https://jobs.lever.co/a/x', applyUrl: 'https://jobs.lever.co/a/x/apply', createdAt: 1786469891368, salaryRange: { min: 30000, max: 35000, currency: 'GBP', interval: 'per-year-salary' } }], 'a')[0];
  assert.deepEqual(lv.locations, ['London', 'Leeds']); assert.deepEqual(lv.salary, { min: 30000, max: 35000, period: 'year' }); assert.match(toText(lv.html), /Do\n• B/);
  const as = parsers.ashby({ jobs: [{ id: 'i', title: 'T', location: 'Chatham', isListed: true, address: { postalAddress: { addressCountry: 'United Kingdom' } }, jobUrl: 'https://j', compensation: { summaryComponents: [{ compensationType: 'Salary', interval: '1 YEAR', currencyCode: 'GBP', minValue: 28000, maxValue: 30000 }] } }, { id: 'h', isListed: false }] }, 'zable');
  assert.equal(as.length, 1); assert.equal(as[0].salary.max, 30000); assert.equal(as[0].company, 'Zable');
  const wk = parsers.workable({ name: 'Grayce', jobs: [{ title: 'G', shortcode: 'S', url: 'https://w', published_on: '2026-09-28', country: 'United Kingdom', city: 'Manchester', locations: [{ city: 'Manchester', country: 'United Kingdom', hidden: false }, { city: 'Secret', country: 'United Kingdom', hidden: true }] }] }, 'grayce')[0];
  assert.deepEqual(wk.locations, ['Manchester, United Kingdom']);
  const tt = parsers.teamtailor('<rss><channel><title>TEAM LEWIS</title><item><title>PR &amp; Social Intern</title><description><![CDATA[<p>Hello</p>]]></description><pubDate>Fri, 04 Dec 2026 06:33:02 +0000</pubDate><link>https://t.teamtailor.com/jobs/1</link><remoteStatus>hybrid</remoteStatus><guid>g1</guid><tt:locations><tt:location><tt:name></tt:name><tt:city>London</tt:city><tt:country>United Kingdom</tt:country></tt:location></tt:locations><tt:department>PR</tt:department></item></channel></rss>', 't')[0];
  assert.equal(tt.title, 'PR & Social Intern'); assert.deepEqual(tt.locations, ['London, United Kingdom']); assert.equal(toText(tt.html), 'Hello'); assert.equal(tt.company, 'TEAM LEWIS');
  const rc = parsers.recruitee({ offers: [{ id: 2, title: 'B', status: 'published', company_name: 'Argon & Co', city: 'London', country: 'United Kingdom', country_code: 'GB', published_at: '2026-11-25 08:38:20 UTC', close_at: null, careers_url: 'https://r', salary: { min: '25000', max: '30000', period: 'year', currency: 'GBP' } }] }, 'a')[0];
  assert.equal(rc.salary.min, 25000); assert.equal(new Date(rc.posted).toISOString(), '2026-11-25T08:38:20.000Z'); assert.equal(rc.closing, null);
  const pp = parsers.pinpoint({ data: [{ id: '4', title: 'Audit Trainee', url: 'https://p', deadline_at: '2027-01-04T23:59:59+00:00', compensation_visible: false, compensation_minimum: 1, description: '<p>x</p>', location: { city: 'Liverpool', province: 'England' }, job: { department: { name: 'Early Careers' } }, workplace_type: 'onsite' }] }, 'djh')[0];
  assert.equal(pp.closing, '2027-01-04T23:59:59+00:00'); assert.equal(pp.salary, null); assert.deepEqual(pp.locations, ['Liverpool, England']);
  for (const p of Object.values(parsers)) for (const junk of [null, {}, '', []]) assert.deepEqual(p(junk, 'x'), []);
});
test('UK places are kept and lookalikes abroad are not', () => {
  assert.deepEqual(ukPlaces(['London, United Kingdom', 'Manchester']), ['London', 'Manchester']); assert.deepEqual(ukPlaces(['Cardiff, London or Remote (UK)']), ['London', 'Cardiff', 'Remote (UK)']);
  for (const x of ['London, Ontario', 'Cambridge, MA', 'Birmingham, AL', 'New York', 'Newport Beach, California', 'Dublin, Ireland', 'Remote', 'Perth, Australia', 'Manchester, NH', 'New England']) assert.deepEqual(ukPlaces([x]), [], x);
  assert.deepEqual(ukPlaces(['Cambridge'], 'US'), []); assert.deepEqual(ukPlaces(['Belfast, Northern Ireland']), ['Belfast']); assert.deepEqual(ukPlaces(['Malpas'], 'GB'), ['Malpas']); assert.deepEqual(ukPlaces(['United Kingdom']), ['UK-wide']);
});
test('only roles a new graduate can get are kept', () => {
  const ok = (title, text = '', x = {}) => gradFit({ title, text, ...x }).ok;
  for (const t of ['Graduate Analyst', 'Junior Designer', 'Trainee Paralegal', 'Entry-Level Consultant', 'Off-Cycle Internship', 'Graduate Engineer II Programme', '2027 Graduate Programme', 'Graduate Recruitment Consultant', 'Trainee Lettings Manager']) assert.ok(ok(t), t);
  for (const t of ['Senior Analyst', 'Head of Sales', 'Graduate Recruitment Manager', 'Degree Apprenticeship', 'Industrial Placement', 'Internal Auditor', 'International Sales Director', 'Junior Doctor Lead', 'Executive Assistant', 'Staff Software Engineer', 'Talent Pool']) assert.ok(!ok(t), t);
  assert.ok(!ok('Analyst', 'A busy role.')); assert.ok(ok('Analyst', 'Ideal for recent graduates. Full training provided.')); assert.ok(!ok('Analyst', 'Recent graduates welcome. You need 3+ years of experience in credit.'));
  assert.ok(!ok('Junior Developer', 'Minimum of 4 years experience with Java')); assert.ok(ok('Junior Developer', '0-2 years of experience')); assert.ok(ok('Associate', 'Up to 1 year of experience. Launch your career here.'));
  assert.ok(!ok('Summer Internship', 'Open to penultimate-year students only')); assert.ok(ok('Internship', 'Open to penultimate-year students and recent graduates'));
});
test('years of experience ignore what the firm says about itself', () => {
  assert.equal(yearsNeeded('We have over 30 years of experience. Our team has 12 years of experience.'), 0); assert.equal(yearsNeeded('You will have at least three years of experience'), 3); assert.equal(yearsNeeded('2-4 years experience in marketing'), 2); assert.equal(yearsNeeded('A two-year programme over 2 years'), 0);
});
test('closing dates come only from the advert', () => {
  assert.equal(closingFrom('Closing Date: 31st January 2027'), '2027-01-31'); assert.equal(closingFrom('Application deadline: January 4, 2027'), '2027-01-04'); assert.equal(closingFrom('applications close on Sunday 10/01/2027'), '2027-01-10');
  assert.equal(closingFrom('Application window closes: Monday 19th October, 12pm', '2026-09-01'), '2026-10-19'); assert.equal(closingFrom('Apply by 8 January', '2026-12-01'), '2027-01-08'); assert.equal(closingFrom('Start date: 1 September 2027'), null); assert.equal(closingFrom('Closing date: 31 February 2027'), null);
});
test('pay is read from the advert and other money is ignored', () => {
  assert.deepEqual(salaryFrom('Graduate Analyst - £50,000 + Share Options', ''), { min: 50000, max: 50000, period: 'year' }); assert.deepEqual(salaryFrom('', 'Starting Salary: £26,300 - £28,900'), { min: 26300, max: 28900, period: 'year' }); assert.deepEqual(salaryFrom('', 'Salary £28-32k per annum'), { min: 28000, max: 32000, period: 'year' });
  assert.deepEqual(salaryFrom('', 'Pay: £13.25 per hour'), { min: 13.25, max: 13.25, period: 'hour' }); for (const x of ['We raised £40,000 last year', 'manages £25 million of assets', 'a £500 training budget', 'Competitive salary', 'referral bonus of £20,000 a year']) assert.equal(salaryFrom('', x), null, x);
});
test('grades, visas, subjects and contacts', () => {
  assert.equal(minDegree('minimum 2:1 classification'), '2:1'); assert.equal(minDegree('a 2.2 or above'), '2:2'); assert.equal(minDegree('a degree'), null); assert.equal(minDegree('a first-class or high 2:1 degree'), '2:1');
  assert.equal(minUcas('at least 120 UCAS points'), 120); assert.equal(minUcas('ABB at A-level'), 128); assert.equal(minUcas('CAD skills'), null); assert.equal(minGcse('GCSE maths and English at grade 6 or above'), 6); assert.equal(minGcse('good written English'), null);
  assert.equal(sponsorship('We are unable to offer visa sponsorship'), 'no'); assert.equal(sponsorship('without requiring visa sponsorship'), 'no'); assert.equal(sponsorship('Visa sponsorship is available'), 'yes'); assert.equal(sponsorship('Join us'), null);
  assert.deepEqual(subjects('A degree in Economics or Mathematics.'), ['Economics', 'Mathematics']); assert.deepEqual(subjects('A degree in any discipline, e.g. law.'), []);
  assert.deepEqual(contactFrom('Send your CV to jobs@smallfirm.co.uk.'), { email: 'jobs@smallfirm.co.uk' }); assert.equal(contactFrom('Privacy: privacy@firm.com'), null); assert.ok(noContact('Do not contact the company directly'));
});
test('a logo domain must match the firm', () => {
  assert.equal(domainFrom('<a href="https://www.linkedin.com/x">x</a><a href="https://www.acme-partners.co.uk/team">y</a>', 'Acme Partners Ltd', 'acmepartners'), 'acme-partners.co.uk'); assert.equal(domainFrom('<a href="https://otherfirm.com">x</a>', 'Acme', 'acme'), null);
  assert.equal(sectorOf({ title: 'Assistant Ecologist' }), 'Environment & energy'); assert.equal(sectorOf({ title: 'Audit Trainee' }), 'Accounting & tax'); assert.equal(sectorOf({ title: 'Junior Software Engineer' }), 'Technology & data');
});
test('duplicates collapse to one card', () => {
  const j = (o) => ({ company: 'Acme Ltd', title: 'Graduate Analyst', places: ['London'], url: 'https://a/1', text: 'Same words here', ...o });
  assert.equal(dedupe([j(), j({ company: 'ACME', url: 'https://b/2', snippet: true })]).length, 1);
  const m = dedupe([j({ title: 'Graduate Analyst - London' }), j({ title: 'Graduate Analyst (Leeds)', places: ['Leeds'], url: 'https://a/2' })]); assert.equal(m.length, 1); assert.deepEqual(m[0].places.sort(), ['Leeds', 'London']);
  assert.equal(dedupe([j(), j({ title: 'Graduate Engineer', url: 'https://a/3' })]).length, 2); assert.equal(dedupe([j({ salary: null }), j({ salary: { min: 1, max: 1, period: 'year' }, url: 'https://c' })])[0].salary.min, 1);
});
test('employer names are found in crawl results', () => {
  assert.deepEqual(slugsFrom('{"url":"https://acme.teamtailor.com/jobs/1"}\n{"url":"https://www.teamtailor.com/"}\nnot json\n{"url":"https://acme.teamtailor.com/jobs/2"}', /^https?:\/\/([a-z0-9-]+)\.teamtailor\.com/i), ['acme']);
});
test('closed adverts are caught', async () => {
  const j = { url: 'https://x.com/jobs/12345', checked: '2026-12-20', closing: null }, page = (html, url = j.url) => async () => ({ url, text: async () => html });
  assert.equal((await stillOpen(j, '2026-12-21', page('<h1>Analyst</h1>'))).open, true); assert.equal((await stillOpen(j, '2026-12-21', page('<h2>This position is no longer active</h2>'))).open, false); assert.equal((await stillOpen(j, '2026-12-21', page('home', 'https://x.com/'))).open, false);
  assert.equal((await stillOpen({ ...j, closing: '2026-12-20' }, '2026-12-21', page('x'))).open, false); assert.equal((await stillOpen(j, '2026-12-21', async () => { throw new HttpError(404, 'x'); })).open, false);
  const down = async () => { throw new Error('offline'); }; assert.equal((await stillOpen(j, '2026-12-22', down)).open, true); assert.equal((await stillOpen(j, '2026-12-29', down)).open, false);
});
const make = async (boards) => { const root = await fs.mkdtemp(path.join(os.tmpdir(), 'br-')); await fs.mkdir(path.join(root, 'data')); await fs.mkdir(path.join(root, 'site/data'), { recursive: true }); await fs.writeFile(path.join(root, 'data/boards.json'), JSON.stringify(boards)); return root; };
const advert = (o = {}) => ({ sourceId: '1', company: 'Acme', title: 'Graduate Analyst', locations: ['London'], html: '<p>You will help clients. A 2:1 degree. Salary: £30,000 a year.</p>', url: 'https://acme.com/1', applyUrl: 'javascript:alert(1)', ...o });
const quiet = { log() {}, env: {}, logos: async () => null };
test('a full daily run: publishes, discovers, remembers, removes', async () => {
  const root = await make([{ ats: 'ashby', slug: 'acme' }]); let day = 1;
  const fetcher = async b => b.slug === 'acme' ? (day === 1 ? [advert(), advert({ sourceId: '2', title: 'Senior Analyst' }), advert({ sourceId: '3', title: 'Graduate Chemist', url: 'https://acme.com/3' })] : [advert({ sourceId: '3', title: 'Graduate Chemist', url: 'https://acme.com/3' })]) : b.slug === 'tiny' ? [advert({ company: 'Tiny Co', url: 'https://tiny.com/9' })] : b.slug === 'us' ? [advert({ locations: ['Boston'] })] : Promise.reject(new HttpError(404, 'x'));
  const opts = { root, fetcher, minutes: 1, finder: async () => [{ ats: 'lever', slug: 'tiny' }, { ats: 'lever', slug: 'us' }, { ats: 'greenhouse', slug: 'gone' }], ...quiet };
  const a = await run(opts); assert.deepEqual(a.jobs.map(j => j.title).sort(), ['Graduate Analyst', 'Graduate Analyst', 'Graduate Chemist']); assert.equal(a.jobs.every(j => j.applyUrl.startsWith('https://')), true); assert.equal(a.rejected['too senior'], 1);
  const boards = JSON.parse(await fs.readFile(path.join(root, 'data/boards.json'))); assert.deepEqual(boards.map(b => b.slug), ['acme', 'tiny']);
  day = 2; const b = await run(opts); assert.ok(!b.jobs.some(j => j.company === 'Acme' && j.title === 'Graduate Analyst'), 'a role taken down by the employer is gone the next day'); assert.equal(b.jobs.length, 2);
  const site = JSON.parse(await fs.readFile(path.join(root, 'site/data/jobs.json'))); assert.equal(site.jobs.length, 2); assert.equal('text' in site.jobs[0], false); assert.equal((await fs.readdir(path.join(root, 'site/data/d'))).length, 2);
});
test('a bad night never wipes the site', async () => {
  const root = await make(['a', 'b', 'c', 'd', 'e'].map(slug => ({ ats: 'lever', slug }))); await fs.writeFile(path.join(root, 'site/data/jobs.json'), '{"jobs":[{"id":"keep"}]}');
  await assert.rejects(run({ root, fetcher: async () => { throw new Error('offline'); }, minutes: 1, finder: async () => [], ...quiet }), /Keeping yesterday/); assert.match(await fs.readFile(path.join(root, 'site/data/jobs.json'), 'utf8'), /keep/);
});
test('expired and incomplete adverts never become cards', () => {
  assert.equal(toCard(advert({ closing: '2026-01-01' }), { source: 'pinpoint', today: '2026-12-21' }).rejected, 'closing date passed'); assert.ok(toCard(advert({ url: '' }), { source: 'x' }).rejected); assert.equal(toCard(advert(), { source: 'ashby', openings: 4 }).size, 'Boutique');
});

test('graduate roles, internships and spring weeks are told apart', () => {
  const kind = (title, text = '', x = {}) => gradFit({ title, text, ...x }).type;
  assert.equal(kind('Graduate Analyst'), 'Graduate role'); assert.equal(kind('Junior Designer'), 'Entry-level job'); assert.equal(kind('Off-Cycle Internship'), 'Internship');
  assert.equal(kind('Research Analysts - GRADUATES ONLY', 'We want graduates to join our team in London for a 12 week period from September.'), 'Internship'); assert.equal(kind('Graduate Consultant', 'Includes a 12 week training programme.'), 'Graduate role');
  for (const t of ['Spring Insight Week', '2027 Spring Insight Programme', 'First Year Insight Day', 'Women in Technology Spring Week 2027', 'Spring into Rede']) assert.equal(kind(t), 'Spring week', t);
  assert.equal(kind('Discover Capula - London', 'An exclusive Insight Day. First or second-year students graduating in 2029.'), 'Spring week'); assert.equal(gradFit({ title: 'Insight Programme Manager' }).ok, false); assert.notEqual(kind('Trading Summer Internship', 'Past insight day guests and first-year interns.'), 'Spring week');
});
test('internships say whether final-years can apply', () => {
  assert.equal(whoFor('You are in your final or penultimate year of study at university.', 'Internship'), 'final'); assert.equal(whoFor('Graduates / students in their final year of study.', 'Internship'), 'final'); assert.equal(whoFor('Open to recent graduates.', 'Internship'), 'graduates');
  assert.equal(whoFor('Open to all. You must not be in your final year.', 'Internship'), null); assert.equal(whoFor('Candidate for an undergraduate degree.', 'Internship'), null); assert.equal(whoFor('A student in your first year', 'Spring week'), 'first'); assert.equal(whoFor('final year', 'Graduate role'), null);
  assert.equal(gradFit({ title: 'Credit Analyst Intern', text: 'A university student in their penultimate year. Meet other recent grads over lunch.' }).ok, false);
});
test('adverts that say they are closed, or are for one university, are dropped', () => {
  for (const t of ['Please note that our application process for 2027 is now closed.', 'Applications are now closed.', 'This position has been filled.', 'We are not reviewing any further applications']) assert.ok(saysClosed(t), t);
  for (const t of ['This role will remain open until we have filled all positions, at which point we will close.', 'Open until the vacancy has been filled.', 'Applications close on 31 January.', 'Applications are open now.', 'We will let you know once the role is closed.']) assert.ok(!saysClosed(t), t);
  assert.ok(oneUniversity('THIS POSITION IS ONLY AVAILABLE TO BATH UNIVERSITY STUDENTS WHO HAVE THE LINK')); assert.ok(oneUniversity('It is only open to Bath University students.')); assert.ok(!oneUniversity('Only open to final-year students.')); assert.ok(!oneUniversity('Open to University students.'));
});
test('larger firms are recognised without catching small ones', () => {
  assert.ok(isLarger({ company: 'Hachette UK' })); assert.ok(isLarger({ company: 'X', size: 'Larger' })); assert.ok(isLarger({ company: 'EY' })); for (const c of ['Eyre & Co', 'Skyline Partners', 'DKR Design', 'Q5', 'Metaview', 'Shellworks']) assert.ok(!isLarger({ company: c, size: 'Boutique' }), c);
});
