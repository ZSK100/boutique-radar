// Hand-added adverts (data/manual.json) are re-opened every day and dropped the moment they close.
import { get, HttpError } from './http.js';
import { toText } from './text.js';
import { saysClosed } from './classify.js';
const GONE = /(no longer (?:available|active|accepting)|position (?:has been )?(?:filled|closed)|(?:job|vacancy|role|advert) (?:has )?(?:closed|expired|been filled)|applications? (?:are |have )?(?:now )?closed|couldn[’']t find this job|page not found|there are no current openings|not available anymore)/i;
export async function stillOpen(job, today, fetcher = get) {
  if (job.closing && job.closing < today) return { open: false, why: 'closing date passed' };
  try {
    const r = await fetcher(job.url, { as: 'raw', tries: 2 }), page = toText(await r.text());
    if (job.openText) return page.includes(job.openText) ? { open: true, checked: today } : { open: false, why: 'no longer listed on the page' };
    if (GONE.test(page) || saysClosed(page)) return { open: false, why: 'advert says it has closed' };
    if (new URL(job.url).pathname.length > 8 && new URL(r.url).pathname.length < 4) return { open: false, why: 'advert removed' };
    return { open: true, checked: today };
  } catch (e) {
    if (e instanceof HttpError && [404, 410].includes(e.status)) return { open: false, why: `advert returns ${e.status}` };
    const age = (Date.parse(today) - Date.parse(job.checked)) / 864e5;   // site unreachable: allow a short grace period, then drop
    return age > 5 ? { open: false, why: 'could not be re-checked for 5 days' } : { open: true, checked: job.checked };
  }
}
