// Decides whether an advert is (a) in the UK and (b) realistic for a new graduate.
import { SECTORS, countTerms } from '../shared/vocab.js';
export const CITIES = ['London', 'Manchester', 'Birmingham', 'Leeds', 'Bristol', 'Liverpool', 'Sheffield', 'Edinburgh', 'Glasgow', 'Cardiff', 'Belfast', 'Newcastle', 'Nottingham', 'Leicester', 'Cambridge', 'Oxford', 'Reading', 'Brighton', 'Southampton', 'Portsmouth', 'York', 'Bath', 'Exeter', 'Norwich', 'Coventry', 'Aberdeen', 'Dundee', 'Swansea', 'Plymouth', 'Milton Keynes', 'Guildford', 'Cheltenham', 'Gloucester', 'Swindon', 'Derby', 'Stoke-on-Trent', 'Preston', 'Hull', 'Sunderland', 'Durham', 'Lancaster', 'Lincoln', 'Peterborough', 'Ipswich', 'Chelmsford', 'Maidstone', 'Canterbury', 'Chatham', 'Croydon', 'Watford', 'Slough', 'Crawley', 'Basingstoke', 'Winchester', 'Warwick', 'Worcester', 'Northampton', 'Bedford', 'Luton', 'Stevenage', 'St Albans', 'Chester', 'Warrington', 'Bolton', 'Stockport', 'Huddersfield', 'Bradford', 'Wakefield', 'Harrogate', 'Middlesbrough', 'Darlington', 'Inverness', 'Perth', 'Stirling', 'Newport', 'Wrexham', 'Bournemouth', 'Poole', 'Truro', 'Telford', 'Shrewsbury', 'Hereford', 'Colchester', 'Southend', 'Basildon', 'Hursley', 'Bridgend', 'Bicester', 'Farnborough', 'Woking', 'Horsham', 'Chichester', 'Eastbourne', 'Hastings', 'Harlow', 'Tunbridge Wells', 'Redhill', 'Bracknell', 'Didcot', 'Abingdon', 'Loughborough', 'Solihull', 'Salford', 'Malvern', 'Yeovil', 'Taunton'];
const UK = /\b(uk|u\.k\.|gb|gbr|united kingdom|great britain|england|scotland|wales|northern ireland|greater london|yorkshire|lancashire|cheshire|kent|surrey|sussex|essex|hampshire|hertfordshire|oxfordshire|cambridgeshire|berkshire|devon|cornwall|dorset|somerset|norfolk|suffolk|derbyshire|west midlands|east midlands|merseyside|tyne and wear)\b/i;
const NOT_UK = /\b(usa?|u\.s\.|united states|canada|ontario|australia|new south wales|new zealand|ireland(?<!northern ireland)|dublin|india|germany|france|spain|portugal|poland|netherlands|singapore|hong kong|south africa|new england|connecticut|massachusetts|alabama|kentucky|ohio|pennsylvania|texas|california|new york|new jersey|british columbia|alberta|quebec|bc|ab|qc|ma|al|ct|on|nsw|tx|ca|ny|nj|pa|ky|oh|nh|me)\b/i;
// American places that share a name with British ones: "Cheshire, Connecticut", "Norfolk, VA", "Nashua, New Hampshire".
const US = /\b(alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|new york|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|washington|west virginia|wisconsin|wyoming|united states|usa)\b/i, US_CODE = /,\s*(?:A[KLRZ]|C[AOT]|DE|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY])\b/;
const SAYS_UK = /\b(united kingdom|great britain|england|scotland|northern ireland|uk|gb|gbr)\b/i;
const ABROAD = /\b(brussels|paris|berlin|munich|frankfurt|hamburg|amsterdam|rotterdam|madrid|barcelona|lisbon|porto|milan|rome|zurich|geneva|vienna|prague|warsaw|krakow|budapest|bucharest|sofia|athens|stockholm|copenhagen|oslo|helsinki|tallinn|riga|vilnius|dublin|cork|luxembourg|dubai|abu dhabi|tel aviv|istanbul|mumbai|bangalore|bengaluru|delhi|hyderabad|singapore|hong kong|tokyo|shanghai|sydney|melbourne|toronto|vancouver|montreal|chicago|boston|san francisco|austin|seattle|miami|denver|atlanta|yerevan|belgium|denmark|greece|italy|germany|france|spain|portugal|poland|netherlands|ireland|switzerland|sweden|norway|india|canada|australia|argentina|colombia|vietnam|thailand|philippines|brazil|mexico)\b/i;
export const outside = raw => US_CODE.test(raw) || (US.test(raw) && !SAYS_UK.test(raw)) || /\(eu\)|\b(global|emea|apac|worldwide|anywhere)\b/i.test(raw) || (ABROAD.test(raw) && !SAYS_UK.test(raw));
/** The title itself puts the job in another country: "Trader Intern - Brussels". */
export const titleAbroad = title => { const end = String(title).match(/(?:[-–—|,(@]|\bin)\s*([\p{L} ]{3,24})\)?\s*$/u)?.[1]; return !!end && ABROAD.test(end) && !cityRx.some(([, r]) => r.test(title)) && !SAYS_UK.test(title); };
/** A town with a British name in an advert that is plainly American and never mentions the UK. */
export const looksAmerican = (places, text) => places.length > 0 && places.every(p => new RegExp(`\\b${p.replace(/[^\w ]/g, '.')}, (?:WA|OR|CA|NY|NJ|TX|MA|CT|PA|OH|VA|NC|GA|FL|IL|CO|MI|MN|MD|ME|NH|AL|KY|ON|BC)\\b`).test(text)) || !places.some(p => /^(London|UK-wide|Remote \(UK\))$/.test(p)) && !/£|\b(?:UK|U\.K\.|United Kingdom|England|Scotland|Wales|Britain|British)\b/.test(text) && (/401\s?\(?k\)?|high school (?:diploma|degree)|U\.S\. citizen|SEC-registered|authorized to work in the (?:US|U\.S\.|United States)/i.test(text) || (/\$\s?\d{2}/.test(text) && US.test(text)));
const cityRx = CITIES.map(c => [c, new RegExp(`\\b${c.replace(/[- ]/g, '[- ]')}\\b`, 'i')]);
/** UK places in a list of location strings, or [] when the role is not in the UK. */
export function ukPlaces(locations, country = '') {
  const c = String(country).trim(), knownUK = /^(gb|gbr|uk|united kingdom|england|scotland|wales|northern ireland)$/i.test(c), foreign = c && !knownUK;
  const out = [];
  if (!knownUK && locations.length && locations.every(l => /,\s*(?:BC|AB|QC|MB|NS|British Columbia|Alberta|Quebec)\b/.test(String(l)))) return [];
  for (const raw of locations.flatMap(l => String(l).split(/\s*(?:;|\||\bor\b|\/|•)\s*/)).filter(Boolean)) {
    const explicit = UK.test(raw) && !/new england|new south wales/i.test(raw);
    if ((!explicit && NOT_UK.test(raw)) || ((US.test(raw) || US_CODE.test(raw)) && !SAYS_UK.test(raw)) || outside(raw)) continue;
    const hits = cityRx.filter(([, r]) => r.test(raw)).map(([n]) => n).filter((n, _, a) => !(n === 'Newport' && a.length > 1));
    if (hits.length) { if (!foreign || explicit) out.push(...hits); }
    else if (explicit) out.push(/remote/i.test(raw) ? 'Remote (UK)' : /^(uk|gb|united kingdom|england|great britain)$/i.test(raw.trim()) ? 'UK-wide' : raw.replace(/,\s*(uk|gb|united kingdom|england|scotland|wales|great britain).*$/i, '').trim() || 'UK-wide');
    else if (knownUK) { const town = raw.split(',').map(x => x.trim()).find(x => x && !/\d|\b(?:unit|floor|suite|road|rd|street|st|lane|house|building|park|court|avenue)\b/i.test(x)); if (/remote/i.test(raw)) out.push('Remote (UK)'); else if (town) out.push(town); }
  }
  if (!out.length && knownUK && !locations.length) out.push('UK-wide');
  return [...new Set(out)];
}
const STRONG = /\b(graduates?|grad|trainee|entry[- ]level|junior|jnr|intern|internship|off[- ]cycle|early careers?|new starter|school of|academy)\b/i;
const MEDIUM = /\b(analyst|associate|assistant|coordinator|co-ordinator|executive|administrator|consultant|researcher|advis[eo]r|officer|paralegal|developer|engineer|designer|technician|representative|scientist|writer|editor|planner|surveyor|economist|accountant|auditor|buyer|merchandiser|specialist|ecologist|programmer|copywriter|negotiator|sdr|bdr)\b/i;
const SENIOR = /\b(senior|snr|sr|lead|leader|head|principal|director|vp|vice president|partner|chief|c[teof]o|manager|management level|staff (?:software|engineer|data|product)|experienced|expert|mid[- ]?level|mid[- ]?weight|supervisor|specialist ii|ii|iii|iv|consultant \d|level [3-9]|team lead)\b/i;
const NOT_GRAD = /\b(undergraduates?|industrial placement|placement (?:year|student)|year in industry|sandwich|work experience|school leaver|apprentice(?:ship)?|post-?graduate researcher|phd student|graduate (?:recruitment|recruiter|admissions|talent) (?:manager|lead|partner|advis[eo]r|coordinator|specialist)|graduate school|graduate programme manager|talent (?:pool|community|network)|speculative|general application|register your interest|cv drop|expressions? of interest|career changers?|ph\.?d|mba|early careers recruiter|clinical associate)\b|\bfuture (?:[\w-]+ ){0,4}(?:opportunit(?:y|ies)|openings?|roles?|graduates?|talent)\b/i;
// Short insight programmes, usually for first-years, held around Easter.
const SPRING = /\b(spring (?:week|insight|programme|program|into)|insight (?:day|week|programme|program|scheme|event|series)|first[- ]year (?:insight|scheme|programme|program|open day|workshop))\b/i;
const FIRST = /\b(?:first|1st)(?: or second| and second|\/second)?[- ]years?\b/i;
/** The advert itself says it has closed, even though the page is still up. */
export const saysClosed = text => /(?<!\b(?:until|once|when|if|after|before|as)\b[^.\n]{0,60})\b(?:applications?|application process|vacancy|role|position|opening|programme)\b[^.\n]{0,40}\b(?:is|are|has|have) (?:now |currently )?(?:closed|been filled)\b|no longer accepting applications|not reviewing any further applications/i.test(String(text));
/** Open to one named university only. */
export const oneUniversity = text => /\bonly (?:available|open) to (?:[A-Z][\w'’]*\s){1,4}(?:University )?students|\bonly for students (?:at|of|from) (?:the )?(?:[A-Z][\w'’]*\s){1,4}/.test(String(text)) || /ONLY (?:AVAILABLE|OPEN) TO [A-Z ]{3,40}UNIVERSITY STUDENTS/.test(String(text));
/** Who an internship or spring week is for, in the advert's own terms: final, graduates, first, or null when it does not say. */
export function whoFor(text, type) {
  const t = String(text), final = /\bfinal[- ]year|\bfinal (?:or|and|\/) penultimate[- ]year|\bfinal (?:year )?(?:or|and) penultimate year/i.test(t) && !/\bnot (?:be )?(?:in )?(?:your |the |their )?final[- ]year|excluding final[- ]year/i.test(t);
  if (type === 'Spring week') return FIRST.test(t) ? 'first' : final ? 'final' : null;
  if (type !== 'Internship') return null;
  return final ? 'final' : /\b(recent(?:ly)? graduat(?:es?|ed)|graduates (?:only|welcome)|open to graduates|graduates to join)\b/i.test(t) ? 'graduates' : null;
}
const NOT_JOB = /\b(executive assistant|chief|non[- ]executive|volunteer|trustee|cleaner|driver|chef|nurse|carer|support worker|security guard|warehouse operative|bar staff|teaching assistant)\b/i;
const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, ten: 10 };
/** Years of experience the advert demands of the applicant (0 when none is stated). */
export function yearsNeeded(text) {
  let need = 0;
  const re = /([^.\n]{0,60}?)\b(\d{1,2}|one|two|three|four|five|six|seven|eight|ten)\s*(\+|plus)?\s*(?:(?:-|–|—|to)\s*(\d{1,2}|one|two|three|four|five|six|seven|eight|ten)\s*(\+)?\s*)?(?:years?|yrs?)(?:['’]s?)?\s*(?:\+\s*)?(?:of\s+)?([^.\n]{0,60})/gi;
  for (const m of String(text).matchAll(re)) {
    if (!/experien|background|track record|working (?:in|as|with)|post[- ]?qualif|in (?:a|an|the) (?:similar|relevant)|quota|selling|full[- ]cycle/i.test(m[6]) && !/\b(?:experienced?|typically|ideally|minimum(?: of)?|at least)\b[^,;]{0,45}$/i.test(m[1])) continue;
    if (/\b(we have|we've|our|team has|firm has|company|combined|founded|over the (?:last|past)|with over|more than|up to|maximum|less than|no more than|under)\b[^,;]*$/i.test(m[1]) && !/\b(you|must|require|minimum|at least)\b/i.test(m[1])) continue;
    const n = WORDS[m[2].toLowerCase()] ?? Number(m[2]);
    if (n <= 15) need = Math.max(need, n);
  }
  return need;
}
const WELCOME = /\b(recent(?:ly)? graduat(?:e|es|ed)|graduates?\b[^.\n]{0,40}\b(?:are welcome|is welcome|welcome to|encouraged|apply)|(?:no|without) (?:previous |prior )?(?:\w+ )?experience (?:is )?(?:required|needed|necessary)|(?:previous|prior|work|professional|commercial|relevant|sales) experience (?:is )?(?:not (?:required|essential|necessary)|beneficial but not essential)|(?:start|launch|kick-?start|begin)(?:ing)? (?:of )?your career|your first (?:role|job|step)|a first (?:role|job)|first step (?:in|into|towards?) your|early (?:in your |stage of your )?career|early-career|full training (?:is |will be )?(?:provided|given)|(?:0|zero)\s*(?:-|–|to)\s*[12]\s*years?|up to (?:one|1|two|2) years?)\b/i;
/** "This is an entry-level role" counts. "This is not an entry-level role" or "our managers started in entry-level roles" does not. */
const entryLevel = text => [...String(text).matchAll(/([^.\n]{0,45})\b(?:entry[- ]level|junior)\b,?[\w ,/()-]{0,20}\b(?:role|position|opportunity|job)\b(?!s)/gi)].some(m => !/\b(not|isn['’]t|unlike|beyond|from|started|experience in an?|worked in an?)\b/i.test(m[1]));
/** "2021 intake" in a title means nobody took the advert down. */
const pastIntake = (t, now = new Date().getFullYear()) => { const y = [...t.matchAll(/\b(20[12]\d)\b/g)].map(m => Number(m[1])); return y.length > 0 && Math.max(...y) < now; };
// Trades, shift work and shop-floor sales. Real jobs, but not what somebody with a degree comes here for, even when the title says "trainee".
const TRADE = /\b(?:dental nurse|driver|operative|machinist|(?:production|field service|service|garage|bodywork|vehicle|workshop|maintenance|hygiene) technician|fitter|plumber|electrician|chef|garage support|asbestos|warden call|food (?:&|and) beverage|(?:lettings?|sales) negotiator|lettings? consultant|estate agent|new homes|freight operator|customer service advis[eo]r|estates assistant|workplace services|housekeep\w*|barista|receptionist|hair\w*|beauty|coach|waitlist|waiting list|part[- ]time|qualified|enterprise account executive)\b/i;
const DEALER = /\b(?:dealerships?|car showroom|used cars?|motor (?:group|retail)|new and used)\b/i;
/** Asks for a doctorate, or for a finished professional qualification. */
const needsMore = t => /^\s*[•\-*]?\s*(?:an? )?(?:completed )?Ph\.?D\b|\bPh\.?D\b[^.\n]{0,40}\b(?:is )?(?:required|essential)\b/im.test(t) && !/\b(?:BSc|MSc|bachelor|master|undergraduate|degree or|or equivalent|preferred|desirable|not required)\b[^\n]{0,120}\bPh\.?D|\bPh\.?D\b[^\n]{0,60}\b(?:preferred|desirable|a plus|bonus|not required|or master|or MSc)/i.test(t) || /\b(?:fully |newly )?qualified (?:ACA|ACCA|CIMA|accountant)|\b(?:ACA|ACCA|CIMA)[\w/, ]{0,20} qualified\b/i.test(t) && !/part[- ]qualified|study(?:ing)? (?:towards|for)|training contract/i.test(t);
/** -> { ok, type, reason } */
export function gradFit({ title, text = '', type = '', department = '' }) {
  // Visa small print and pay-level blurbs mention graduates without the job being for one.
  text = String(text).replace(/[^\n]*\b(?:new entrant|simplified level+ing)\b[^\n]*/gi, '');
  const t = title.replace(/[()[\]]/g, ' '), no = reason => ({ ok: false, reason });
  if (!t.trim()) return no('no title');
  if (NOT_GRAD.test(t)) return no('not aimed at graduates');
  if (TRADE.test(t) || (/\bsales\b/i.test(t) && DEALER.test(text))) return no('not a graduate kind of job');
  if (/^staff\b/i.test(t)) return no('too senior'); if (!/\b(?:graduate|trainee|junior|intern(?:ship)?)\b/i.test(t) && /\blooking for (?:an? )?(?:\w+ )?(?:senior|experienced)\b|\bto senior and staff\b/i.test(text)) return no('aimed at experienced people'); if (needsMore(text) && !/\b(?:graduate|trainee|intern(?:ship)?)\b/i.test(t)) return no('needs a PhD or a finished qualification');
  if (NOT_JOB.test(t) && !/\bgraduate|trainee\b/i.test(t)) return no('different kind of job');
  if (SPRING.test(t) || (/\binsight (?:day|week|programme|event)\b/i.test(text) && FIRST.test(text) && !/\bintern(?:ship)?\b/i.test(t))) {
    if (SENIOR.test(t.replace(/\blead\b/i, ''))) return no('too senior');
    if (/\b(year 1[0-3]|sixth[- ]form|a[- ]level students)\b/i.test(`${t} ${text}`) && !/\buniversity|undergraduate|degree\b/i.test(text)) return no('for school students');
    return { ok: true, type: 'Spring week' };
  }
  const strong = STRONG.test(t) || /\b(early careers?|graduates?)\b/i.test(department), graduateTitle = /\b(graduate|trainee|entry[- ]level)\b/i.test(t);
  if (SENIOR.test(t) && !graduateTitle) return no('too senior');
  if (/\b(senior|head of|director|principal)\b/i.test(t)) return no('too senior');
  if (pastIntake(t)) return no('left over from a past year');
  const y = yearsNeeded(text), intern = /\bintern(?:ship)?\b|off[- ]cycle/i.test(t) || /^intern/i.test(type) || /\b(?:\d{1,2}|six|eight|ten|twelve)[- ](?:week|month) (?:period|internship|placement)\b/i.test(text);
  if (!graduateTitle && /\b(?:hiring|recruiting)\b[^.\n]{0,60}\bat (?:a )?mid[- ]level\b/i.test(text)) return no('aimed at mid-level people');
  if (strong) {
    if (y > (graduateTitle || intern ? 2 : 1)) return no(`asks for ${y} years`);
    if (intern && /penultimate[- ]year/i.test(text) && !/graduat(?:e|es|ed)\b[^.\n]{0,60}(?:welcome|apply|eligible)|recent graduates?|final[- ]year/i.test(text)) return no('penultimate-year students only');
  } else {
    if (!MEDIUM.test(t)) return no('no entry-level signal');
    if (y > 1) return no(`asks for ${y} years`);
    if (!WELCOME.test(text) && !entryLevel(text)) return no('no sign it suits a graduate');
  }
  return { ok: true, type: intern ? 'Internship' : /\b(scheme|programme|program|intake|graduates?|trainee|academy)\b/i.test(t) && /\b(graduates?|trainee|academy|early career)/i.test(t) ? 'Graduate role' : 'Entry-level job' };
}
// Job titles that settle the sector by themselves, whatever the employer does.
const SURE = [
  ['Law & compliance', /\b(?:training contract|trainee solicitor|paralegal|compliance (?:analyst|associate|officer|assistant))\b/i],
  ['Accounting & tax', /\b(?:accountant|audit(?:or)?|tax)\b/i],
  ['People & recruitment', /\brecruit(?:er|ment consultant)|\btalent acquisition\b|\bpeople (?:&|and) culture\b/i],
  ['Sales & business development', /\b(?:sales|business) development rep|\bsales (?:rep|associate|executive)|\baccount strategist\b/i],
  ['Marketing & PR', /\bpaid (?:ads|media|social)\b|\bmarketing\b|\bevents? (?:specialist|executive|assistant|coordinator)\b/i],
  ['Operations & support', /\bcustomer (?:success|support|service|operations|happiness|experience)\b/i],
  ['Engineering', /\b(?:building physics|mechanical|electrical|civil|structural|chemical|manufacturing) engineer/i],
  ['Technology & data', /\b(?:software|ios|android|web|security|platforms?|gtm|genai|ai|ml|machine learning|data|business systems|devops|cloud|full[- ]stack)(?:[ /]\w+)? (?:engineer|developer|scientist|consultant)|\bdeveloper\b|\bsalesforce admin/i]
];
export function sectorOf({ title, department = '', text = '' }) {
  if (!/\bquant/i.test(title)) for (const [name, r] of SURE) if (r.test(title)) return name;
  if (/\b(?:consultant|associate)\b/i.test(title) && (text.match(/\brecruitment\b/gi) || []).length > 2 && !/\bfulfil/i.test(title)) return 'People & recruitment';
  if (/\baccount executive\b/i.test(title) && /\b(?:quota|outbound|closing deals|sales cycle|pipeline)\b/i.test(text)) return 'Sales & business development';
  let best = 'Operations & support', top = 0;
  for (const [name, src] of Object.entries(SECTORS)) {
    const generic = name === 'Operations & support' ? 0.35 : 1;
    const v = generic * (Math.min(2, countTerms(title, src)) * 10 + Math.min(2, countTerms(department, src)) * 5 + Math.min(8, countTerms(text.slice(0, 4000), src)));
    if (v > top) { top = v; best = name; }
  }
  return best;
}

/** "Graduate Analyst - £50,000 + Share Options" -> "Graduate Analyst". The pay and the place have their own spots on the card. */
export function cleanTitle(title, places = []) {
  let t = String(title).replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '').replace(/\s+/g, ' ').trim(); const was = t, city = places.map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  t = t.replace(/\s*\((?:[fmdwx]\/){1,3}[fmdwx]\)/i, '').replace(/\s*[-–|,(]\s*(?:up to\s*)?£\s?\d[\d,.]*k?\b.*$/i, ''); if (city) t = t.replace(new RegExp(`\\s*(?:[-–|,]\\s*(?:${city})(?:,? (?:UK|office))?|\\((?:${city})\\))$`, 'i'), ''); t = t.replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').trim(); return t.length > 5 ? t : was;
}
/** Some boards only know a firm as "Taptapsend". Its own advert says "Taptap Send". */
const REAL = { thompsonslaw: 'Thompsons Solicitors', bathspa: 'Bath Spa University', heidihealth: 'Heidi Health', lupapets: 'Lupa', outpostnow: 'Outpost', oktoberagency: 'Oktober', civicmarketplace: 'Civic Marketplace', ccaventusassetmanagement: 'CCaventus Asset Management' };
export function properName(name, text = '') {
  const real = REAL[name.toLowerCase().replace(/[^a-z0-9]/g, '')]; if (real) return real;
  if (/[\s&]/.test(name) || !/^[A-Z][a-z0-9]{4,}$/.test(name)) return name; const find = w => { const n = {}; for (const m of String(text).matchAll(new RegExp(`(?<![\\w@./-])${w.split('').join("[ .&'-]?")}(?![\\w@/-]|\\.\\w)`, 'gi'))) if (/^[A-Z0-9]/.test(m[0]) && m[0] !== m[0].toUpperCase()) n[m[0]] = (n[m[0]] || 0) + 1; return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0]; };
  const same = find(name.toLowerCase()); if (same) return same; const short = name.toLowerCase().replace(/(?:careers?|projects|jobs|hq|group|law)$/, ''); return short !== name.toLowerCase() && short.length > 3 ? find(short) || name : name;
}
