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
test('American towns with British names stay out', async () => {
  const { ukPlaces, looksAmerican, titleAbroad } = await import('../backend/classify.js');
  for (const p of ['Cheshire, Connecticut', 'Norfolk, VA', 'Nashua, New Hampshire', 'Swansea, MA', 'Winchester, VA']) assert.deepEqual(ukPlaces([p]), [], p);
  for (const p of ['Norwich, Norfolk', 'Winchester, Hampshire', 'London, UK', 'Boston, Lincolnshire, UK']) assert.ok(ukPlaces([p]).length, p);
  assert.ok(looksAmerican(['Norfolk'], 'High school diploma. 401(k) and health insurance.')); assert.ok(!looksAmerican(['Norwich'], 'Pay is £25,000. 401(k) for US staff.'));
  assert.ok(titleAbroad('Trader Intern - Brussels')); assert.ok(!titleAbroad('Sales Associate - London'));
});
test('talent pools, past intakes and experienced roles stay out', () => {
  for (const title of ['Future Graduates - Data Pathway', 'Associate, Client Service (CV Drop)', 'Graduate Programme (2021 Intake)', 'PhD Research Intern']) assert.equal(gradFit({ title, text: 'Great for recent graduates.' }).ok, false, title);
  assert.equal(gradFit({ title: 'Account Executive', text: 'This is not an entry-level role. You have 5+ years of experience in sales.' }).ok, false);
});
test('the coding label follows what the advert says', async () => {
  const { codingNeed } = await import('../backend/coding.js'), c = (t, title = 'Graduate Analyst') => codingNeed(title, t);
  assert.deepEqual([c('Requirements\n• Strong Python and SQL skills').level, c('Requirements\n• Strong Python and SQL skills').langs], ['needed', ['Python', 'SQL']]);
  assert.equal(c('Requirements\n• Excel\n• Python would be a plus').level, 'helpful'); assert.equal(c('Nice to have\n• Experience with R or Python').level, 'helpful'); assert.deepEqual(c('Nice to have\n• Experience with R or Python').langs, ['Python', 'R']);
  assert.deepEqual(c('You must know RStudio.').langs, ['R']); assert.equal(c('You’ll learn SQL with full training.').level, 'used'); assert.equal(c('No coding experience is needed. We teach Python.').level, 'none');
  assert.equal(c('You will react to news, go to clients and work in R&D.'), null); assert.equal(codingNeed('Software Engineer Intern', 'Join the team.').level, 'needed');
  assert.equal(c('See LawCareers.Net for details'), null);
});
test('firm names lose the job-board wording', async () => { const { cleanName } = await import('../backend/update.js'); assert.equal(cleanName('Jump Trading Campus Recruiting'), 'Jump Trading'); assert.equal(cleanName('Acme - Private'), 'Acme'); assert.equal(cleanName('Career Matters'), 'Career Matters'); });

test('logos come from the firm behind the advert', async () => {
  const { fromBoard, addLogos, siteFor } = await import('../backend/logos.js');
  assert.deepEqual(fromBoard('{"name":"Quantum","publicWebsite":"https:\\u002F\\u002Fwww.quantum.media","x":1}', 'Quantum'), { domain: 'quantum.media', image: null });
  const lever = fromBoard('<img src="https://lever-client-logos.s3.us-west-2.amazonaws.com/a-1.png"><a href="https://www.irca.eu/en">Irca Group Home Page</a>', 'Ircagroup'); assert.equal(lever.domain, 'irca.eu'); assert.match(lever.image, /a-1\.png$/);
  assert.equal(siteFor('Office of Jane Smith MP'), 'parliament.uk'); assert.equal(fromBoard('<a href="https://www.greenhouse.com">x</a>', 'Acme').domain, null);
  const jobs = [{ company: 'Newco', url: 'https://jobs.ashbyhq.com/newco/1', logo: 'logos/n.png' }, { company: 'Newco', url: 'https://jobs.ashbyhq.com/newco/2' }, { company: 'Other', url: 'https://jobs.ashbyhq.com/other/1' }];
  await addLogos(jobs, '/nowhere', { logos: async d => (d === 'other.io' ? 'logos/other.io.png' : null), fetchPage: async () => '"publicWebsite":"https://other.io/"' }); assert.deepEqual(jobs.map(j => j.logo), ['logos/n.png', 'logos/n.png', 'logos/other.io.png']);
});

test('only addresses a firm publishes are used, and the right kind', async () => {
  const { contactsOn, valuesOn, readFirm, addFirms } = await import('../backend/firms.js');
  const page = '<h1>Careers</h1><p>Send your CV to <a href="mailto:Careers@acme.co.uk?subject=Hi">careers@acme.co.uk</a> or info@acme.co.uk. Sales: sales@acme.co.uk, jobs@other.com, privacy@acme.co.uk</p><div><h3>Jane Doe</h3><p>Head of Talent</p><a href="mailto:jane.doe@acme.co.uk">Email Jane</a></div><p>Bob Roe, Analyst bob.roe@acme.co.uk</p><script>x="hr@acme.co.uk"</script>';
  assert.deepEqual(contactsOn(page, 'acme.co.uk', true).map(c => [c.email, c.kind, c.name]), [['careers@acme.co.uk', 'hiring', undefined], ['info@acme.co.uk', 'office', undefined], ['jane.doe@acme.co.uk', 'person', 'Jane Doe']]); assert.equal(contactsOn(page, 'acme.co.uk', false).some(c => c.kind === 'person'), false);
  assert.match(valuesOn('<h2>Our values</h2><ul><li>Own the outcome</li><li>Be curious and kind</li></ul>'), /Own the outcome\. Be curious and kind/);
  const site = { 'https://www.acme.co.uk/': '<a href="/careers">Careers</a><a href="/private">Join us</a>', 'https://www.acme.co.uk/robots.txt': 'User-agent: *\nDisallow: /private', 'https://www.acme.co.uk/careers': page }, asked = [], f = async u => { asked.push(u); if (!site[u]) throw new Error('404'); return site[u]; };
  const r = await readFirm('acme.co.uk', { fetchPage: f, mx: async () => [1] }); assert.equal(r.contacts[0].email, 'jane.doe@acme.co.uk'); assert.equal(r.contacts[1].url, 'https://www.acme.co.uk/careers'); assert.ok(!asked.some(u => /private/.test(u))); assert.equal((await readFirm('acme.co.uk', { fetchPage: f, mx: async () => { throw new Error('no mail'); } })).contacts.filter(c => c.email).length, 0);
  const firms = await addFirms([{ company: 'Acme', url: 'https://j/1', logo: 'logos/acme.co.uk.png', contact: { email: 'grads@acme.co.uk.' } }], {}, { today: '2026-12-23', read: async d => (assert.equal(d, 'acme.co.uk'), r) }); assert.deepEqual(firms.Acme.contacts.map(c => c.email), ['jane.doe@acme.co.uk', 'grads@acme.co.uk', 'careers@acme.co.uk']);
});
test('profile pages, company LinkedIn, the company register and people added by hand', async () => {
  const { readFirm, companyNumber, companiesHouse, peopleFrom, addFirms } = await import('../backend/firms.js'), mx = async () => [1];
  const site = { 'https://www.acme.com/': '<a href="/our-team">Our team</a><a href="https://uk.linkedin.com/company/acme-group">in</a><footer>Acme Consulting Ltd. Registered in England and Wales, company number 09123456</footer>', 'https://www.acme.com/our-team': '<h1>Our team</h1><a href="/our-team/mark-lewis"><h4>Mark Lewis</h4><p>Chief Operating Officer</p></a><h4>Ana Cruz</h4><p>Analyst</p>', 'https://www.acme.com/our-team/mark-lewis': '<p>mark.lewis@acme.com or press@acme.com</p>' }, f = s => async u => { if (!s[u]) throw new Error('404'); return s[u]; };
  const a = await readFirm('acme.com', { fetchPage: f(site), mx }); assert.equal(a.contacts[0].email, 'mark.lewis@acme.com'); assert.equal(a.linkedin, 'https://www.linkedin.com/company/acme-group');
  assert.equal(companyNumber(site['https://www.acme.com/']), '09123456'); assert.equal(companyNumber('<p>Call 02071234567. Founded 2014.</p>'), '');
  const api = { 'https://api.company-information.service.gov.uk/company/09123456': { company_name: 'ACME CONSULTING LTD', company_status: 'active', accounts: { last_accounts: { type: 'micro-entity' } } }, 'https://api.company-information.service.gov.uk/company/09123456/officers?items_per_page=35': { items: [{ name: 'SHAH, Priya Anne', officer_role: 'director' }, { name: 'OLD, Person', officer_role: 'director', resigned_on: '2020-01-01' }, { name: 'SMITH, Jo', officer_role: 'secretary' }] } }, register = companiesHouse('k', async (u, o) => { assert.match(o.headers.authorization, /^Basic /); return api[u]; });
  const home = { 'https://www.acme.com/': site['https://www.acme.com/'] }, t = await readFirm('acme.com', { fetchPage: f(home), mx, register, name: 'Acme' }); assert.deepEqual(t.contacts.map(c => [c.name, c.role]), [['Priya Shah', 'Director']]); assert.equal((await readFirm('acme.com', { fetchPage: f(home), mx, register, name: 'Acme', growing: true })).contacts.length, 0); assert.equal((await readFirm('other.com', { fetchPage: async u => site['https://www.acme.com/'], mx, register, name: 'Other' })).contacts.length, 0);
  const P = peopleFrom('Company,Website,Name,Job title,Email,Their LinkedIn,Found on\nAcme,acme.com,"Shah, Priya",Head of People,PRIYA@acme.com,,https://acme.com/team\nBeta,beta.com,,,,,\nAcme,acme.com,Jo Lee,Partner,not an email,javascript:x,'); assert.equal(P.length, 2); assert.equal(P[0].email, 'priya@acme.com'); assert.ok(!P[1].email && !P[1].linkedin && !P[1].url);
  const r = await addFirms([{ company: 'Acme', url: 'https://j/1', domain: 'acme.com', title: 'Analyst' }], {}, { today: '2026-12-23', read: async () => ({ ok: true, contacts: [], values: '', linkedin: 'https://www.linkedin.com/company/acme' }), added: P }); assert.deepEqual(r.Acme.contacts.map(c => [c.name, c.why]), [['Shah, Priya', 'Works on hiring'], ['Jo Lee', 'Senior enough to say yes or pass you on']]); assert.equal(r.Acme.linkedin, 'https://www.linkedin.com/company/acme');
});
test('menus, headings, customers and board members are never shown as contacts', async () => {
  const { realPerson, decisionMakers } = await import('../backend/firms.js'), { boardsFrom } = await import('../backend/discover.js');
  for (const [n, r, c] of [['Investor Login', 'Our People', 'Marshall Wace'], ['Full Time', 'Regional Director - Enterprise', 'Conduct'], ['With Reachdesk', 'HR and People teams can', 'Reachdesk'], ['Employee Stories', 'Campus Recruiting', 'DV Trading'], ['DLA Piper', 'Senior Partner', 'Jigsaw'], ['Dentons US', 'Senior Partner', 'Jigsaw'], ['Top Talent', 'Head of News', 'Bisnow'], ['Flux Analysis', 'Finance operations', 'Stacks'], ['Recruitment Process', 'Recruitment Team', 'Q5'], ["Rothesay Foundation's Trustees", 'Our people', 'Rothesay'], ['David Attenborough', 'President Emeritus of The Wildlife Trusts', 'Ulster Wildlife'], ['Craig Bellamy', 'Head Coach', 'Genius Sports'], ['Mehdi Ghissassi', 'Head of Product, DeepMind', 'Taktile'], ['Tim Rehder', 'Partner, Earlybird', 'Upvest'], ['Peter Busby', 'Non-Executive Director', 'Grayce']]) assert.equal(realPerson(n, r, c), false, n);
  for (const [n, r, c] of [['Hannah Brunskill', 'COO & Counsel', 'Northridge'], ['Ignacio Gómez', 'Partner', 'Fide Partners'], ['Annie Cull', 'UK Recruitment Adviser', 'Q5'], ['Mark Price', 'Head of Talent, Learning and Development', 'X'], ['Kharl Manlutac', 'People Operations', 'X'], ['Martin Cavannagh', 'Head of Content, UK', 'Reedsy'], ['Dirk von Manikowsky', 'Partner', 'X'], ['Grace Hill', 'Partner, London', 'X'], ['Priya Shah', 'Head of People', 'X']]) assert.equal(realPerson(n, r, c), true, n);
  const lead = [['David Harding', 'Founder and Chief Executive'], ['Nick Saunders', 'Chief Operating Officer'], ['Ann Lee', 'Chief Risk Officer']].map(([name, role]) => ({ name, role })); assert.deepEqual(decisionMakers(lead, { company: 'Winton' }).map(p => p.name), ['Nick Saunders'], 'a page of leaders does not make a firm tiny');
  assert.deepEqual(boardsFrom('ats,slug,company_name\nteamtailor,acme,Acme\nbamboohr,beta,Beta\nworkable,gamma-co,"G, Co"'), [{ ats: 'teamtailor', slug: 'acme' }, { ats: 'workable', slug: 'gamma-co' }]);
});
test('a new company is read first, and running out of time never loses contacts', async () => {
  const { addFirms } = await import('../backend/firms.js'), jobs = ['Old Firm', 'New Firm'].map((c, i) => ({ company: c, url: `https://j/${i}`, domain: `${c[0]}firm.com`.toLowerCase(), title: 'Analyst' })), old = { 'Old Firm': { contacts: [{ name: 'Ann Lee', role: 'Partner', kind: 'person', url: 'https://x' }], values: '', checked: '2026-11-01', v: 3 } }, seen = [], read = async d => { seen.push(d); return { ok: true, contacts: [{ name: 'Jo May', role: 'Head of People', kind: 'person', url: 'https://y' }], values: '' }; };
  const r = await addFirms(jobs, old, { today: '2026-12-24', read }); assert.equal(seen[0], 'nfirm.com'); assert.equal(r['New Firm'].contacts[0].name, 'Jo May');
  const late = await addFirms(jobs, old, { today: '2026-12-24', read, limit: -1, added: [{ company: 'New Firm', name: 'Sam Roe', role: 'Partner' }] }); assert.equal(late['Old Firm'].contacts[0].name, 'Ann Lee'); assert.equal(late['New Firm'].contacts[0].name, 'Sam Roe');
});
test('decision makers come from the firm\'s own team page, and a chief executive only at a tiny firm', async () => {
  const { peopleOn, decisionMakers, readFirm, headcountOn, addFirms } = await import('../backend/firms.js'), card = (n, t, x = '') => `<div class="card"><img src="a.jpg"><h4>${n}</h4><p>${t}</p>${x}<p>${n.split(' ')[0]} joined in 2014 after ten years as a Director at Big Bank.</p><a href="/team/x">Find out more</a></div>`;
  const team = `<h1>Our team</h1><nav><a>Meet The Team</a></nav>${card('James Prebble', 'Chief Executive Officer &amp; Co-Founder', '<a href="mailto:james.prebble@acme.co.uk">Email</a><a href="https://www.linkedin.com/in/jamesprebble/">LinkedIn</a>')}${card('Ignacio Gómez', 'Partner')}${card('MARK LEWIS', 'Chief Operating Officer', '<a href="mailto:mark.lewis@acme.co.uk">Email</a>')}${card('Ana de la Cruz', 'Senior Consultant')}<ul><li>Priya Shah, Head of People</li></ul><blockquote>Great work.</blockquote><p>Kim Gauld-Clark</p><p>Consents Manager at Other Energy</p>`;
  const P = peopleOn(team, 'acme.com'); assert.deepEqual(P.map(p => [p.name, p.role, p.email, p.linkedin]), [['James Prebble', 'Chief Executive Officer & Co-Founder', 'james.prebble@acme.co.uk', 'https://www.linkedin.com/in/jamesprebble/'], ['Ignacio Gómez', 'Partner', undefined, undefined], ['Mark Lewis', 'Chief Operating Officer', 'mark.lewis@acme.co.uk', undefined], ['Ana de la Cruz', 'Senior Consultant', undefined, undefined], ['Priya Shah', 'Head of People', undefined, undefined]]);
  assert.deepEqual(decisionMakers(P, { size: 5 }).map(p => p.name), ['James Prebble', 'Priya Shah', 'Mark Lewis']); assert.deepEqual(decisionMakers(P, { size: 45 }).map(p => p.name), ['Priya Shah', 'Mark Lewis', 'Ignacio Gómez']); assert.ok(!decisionMakers(P, { growing: true }).some(p => /Prebble/.test(p.name)));
  assert.equal(headcountOn('<p>We are a team of over 60 consultants</p>'), 60); assert.equal(headcountOn('<p>Founded in 2014</p>'), 0); assert.deepEqual(peopleOn(card('Kim Clark', 'Director'), 'acme.com', false), []);
  const site = { 'https://www.acme.com/': '<a href="/our-team#top">Our team</a><a href="/join-our-team">Join our team</a><p>hello@acme.com</p>', 'https://www.acme.com/our-team': team }, f = async u => { if (!site[u]) throw new Error('404'); return site[u]; }, r = await readFirm('acme.com', { fetchPage: f, mx: async () => [1], growing: true });
  assert.deepEqual(r.contacts.map(c => [c.name, c.email, c.kind]), [['Priya Shah', undefined, 'person'], ['Mark Lewis', 'mark.lewis@acme.co.uk', 'person'].map(x => x), ['Ignacio Gómez', undefined, 'person'], [undefined, 'hello@acme.com', 'office']].filter(x => r.contacts.some(c => c.name === x[0]))); assert.equal(r.contacts[0].url, 'https://www.acme.com/our-team');
  const job = [{ company: 'Acme', url: 'https://j/1', domain: 'acme.com', title: 'Analyst' }], known = { Acme: { checked: '2026-12-20', contacts: [{ name: 'Sam Winter', role: 'HR Advisor', kind: 'person', url: 'https://acme.com' }] } }, none = async () => ({ ok: true, contacts: [], values: '' });
  assert.equal((await addFirms(job, {}, { today: '2026-12-23', read: none, known })).Acme.contacts[0].name, 'Sam Winter'); assert.equal((await addFirms(job, {}, { today: '2027-06-23', read: none, known })).Acme.contacts.length, 0); assert.equal((await addFirms(job, {}, { today: '2026-12-23', read: none, known, hide: ['sam winter'] })).Acme.contacts.length, 0);
});
test('titles, firm names and industries read the way a person would write them', async () => {
  const { cleanTitle, properName, sectorOf, gradFit } = await import('../backend/classify.js');
  assert.equal(cleanTitle('Graduate Analyst - £50,000 + Share Options'), 'Graduate Analyst'); assert.equal(cleanTitle('DeFi Quant Trader Intern (Credit) - London', ['London']), 'DeFi Quant Trader Intern (Credit)'); assert.equal(cleanTitle('Early Careers Program 2027 🚀'), 'Early Careers Program 2027'); assert.equal(cleanTitle('Analyst (f/m/d)'), 'Analyst');
  assert.equal(properName('Taptapsend', 'Join Taptap Send today. careers@taptapsend.com'), 'Taptap Send'); assert.equal(properName('Tesslcareers', 'At Tessl we build'), 'Tessl'); assert.equal(properName('Keyrock', 'Keyrock is'), 'Keyrock');
  assert.equal(sectorOf({ title: 'Trainee Recruitment Consultant', text: 'strategy' }), 'People & recruitment'); assert.equal(sectorOf({ title: 'Junior iOS Engineer', text: 'investing investing finance trading' }), 'Technology & data');
  assert.equal(gradFit({ title: 'Junior Cost Consultant', text: 'Minimum of 2 years’ postgraduate experience within a UK practice.' }).ok, false); assert.equal(gradFit({ title: 'Junior Analyst', text: '0-2 years of experience in an analytical role.' }).ok, true);
});

test('shop-floor, trade, senior and overseas jobs stay out, whatever the title says', async () => {
  const { gradFit, ukPlaces, looksAmerican } = await import('../backend/classify.js'), T = 'Recent graduates welcome. Full training given.';
  for (const t of ['Trainee Dental Nurse', 'Trainee Intercity Bus and Coach Driver', 'Trainee Warehouse Operative', 'Trainee Commercial Tyre Fitter', 'Trainee Lettings Negotiator', 'Field Service Technician', 'Enterprise Account Executive', 'Staff Pricing Analyst', 'Ex-IB MBA Intern', 'Early Careers Waitlist 2027']) assert.equal(gradFit({ title: t, text: T }).ok, false, t);
  for (const t of ['Graduate Analyst', 'Trainee Solicitor', 'Junior Technician', 'Laboratory Analyst', 'Graduate Buyer', 'Sales Development Representative', 'Trainee Property Manager']) assert.equal(gradFit({ title: t, text: T }).ok, true, t);
  assert.equal(gradFit({ title: 'Scientist', text: `${T}\n• A PhD in a quantitative discipline` }).ok, false); assert.equal(gradFit({ title: 'Financial Analyst', text: 'You are a recent graduate for the New Entrant visa route.' }).ok, false);
  assert.deepEqual(ukPlaces(['Surrey, BC'], ''), []); assert.equal(looksAmerican(['Kent'], 'Offices in Bend, OR, Kent, WA and Medford, OR'), true); assert.equal(looksAmerican(['Kent'], 'Based in Kent, England'), false);
});

test('logos are found on every hiring platform, and white ones are skipped', async () => {
  const { addLogos, ownHost, tooPale } = await import('../backend/logos.js'), { deflateSync } = await import('node:zlib'), os = await import('node:os'), dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lg-'));
  const png = (r, g, b, a = 255) => { const w = 20, h = 20, raw = Buffer.concat(Array.from({ length: h }, () => Buffer.concat([Buffer.from([0]), Buffer.concat(Array.from({ length: w }, () => Buffer.from([r, g, b, a])))]))), chunk = (t, d) => { const o = Buffer.alloc(12 + d.length); o.writeUInt32BE(d.length, 0); o.write(t, 4); d.copy(o, 8); return o; }, ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(200))]); };
  assert.equal(tooPale(png(255, 255, 255)), true); assert.equal(tooPale(png(20, 60, 40)), false); assert.equal(ownHost('https://careers.mous.co/jobs/1'), 'mous.co'); assert.equal(ownHost('https://careers.x.teamtailor.com/jobs/1'), null); assert.equal(ownHost('https://www.a.com/x'), null);
  const jobs = [['Wiser Co', 'https://wiserco.teamtailor.com/jobs/1'], ['Pale Co', 'https://paleco.teamtailor.com/jobs/1'], ['Oxford Circuits', 'https://apply.workable.com/j/09B'], ['Own Host', 'https://careers.ownhost.co/jobs/2'], ['Pinner Group', 'https://pinnergroup.pinpointhq.com/en/postings/1']].map(([company, url]) => ({ company, url }));
  const pages = { 'https://wiserco.teamtailor.com/': '<img src="https://images.teamtailor-cdn.com/images/s3/teamtailor-production/logotype-v3/image_uploads/a/original.png">', 'https://paleco.teamtailor.com/': '<img src="https://images.teamtailor-cdn.com/images/s3/teamtailor-production/logotype-v3/image_uploads/pale/original.png">', 'https://apply.workable.com/j/09B': '<link rel="canonical" href="https://apply.workable.com/oxford-8/j/09B">', 'https://apply.workable.com/api/v1/accounts/oxford-8?full=true': '{"url":"https://www.oxcirc.tech/","logo":null}', 'https://pinnergroup.pinpointhq.com/': '<a href="https://www.pinnergroup.com/">Pinner Group</a>' };
  await addLogos(jobs, dir, { logos: async d => (/oxcirc|ownhost|pinnergroup/.test(d) ? `logos/${d}.png` : null), fetchPage: async (u, o) => { if (o.as === 'buffer') return png(...(/pale/.test(u) ? [255, 255, 255] : [10, 90, 60])); if (!(u in pages)) throw new Error(u); return pages[u]; } });
  assert.deepEqual(jobs.map(j => j.logo), ['logos/wiserco.logo.png', null, 'logos/oxcirc.tech.png', 'logos/ownhost.co.png', 'logos/pinnergroup.com.png']);
});
