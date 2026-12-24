// Writes worker/cv-writer.js, the one file to paste into Cloudflare, so its instructions always match the site's.
import fs from 'node:fs/promises';
const P = u => new URL(u, import.meta.url), prompt = (await fs.readFile(P('../shared/prompt.js'), 'utf8')).split('/** Finds the JSON')[0].replace('export function', 'function');
await fs.writeFile(P('../worker/cv-writer.js'), `// Boutique Radar CV writer. Paste this whole file into a Cloudflare Worker that has the "AI" binding.
// It is free: Cloudflare gives every account a daily allowance and simply stops when it runs out. Nothing is stored or logged here.
const SITES = ['https://zsk100.github.io']; // only your own site may use it
const MODELS = ['@cf/openai/gpt-oss-120b', '@cf/google/gemma-4-26b-a4b-it', '@cf/meta/llama-3.3-70b-instruct-fp8-fast'];
const PER_HOUR = 30, seen = new Map();

${prompt}
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
export default {
  async fetch(request, env) {
    const origin = request.headers.get('origin') || '', ok = SITES.includes(origin), headers = { 'access-control-allow-origin': ok ? origin : SITES[0], 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST, OPTIONS', vary: 'origin', 'content-type': 'application/json' };
    const reply = (status, body) => new Response(JSON.stringify(body), { status, headers });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method === 'GET') return reply(200, { ready: !!env.AI, message: env.AI ? 'The CV writer is ready.' : 'Add the AI binding, named AI.' });
    if (request.method !== 'POST' || !ok) return reply(403, { error: 'not allowed' });
    const ip = request.headers.get('cf-connecting-ip') || '', now = Date.now(), hits = (seen.get(ip) || []).filter(t => now - t < 36e5); if (hits.length >= PER_HOUR) return reply(429, { error: 'busy' }); seen.set(ip, [...hits, now]); if (seen.size > 5000) seen.clear();
    const raw = await request.text(); if (raw.length > 60000) return reply(413, { error: 'too long' }); let b; try { b = JSON.parse(raw); } catch { return reply(400, { error: 'bad request' }); }
    const lines = (Array.isArray(b.lines) ? b.lines : []).slice(0, 90).map(l => ({ id: str(String(l?.id), 8), text: str(l?.text, 700), edit: !!l?.edit, place: !!l?.place })); if (!lines.some(l => l.edit) || !str(b.title, 200) || !str(b.company, 120)) return reply(400, { error: 'bad request' });
    const { system, user } = buildPrompt({ title: str(b.title, 200), company: str(b.company, 120), advert: str(b.advert, 7000), values: str(b.values, 1500), lines, terms: (Array.isArray(b.terms) ? b.terms : []).slice(0, 30).map(x => str(x, 40)), again: !!b.again, fact: str(b.fact, 400) });
    for (const model of MODELS) {
      try {
        const r = await env.AI.run(model, { messages: [{ role: 'system', content: system }, { role: 'user', content: user }], max_tokens: 5000, temperature: 0.3, ...(model.includes('gpt-oss') ? { reasoning_effort: 'low' } : {}) });
        const c = r?.choices?.[0]?.message?.content ?? r?.response ?? r?.output_text ?? r?.output?.filter?.(o => o.type === 'message')?.flatMap(o => o.content)?.map(x => x.text)?.join('') ?? '', text = typeof c === 'string' ? c : JSON.stringify(c);
        if (text.includes('"lines"')) return reply(200, { text });
      } catch (e) { if (/neuron|allocation|limit|4006/i.test(String(e?.message))) return reply(429, { error: 'busy' }); }
    }
    return reply(502, { error: 'no answer' });
  },
};
`);
