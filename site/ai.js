// Sends CV lines (never the name or contact details) to the AI writer and returns its answer. If there is no writer, or it is busy, the caller falls back to fixed rules.
import { AI_URL } from './config.js';
import { buildPrompt, readAnswer } from './prompt.js';
const wait = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);
let sample; const claude = () => (sample ??= window.claude?.use ? wait(window.claude.use('sample').catch(() => null), 15000) : Promise.resolve(null));
export const hasWriter = () => !!AI_URL || !!window.claude?.use;
/** One quiet second try, because a dropped connection or a garbled answer usually works the next time. */
export async function askWriter(input) { try { return await ask(input); } catch (e) { if (['busy', 'off'].includes(e.message) || e.code === 'rate_limited' || e.name === 'TimeoutError') throw e; await new Promise(r => setTimeout(r, 900)); return ask(input); } }
async function ask(input) {
  const s = AI_URL ? null : await claude();
  if (s) { const { system, user } = buildPrompt(input), r = await s(`${system}\n\n${user}`, { modelTier: 'default' }); const a = readAnswer(r?.text); if (!a) throw new Error('unreadable'); return a; }
  if (!AI_URL) throw new Error('off');
  const r = await fetch(AI_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input), signal: AbortSignal.timeout(75000) }); if (!r.ok) throw new Error(r.status === 429 ? 'busy' : `error ${r.status}`);
  const a = readAnswer((await r.json()).text); if (!a) throw new Error('unreadable'); return a;
}
