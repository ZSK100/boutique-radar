// Polite fetching: spaced out per host, retries with back-off, honours Retry-After.
const next = new Map();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const GAP = [[/workable\.com$/, 1300], [/commoncrawl\.org$/, 1500], [/teamtailor\.com$|pinpointhq\.com$|recruitee\.com$/, 60], [/./, 110]];
export const UA = 'BoutiqueRadar/1.0 (non-commercial student job search)';
export class HttpError extends Error { constructor(status, url) { super(`HTTP ${status} ${url}`); this.status = status; } }
export async function get(url, { as = 'json', headers = {}, tries = 3, timeout = 25000, redirect = 'follow' } = {}) {
  const host = new URL(url).hostname, gap = GAP.find(([r]) => r.test(host))[1];
  for (let i = 1; ; i++) {
    const now = Date.now(), at = Math.max(now, next.get(host) || 0);
    next.set(host, at + gap); if (at > now) await sleep(at - now);
    try {
      const r = await fetch(url, { headers: { 'user-agent': UA, accept: as === 'json' ? 'application/json' : '*/*', ...headers }, redirect, signal: AbortSignal.timeout(timeout) });
      if (r.ok) return as === 'json' ? await r.json() : as === 'raw' ? r : as === 'buffer' ? Buffer.from(await r.arrayBuffer()) : await r.text();
      await r.body?.cancel();
      if ((r.status === 429 || r.status >= 500) && i < tries) { const ra = Number(r.headers.get('retry-after')); await sleep(Math.min(60000, ra > 0 ? ra * 1000 : 1500 * 2 ** i)); continue; }
      throw new HttpError(r.status, url);
    } catch (e) { if (e instanceof HttpError || i >= tries) throw e; await sleep(800 * 2 ** i); }
  }
}
export async function pool(items, n, fn, { until = Infinity } = {}) {
  let i = 0; const out = [];
  await Promise.all(Array.from({ length: Math.min(n, items.length || 1) }, async () => { while (i < items.length && Date.now() < until) { const k = i++; out[k] = await fn(items[k], k); } }));
  return out;
}
