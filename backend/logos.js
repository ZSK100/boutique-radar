import fs from 'node:fs/promises';
import path from 'node:path';
import { get, pool } from './http.js';
import { domainFrom } from './enrich.js';
import { companyKey } from './dedupe.js';
/** Websites checked by hand, for firms whose adverts never link to their own site. MPs' offices use Parliament's. Add a line to fix a missing or wrong logo. */
const SITES = {
  "Human Rights Watch": "hrw.org",
  "The Society of Authors": "societyofauthors.org",
  "Systemiq": "systemiq.earth",
  "Blast Theory": "blasttheory.co.uk",
  "Office of Gregory Stafford MP": "parliament.uk",
  "AAB": "aab.uk",
  "Ekimetrics": "ekimetrics.com",
  "Northridge": "northridgelaw.com",
  "Jigsaw": "jigsawcreate.com",
  "Spaice Tech": "spaice.tech",
  "ThriveCart": "thrivecart.com",
  "Reachdesk": "reachdesk.com",
  "David Zwirner": "davidzwirner.com",
  "Quantum": "quantum.media",
  "Cow Dao": "cow.fi",
  "Convene Hospitality Group": "convenehospitality.com",
  "Conduct": "conduct.ai",
  "Amoria Group": "amoriagroup.com",
  "Trading212": "trading212.com",
  "Taktile": "taktile.com",
  "Octopus Legacy": "octopuslegacy.com",
  "VISASQ/COLEMAN": "visasq.com",
  "MGAC": "mgac.com",
  "Octus": "octus.com",
  "Remote People": "remotepeople.com",
  "Intropic": "intropic.io",
  "Zeneducate": "zeneducate.com",
  "Ashfield MedComms": "ashfieldmedcomms.com",
  "Starcompliance": "starcompliance.com",
  "Teza Technologies": "teza.com",
  "Abound": "getabound.com",
  "Ircagroup": "ircagroup.com",
  "mthree": "mthree.com",
  "Laminarprojects": "laminarprojects.com",
  "Charles River Associates": "crai.com",
  "Fospha": "fospha.com",
  "Lorikeet": "lorikeetcx.ai",
  "Babyzone": "babyzone.org.uk",
  "Ledgy": "ledgy.com",
  "Upvest": "upvest.co",
  "Taptapsend": "taptapsend.com",
  "Bisnow": "bisnow.com",
  "Gram Games": "gram.gs",
  "Graviton Research Capital": "gravitontrading.com",
  "Pioneer Services": "bnbchain.org",
  "Capstone Investment Advisors": "capstoneco.com",
  "Parallelwireless": "parallelwireless.com",
  "DV Trading": "dvtrading.co",
  "GSA Capital": "gsacapital.com",
  "unybrands": "unybrands.com",
  "Winton": "winton.com",
  "Graham Capital Management": "grahamcapital.com",
  "Light": "light.inc",
  "Financial Technology Partners": "ftpartners.com",
  "Xantium": "xantium.com",
  "Invinity": "invinity.com",
  "Rothesay": "rothesay.com",
  "Kinship": "kinship.io",
  "Sona": "getsona.com",
  "Jump Trading": "jumptrading.com",
  "Limbic": "limbic.ai",
  "Hiverge": "hiverge.ai",
  "Ceox": "ceox.co.uk",
  "Office of Martin Rhodes MP": "parliament.uk",
  "Maven Securities": "mavensecurities.com",
  "Q5": "q5partners.com"
};
const SITE = new Map(Object.entries(SITES).map(([n, d]) => [companyKey(n), d]));
export const siteFor = name => SITE.get(companyKey(name)) || (/^office of .+ mp$/i.test(name) ? 'parliament.uk' : null);
const file = d => d.replace(/[^a-z0-9.-]/gi, '') + '.png';
/** Copies of logos kept in one file, for when an icon cannot be downloaded. These four firms have a blank or missing icon, so the copy is always used. */
let spares; const PREFER_SPARE = new Set(['hrw.org', 'systemiq.earth', 'societyofauthors.org', 'gravitontrading.com']);
/** Saves each employer's site icon once. No icon, no logo: the site shows the company's initials instead. */
export async function logoFor(domain, dir) {
  if (!domain) return null; const f = file(domain), p = path.join(dir, f);
  try { await fs.access(p); return `logos/${f}`; } catch { /* not saved yet */ }
  const save = async b => { await fs.writeFile(p, b); return `logos/${f}`; }, spare = async () => { spares ??= JSON.parse(await fs.readFile(new URL('./spare-logos.json', import.meta.url), 'utf8').catch(() => '{}')); return spares[domain] ? save(Buffer.from(spares[domain], 'base64')) : null; };
  if (PREFER_SPARE.has(domain)) { const s = await spare(); if (s) return s; }
  try { const b = await get(`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`, { as: 'buffer', tries: 1, timeout: 10000 }); if (b.length >= 200) return await save(b); } catch { /* use the saved copy */ }
  return spare();
}

/** A logo file is named after the website it came from. */
export const domainOfLogo = l => { const d = String(l || '').replace(/^logos\//, '').replace(/\.png$/, ''); return /\.logo$/.test(d) || !/\./.test(d) ? null : d; };
const clean = u => u.replace(/\\u002F/gi, '/').replace(/\\\//g, '/').replace(/&amp;/g, '&');
/** Reads the firm's own website and logo from its page on the hiring platform. */
export function fromBoard(html, company) {
  const h = clean(String(html)), site = h.match(/"publicWebsite"\s*:\s*"(https?:\/\/[^"]+)"/)?.[1] || h.match(/href="(https?:\/\/[^"]+)"[^>]*>[^<]{0,80}Home Page/i)?.[1];
  let domain = null; try { domain = site ? new URL(site).hostname.replace(/^www\./, '') : domainFrom(h, company); } catch { /* not a web address */ }
  if (/(lever\.co|ashbyhq\.com|greenhouse\.io|greenhouse\.com|linkedin\.com|workable\.com)$/.test(domain || '')) domain = null;
  const image = h.match(/"logoSquareImageUrl"\s*:\s*"(https:[^"]+)"/)?.[1] || h.match(/https:\/\/[^"'\s)]*(?:lever-client-logos|external_greenhouse_job_boards\/logos|org-theme-logo)[^"'\s)]*/)?.[0] || null;
  return { domain, image };
}
const boardPage = u => { const m = String(u).match(/^(https:\/\/(?:jobs\.ashbyhq\.com|jobs(?:\.eu)?\.lever\.co|(?:job-)?boards(?:\.eu)?\.greenhouse\.io)\/[^/?#]+)/i); return m?.[1] || null; };
const isPicture = b => b.length > 200 && (b.subarray(1, 4).toString() === 'PNG' || b.subarray(0, 3).toString() === 'GIF' || b.subarray(8, 12).toString() === 'WEBP' || (b[0] === 0xff && b[1] === 0xd8));
/** Gives every role a logo: the advert's own link first, then the checked list, then the firm's page on the hiring platform. */
export async function addLogos(jobs, dir, { logos = logoFor, fetchPage = get, log = () => {} } = {}) {
  const firms = new Map(); for (const j of jobs) { const k = companyKey(j.company), f = firms.get(k) || { name: j.company, logo: null, domains: [], urls: [] }; f.logo ||= j.logo || null; if (j.domain) f.domains.push(j.domain); f.urls.push(j.url); firms.set(k, f); }
  await pool([...firms.entries()].filter(([, f]) => !f.logo), 8, async ([k, f]) => {
    for (const d of new Set([siteFor(f.name), ...f.domains].filter(Boolean))) if ((f.logo = await logos(d, dir))) return;
    const page = f.urls.map(boardPage).find(Boolean); if (!page) return;
    try {
      const { domain, image } = fromBoard(await fetchPage(page, { as: 'text', tries: 1, timeout: 10000 }), f.name);
      if (domain && (f.logo = await logos(domain, dir))) return;
      if (image) { const b = await fetchPage(image, { as: 'buffer', tries: 1, timeout: 10000 }); if (isPicture(b)) { const n = `${k.replace(/[^a-z0-9]/g, '')}.logo.png`; await fs.writeFile(path.join(dir, n), b); f.logo = `logos/${n}`; } }
    } catch { /* the site shows initials instead */ }
  });
  for (const j of jobs) j.logo = firms.get(companyKey(j.company)).logo;
  const none = [...firms.values()].filter(f => !f.logo).map(f => f.name); log(none.length ? `No logo found for ${none.length} of ${firms.size} employers: ${none.join(', ')}` : `Logos found for all ${firms.size} employers`);
}
