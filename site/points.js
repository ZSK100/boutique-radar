// Picks the key points out of a long advert, using only the employer's own lines. No AI, so nothing is made up.
const DO = /\b(?:what you(?:['’]?ll| will| would|['’]?d)? (?:be )?(?:do|doing|own|work|deliver)|what (?:will|would) you (?:be )?do|responsibilit|key duties|main duties|duties|your (?:role|impact|day|mission|work)|the (?:role|job|position|opportunity|internship|programme|program)\b|about the (?:role|job|position|programme|internship|opportunity)|role (?:overview|summary|purpose|description)|job (?:description|summary|purpose)|day[- ]to[- ]day|in this role|you will(?: be)?:?$|you['’]ll(?: be)?:?$|key (?:tasks|accountabilities|activities)|what to expect|the programme|signing up for|you could be working on|working on\b|so, what['’]s the job|involves|split like this|^(?:position )?overview|^role$|position overview)/i;
const NEED = /\b(?:requirement|qualification|what (?:we|you|they)(?:['’]?(?:re|ll|ve)| are| will)? (?:looking|look|need|bring|have|want|ask)|what you should|who (?:you are|we['’]?re looking|we are looking|are you|can apply|should apply)|about you\b|you (?:have|bring|are|should|might|may)\b|your (?:profile|skills|background|experience)|skills|experience|essential|must[- ]have|ideal candidate|looking for|person spec|eligib|successful candidate|you bring|has these skills|ideal job for you|are you bc|look for\b|fit if|good fit|you['’]?(?:ll|re) (?:a )?(?:need|great fit|good fit))/i;
const GET = /\b(?:benefits|perks|what (?:we|you(?:['’]?ll)?|you will) (?:offer|get|gain|receive)|we offer|why (?:join|us|work|you|attend|it)|what you(?:['’]ll| will) (?:experience|gain)|unique about|in return|compensation|salary|package|what['’]?s in it|rewards?)\b/i;
const SKIP = /\b(?:about (?:us|the (?:company|team|firm))|who we are|our (?:company|values|culture|story|mission|team)|equal|diversity|inclusion|privacy|how to apply|application process|interview|hiring process|nice[- ]to[- ]have|bonus|desirable|an edge|success looks|standout|good to know|location|disclaimer|recruit(?:er|ment agenc)|company description|next steps|accommodat)/i;
const JUNK = /equal opportunit|regardless of|privacy|cookie|recruitment agenc|unsolicited|background check|right to work|reasonable adjust|disabilit|sexual orientation|click here|apply now|https?:|@\w|we are (?:proud|committed)|accommodation|legally protected|inclusive|visa expenses|^(?:educational background|technical skills|soft skills|education|experience)$|\bE-?Verify/i;
const VERB = /^(?:[A-Z][\w &/,'’()-]{2,45}:\s*)?(?:you(?:['’]ll| will)\s+)?(?:be\s+)?(?:help|support|assist|work|manag|build|develop|creat|deliver|run|own|conduct|analy[sz]|research|prepar|coordinat|lead|learn|write|draft|design|identif|maintain|monitor|provid|respond|review|test|contribut|collaborat|partner|generat|driv|ensur|handl|updat|track|produc|plan|organi[sz]|engag|qualif|speak|call|sourc|process|implement|gather|join|take|act|liais|record|carry|carrying|translat|perform|complet|execut|investigat|resolv|shadow|rotat|explor)/i;
const ASK = /\b(?:degree|graduat\w*|student|a level|gcse|2:1|2:2|experience|knowledge|skills?|ability|proficien\w*|fluent|fluency|interest in|interested in|passion\w*|curious|curiosity|comfortable|confident|excellent|strong|familiar\w*|motivated|understanding of|driving licen|detail|communicat\w*)\b/i;
const tidy = s => s.replace(/^[\s•\-–—*·▪◦‣➢✔✅●○]+/u, '').replace(/^\d{1,2}[.)]\s+/, '').replace(/^(?:and|or)\s+/i, '').replace(/\s+/g, ' ').trim();
/** Cuts a long line at a natural break, never mid-word. */
export function shorten(s, max = 115) {
  let t = tidy(s); const lead = t.match(/^([^:]{3,48}):\s+(.{20,})$/); if (lead && t.length > max) t = lead[2][0].toUpperCase() + lead[2].slice(1);
  if (t.length > max) { const first = t.match(/^.{25,}?[.;!?](?=\s)/)?.[0]; if (first && first.length <= max + 12) t = first; }
  if (t.length > max) { const cut = t.slice(0, max), at = Math.max(cut.lastIndexOf(', '), cut.lastIndexOf(' ('), cut.lastIndexOf(' – '), cut.lastIndexOf(' - '), cut.lastIndexOf('; ')); t = at > 60 ? `${cut.slice(0, at)}…` : `${cut.slice(0, cut.lastIndexOf(' ')).replace(/\s+(?:and|or|the|a|an|to|of|with|for|in|on|our|your|at|by|from|as)$/i, '')}…`; }
  t = t.replace(/[\s.;,:]+$/, ''); if ((t.match(/\(/g) || []).length > (t.match(/\)/g) || []).length) t = t.slice(0, t.lastIndexOf('(')).trim(); return t ? t[0].toUpperCase() + t.slice(1) : '';
}
/** -> { tasks, asks }: up to four short points each. */
export function keyPoints(text) {
  const out = { tasks: [], asks: [], perks: [] }, loose = { tasks: [], asks: [], prose: [] }; let mode = '';
  const lines = String(text || '').split('\n').map(l => l.trim()).filter(Boolean);
  lines.forEach((l, i) => {
    const bullet = /^[•\-–*·▪◦‣➢✔✅●○]/u.test(l), plain = tidy(l), next = lines[i + 1] || '';
    const head = !bullet && plain.length < 75 && !/[.!;,]$/.test(plain) && (/[:?]$/.test(plain) || /^[^a-z]*[A-Z]/.test(plain) || /^[•\-–*]/.test(next));
    if (head) { mode = SKIP.test(plain) ? 'skip' : GET.test(plain) ? 'perks' : /what you(?:['’]ll| will| would)? (?:be )?do(?:ing)?\b|responsibilit|duties/i.test(plain) ? 'tasks' : NEED.test(plain) ? 'asks' : DO.test(plain) ? 'tasks' : /^[•\-–*]/.test(next) && mode !== 'skip' ? mode : ''; return; }
    if (plain.length < 12 || /:$/.test(plain) || JUNK.test(plain)) return;
    if (bullet) { if (mode && mode !== 'skip') out[mode].push(plain); else if (!mode) (VERB.test(plain) && !/^\w+ing\b.*\bis a plus/i.test(plain) ? loose.tasks : ASK.test(plain) ? loose.asks : []).push(plain); return; }
    if (mode === 'skip') return;
    if (mode === 'perks') return;
    for (const s of plain.split(/(?<=[.!?])\s+(?=[A-Z])/)) { if (s.length < 25 || s.length > 260 || JUNK.test(s)) continue; if (/^(?:in this role,? )?(?:you(?:['’]ll| will| would)|as an? [^,]+, you)/i.test(s)) loose.tasks.push(s); else if (/\b(?:you (?:have|are|should|need|must)|we(?:['’]re| are) looking for|required|must have|ideal)/i.test(s) && ASK.test(s)) loose.asks.push(s); else if (mode === 'tasks' && !/^(?:we|our|at|founded|with (?:over|more))\b/i.test(s)) loose.prose.push(s); else if (mode === 'asks' && ASK.test(s)) loose.asks.push(s); }
  });
  const four = (a, b) => { const seen = [], src = a.length >= 2 ? a : [...a, ...b]; for (const x of src) { const s = shorten(x); if (s.length > 11 && !seen.some(y => y.slice(0, 30).toLowerCase() === s.slice(0, 30).toLowerCase())) seen.push(s); if (seen.length === 4) break; } return seen; };
  // Some short adverts list what they want under the same heading as the work.
  if (!out.asks.length && !loose.asks.length) { const w = out.tasks.filter(x => ASK.test(x) && !VERB.test(x)); if (w.length) { out.asks = w; out.tasks = out.tasks.filter(x => !w.includes(x)); } }
  return { tasks: four(out.tasks, loose.tasks.length ? loose.tasks : loose.prose.slice(0, 3)), asks: four(out.asks, loose.asks) };
}
