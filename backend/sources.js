// One adapter per hiring platform. Each reads the employer's own PUBLIC job feed and returns the same shape:
// { sourceId, company, title, locations[], country?, remote, html, url, applyUrl, posted, closing, salary, department, type }
import { get } from './http.js';
import { decode } from './text.js';
const arr = v => Array.isArray(v) ? v : [];
const s = v => String(v ?? '').trim();
const join = (...p) => [...new Set(p.map(s).filter(Boolean))].join(', ');
const num = v => { const n = Number(v); return v !== null && v !== '' && Number.isFinite(n) && n > 0 ? n : null; };
const PER = { year: 'year', yearly: 'year', annual: 'year', annually: 'year', 'per-year-salary': 'year', '1 year': 'year', month: 'month', monthly: 'month', '1 month': 'month', week: 'week', weekly: 'week', '1 week': 'week', day: 'day', daily: 'day', '1 day': 'day', hour: 'hour', hourly: 'hour', '1 hour': 'hour', 'per-hour-wage': 'hour' };
const pay = (min, max, currency, period) => { min = num(min); max = num(max); if (!min && !max) return null; if (currency && s(currency).toUpperCase() !== 'GBP') return null; return { min: min || max, max: max || min, period: PER[s(period).toLowerCase()] || 'year' }; };
const pretty = slug => s(slug).replace(/[-_]+/g, ' ').replace(/\b[a-z]/g, c => c.toUpperCase());

export const parsers = {
  greenhouse(data, slug) {
    return arr(data?.jobs).map(j => ({ sourceId: s(j.id), company: s(j.company_name) || pretty(slug), title: s(j.title), locations: [s(j.location?.name)].filter(Boolean),
      html: decode(j.content), url: j.absolute_url, applyUrl: j.absolute_url, posted: j.first_published || null, closing: j.application_deadline || null, salary: null, department: s(j.departments?.[0]?.name) }));
  },
  lever(data, slug) {
    return arr(data).map(j => ({ sourceId: s(j.id), company: pretty(slug), title: s(j.text), locations: arr(j.categories?.allLocations).length ? j.categories.allLocations : [s(j.categories?.location)].filter(Boolean), country: s(j.country),
      remote: s(j.workplaceType), html: [j.description, ...arr(j.lists).map(l => `<h3>${s(l.text)}</h3><ul>${s(l.content)}</ul>`), j.additional].map(s).join('\n'),
      url: j.hostedUrl, applyUrl: j.applyUrl || j.hostedUrl, posted: j.createdAt || null, closing: null, salary: pay(j.salaryRange?.min, j.salaryRange?.max, j.salaryRange?.currency, j.salaryRange?.interval), department: s(j.categories?.team), type: s(j.categories?.commitment) }));
  },
  ashby(data, slug) {
    return arr(data?.jobs).filter(j => j.isListed !== false).map(j => {
      const c = arr(j.compensation?.summaryComponents).find(x => /salary/i.test(x.compensationType || ''));
      return { sourceId: s(j.id), company: pretty(slug), title: s(j.title), locations: [s(j.location), ...arr(j.secondaryLocations).map(l => s(l.location))].filter(Boolean), country: s(j.address?.postalAddress?.addressCountry),
        remote: s(j.workplaceType) || (j.isRemote ? 'remote' : ''), html: s(j.descriptionHtml), url: j.jobUrl, applyUrl: j.applyUrl || j.jobUrl, posted: j.publishedAt || null, closing: null,
        salary: c ? pay(c.minValue, c.maxValue, c.currencyCode, c.interval) : null, department: s(j.team) || s(j.department), type: s(j.employmentType) };
    });
  },
  workable(data, slug) {
    return arr(data?.jobs).map(j => ({ sourceId: s(j.shortcode), company: s(data.name) || pretty(slug), title: s(j.title),
      locations: arr(j.locations).filter(l => !l.hidden).map(l => join(l.city, l.country)).filter(Boolean).concat(arr(j.locations).length ? [] : [join(j.city, j.country)]).filter(Boolean), country: s(j.country),
      remote: j.telecommuting ? 'remote' : '', html: s(j.description), url: j.url, applyUrl: j.application_url || j.url, posted: j.published_on || j.created_at || null, closing: null, salary: null, department: s(j.department), type: s(j.employment_type) }));
  },
  teamtailor(xml, slug) {
    const tag = (x, t) => { const m = x.match(new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)</${t}>`)); return m ? m[1].trim() : ''; };
    const un = v => { const m = v.match(/^<!\[CDATA\[([\s\S]*?)\]\]>$/); return m ? m[1] : decode(v); };
    const company = un(tag(String(xml).split('<item>')[0], 'title')).replace(/\s*[-|–]\s*(jobs|careers?).*$/i, '').replace(/^jobs at /i, '').trim() || pretty(slug);
    return [...String(xml).matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, x]) => {
      const locs = [...x.matchAll(/<tt:location>([\s\S]*?)<\/tt:location>/g)].map(([, l]) => join(un(tag(l, 'tt:city')) || un(tag(l, 'tt:name')), un(tag(l, 'tt:country'))));
      const url = un(tag(x, 'link'));
      return { sourceId: un(tag(x, 'guid')) || url, company, title: un(tag(x, 'title')), locations: locs.filter(Boolean), remote: un(tag(x, 'remoteStatus')), html: un(tag(x, 'description')), url, applyUrl: url,
        posted: un(tag(x, 'pubDate')) || null, closing: null, salary: null, department: un(tag(x, 'tt:department')) };
    });
  },
  recruitee(data, slug) {
    return arr(data?.offers).filter(j => !j.status || j.status === 'published').map(j => ({ sourceId: s(j.id), company: s(j.company_name) || pretty(slug), title: s(j.title),
      locations: arr(j.locations).length ? j.locations.map(l => join(l.city || l.name, l.country)) : [join(j.city, j.country)].filter(Boolean), country: s(j.country_code), remote: j.remote ? 'remote' : j.hybrid ? 'hybrid' : '',
      html: `${s(j.description)}\n${s(j.requirements)}`, url: j.careers_url, applyUrl: j.careers_apply_url || j.careers_url, posted: s(j.published_at).replace(' UTC', 'Z').replace(' ', 'T') || null, closing: s(j.close_at).replace(' UTC', 'Z').replace(' ', 'T') || null,
      salary: pay(j.salary?.min, j.salary?.max, j.salary?.currency, j.salary?.period), department: s(j.department) }));
  },
  pinpoint(data, slug) {
    return arr(data?.data).map(j => ({ sourceId: s(j.id), company: s(j.company_name) || pretty(slug.replace(/^careers\.|^jobs\./, '').split('.')[0]), title: s(j.title), locations: [join(j.location?.city || j.location?.name, j.location?.province)].filter(Boolean), country: s(j.compensation_currency) === 'GBP' || /£/.test(s(j.compensation)) || /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i.test(s(j.location?.postal_code)) ? 'GB' : '',
      remote: s(j.workplace_type), html: ['description', 'key_responsibilities', 'skills_knowledge_expertise', 'benefits'].map(k => (j[`${k}_header`] ? `<h3>${s(j[`${k}_header`])}</h3>` : '') + s(j[k])).join('\n'),
      url: j.url, applyUrl: j.url, posted: null, closing: j.deadline_at || null, salary: j.compensation_visible ? pay(j.compensation_minimum, j.compensation_maximum, j.compensation_currency, j.compensation_frequency) : null, department: s(j.job?.department?.name), type: s(j.employment_type_text) }));
  },
  reed(data) {
    return arr(data?.results).map(j => ({ sourceId: s(j.jobId), company: s(j.employerName), title: s(j.jobTitle), locations: [s(j.locationName)].filter(Boolean), country: 'GB', html: s(j.jobDescription), url: j.jobUrl, applyUrl: j.jobUrl,
      posted: uk(j.date), closing: uk(j.expirationDate), salary: pay(j.minimumSalary, j.maximumSalary, j.currency || 'GBP', 'year') }));
  },
  adzuna(data) {
    return arr(data?.results).map(j => ({ sourceId: s(j.id), company: s(j.company?.display_name), title: s(j.title).replace(/<[^>]+>/g, ''), locations: [s(j.location?.display_name)].filter(Boolean), country: 'GB', html: s(j.description), url: j.redirect_url, applyUrl: j.redirect_url,
      posted: j.created || null, closing: null, salary: String(j.salary_is_predicted) === '1' ? null : pay(j.salary_min, j.salary_max, 'GBP', 'year'), snippet: true }));
  }
};
const uk = v => { const m = s(v).match(/^(\d{2})\/(\d{2})\/(\d{4})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : v || null; };

const e = encodeURIComponent;
const ENDPOINT = {
  greenhouse: x => `https://boards-api.greenhouse.io/v1/boards/${e(x)}/jobs?content=true`,
  lever: x => `https://api.lever.co/v0/postings/${e(x)}?mode=json`,
  'lever-eu': x => `https://api.eu.lever.co/v0/postings/${e(x)}?mode=json`,
  ashby: x => `https://api.ashbyhq.com/posting-api/job-board/${e(x)}?includeCompensation=true`,
  workable: x => `https://apply.workable.com/api/v1/widget/accounts/${e(x)}?details=true`,
  teamtailor: x => `https://${x.includes('.') ? x : `${x}.teamtailor.com`}/jobs.rss`,
  recruitee: x => `https://${x}.recruitee.com/api/offers/`,
  pinpoint: x => `https://${x.includes('.') ? x : `${x}.pinpointhq.com`}/postings.json`
};
export const PLATFORMS = Object.keys(ENDPOINT);
const LABEL = { greenhouse: 'Greenhouse', lever: 'Lever', 'lever-eu': 'Lever', ashby: 'Ashby', workable: 'Workable', teamtailor: 'Teamtailor', recruitee: 'Recruitee', pinpoint: 'Pinpoint', reed: 'Reed', adzuna: 'Adzuna' };
export const label = p => LABEL[p] || p;
export async function fetchBoard({ ats, slug }) {
  if (!ENDPOINT[ats] || !/^[a-z0-9][a-z0-9._ -]*$/i.test(slug)) throw new Error(`Bad board ${ats}:${slug}`);
  const raw = await get(ENDPOINT[ats](slug), { as: ats === 'teamtailor' ? 'text' : 'json' });
  return parsers[ats === 'lever-eu' ? 'lever' : ats](raw, slug);
}
// Optional national boards. They need free keys, and are skipped when none is set.
const TERMS = ['graduate', 'trainee', 'junior', 'entry level', 'graduate scheme', 'junior analyst', 'research assistant', 'internship', 'spring week', 'insight programme'];
export async function fetchReed(key) {
  const headers = { authorization: 'Basic ' + Buffer.from(`${key}:`).toString('base64') }, out = [];
  for (const t of TERMS) for (let skip = 0; skip < 300; skip += 100) {
    const r = await get(`https://www.reed.co.uk/api/1.0/search?keywords=${e(t)}&resultsToTake=100&resultsToSkip=${skip}`, { headers });
    out.push(...parsers.reed(r)); if (arr(r.results).length < 100) break;
  }
  return out;
}
export async function fetchAdzuna(id, key) {
  const out = [];
  for (const t of TERMS) for (let p = 1; p <= 3; p++) {
    const r = await get(`https://api.adzuna.com/v1/api/jobs/gb/search/${p}?app_id=${e(id)}&app_key=${e(key)}&results_per_page=50&max_days_old=30&title_only=${e(t)}`);
    out.push(...parsers.adzuna(r)); if (arr(r.results).length < 50) break;
  }
  return out;
}
