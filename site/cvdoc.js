// Reads a CV into a list of styled lines, so the tailored copy can keep the design it came with. Runs entirely in the browser.
const BULLET = /^\s*[•●▪◦‣·○■□➢❖✓\uf0b7\uf0a7\uf076o–\-*]\s+(?=\S)/u, GLYPH = /^[•●▪◦‣·○■□➢❖✓\uf0b7\uf0a7\uf076]$/u;
const SERIF = /times|serif|georgia|garamond|cambria|roman|minion|palatino|book ?antiqua|baskerville|didot|tiempos|cmr|computer modern|lmroman|charter|merriweather|playfair|lora/i;
const clean = s => s.replace(/[\u0000-\u0008\u000b-\u001f\u00ad\u200b\ufeff]/g, '').replace(/[\u00a0\u2002-\u200a]/g, ' ');
export const textOf = b => b.runs.map(r => r.t).join('');
export const plain = blocks => blocks.map(b => `${b.bullet ? '• ' : ''}${textOf(b)}${b.right ? `  ${b.right.map(r => r.t).join('')}` : ''}`).join('\n');
const merge = runs => { const out = []; for (const r of runs) { const l = out.at(-1); if (l && l.b === r.b && l.i === r.i && l.c === r.c && l.s === r.s) l.t += r.t; else if (r.t) out.push({ ...r }); } if (out.length) { out[0].t = out[0].t.trimStart(); out.at(-1).t = out.at(-1).t.trimEnd(); } return out.filter(r => r.t); };

// ---------- sections ----------
const KINDS = [['drop', /^(?:personal |professional |career |executive )?(?:profile|summary|statement|objective|about me)$|^personal (?:statement|profile)$|^references?(?: available.*)?$/i],
  ['skills', /\b(?:skills?|interests?|languages?|hobbies|additional|certifications?|certificates|technical|awards?|achievements?|honou?rs|competenc)/i],
  ['leadership', /\b(?:leadership|ventures?|entrepreneur|extra-?\s?curricular|activities|volunteer|societ|positions? of responsibility|responsibilit|projects?|involvement|community)/i],
  ['education', /\b(?:education|academic|qualifications?)\b/i], ['experience', /\b(?:experience|employment|work history|career history|internships?|placements?|insight)\b/i]];
export const kindOf = t => KINDS.find(([, r]) => r.test(t.replace(/[:\s]+$/, '').trim()))?.[0] || null;
export const ORDER = ['education', 'experience', 'leadership', 'skills'];
function isHeading(b, i, body) {
  const t = textOf(b).trim(); if (i === 0 || b.bullet || b.right || t.length < 4 || t.length > 52 || /[.;,@]$|@|\d{4}|https?:/.test(t) || t.split(/\s+/).length > 7) return false;
  const caps = /[A-Z]{3}/.test(t) && t === t.toUpperCase(), strong = caps || b.rule || b.size > body + .8 || b.runs.every(r => r.b); return strong && (!!kindOf(t) || (caps && b.rule));
}
/** Marks which lines are headings, which part of the CV each line sits in, and gives every line an id. */
export function mark(blocks) {
  const sizes = {}; for (const b of blocks) sizes[b.size] = (sizes[b.size] || 0) + textOf(b).length; const body = +Object.entries(sizes).sort((a, b) => b[1] - a[1])[0]?.[0] || 10.5;
  let kind = 'head', sec = 0; blocks.forEach((b, i) => { b.id ??= `L${i}`; b.head = isHeading(b, i, body); if (b.head) { kind = kindOf(textOf(b)) || 'leadership'; sec++; } b.kind = kind; b.sec = sec; });
  return blocks;
}

// ---------- plain text ----------
export function fromText(text) {
  const lines = String(text).split('\n').map(l => clean(l).trim()).filter(Boolean), blocks = [];
  for (const l of lines) {
    const bullet = BULLET.test(l), t = l.replace(BULLET, '').trim(), prev = blocks.at(-1);
    if (!bullet && prev?.bullet && /^[a-z(&]/.test(l)) { prev.runs[0].t += ` ${t}`; continue; }
    const first = !blocks.length, head = !first && !bullet && t.length < 50 && !!kindOf(t) && (t === t.toUpperCase() || t.split(' ').length < 5) && !/[\d@,.]/.test(t), d = !bullet && !head && t.match(/^(.{6,}?)[\s,|–-]+((?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\.? )?(?:19|20)\d\d(?:\s*(?:[-–]|to)\s*(?:present|now|(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\.? )?(?:19|20)\d\d))?)$/i);
    const size = first ? 20 : head ? 12 : 10.5, run = x => ({ t: x, b: first || head || !!d, i: false, c: '#111111', s: size });
    blocks.push({ runs: [run(d ? d[1].trim() : t)], right: d ? [{ ...run(d[2]), b: false }] : null, bullet, indent: bullet ? 14 : 0, size, align: 'left', before: head ? 10 : bullet ? 1.5 : 3, rule: head ? '#777777' : null });
  }
  return { kind: 'text', pages: 0, w: 595, h: 842, m: { l: 50, r: 50, t: 46, b: 46 }, font: 'Calibri', serif: false, blocks: mark(blocks) };
}

// The second line of a bullet rarely starts exactly under the first. It counts as the same bullet if it is indented and not a new bold label.
const hang = (prev, indent, runs) => prev.b.bullet && Math.abs(indent - prev.b.indent) < 20 && !runs[0].b && (indent > 5 || /^[a-z(&]/.test(runs[0].t));
const DATED = /^\(?(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|spring|summer|autumn|winter)[a-z]*\.? ?)?(?:19|20)\d\d(?:\s*(?:[-–—]|to)\s*(?:present|now|current|ongoing|(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? ?)?(?:19|20)?\d\d))?\)?$/i;
/** Mends a CV that was read before the rules above and below existed. */
export function mend(doc) {
  if (!doc || doc.v >= 3) return doc; if (doc.kind === 'pdf' && doc.v !== 2) { const out = []; for (const b of doc.blocks) { const p = out.at(-1); if (p?.bullet && !b.bullet && !b.head && !b.right && b.sec === p.sec && b.indent > 5 && !b.runs[0]?.b) p.runs = merge([...p.runs, { ...b.runs[0], t: ` ${b.runs[0].t}` }, ...b.runs.slice(1)]); else out.push(b); } doc.blocks = out; }
  // Dates that were read as part of the line go back to the right. Only a fresh upload can give the exact spacing back.
  if (doc.kind === 'pdf') { doc.old = true; for (const b of doc.blocks) { if (b.right || b.bullet || b.head) continue; const t = textOf(b), m = t.match(/^(.{6,}?)\s+(\S+ (?:19|20)\d\d\s*[-–—]\s*(?:present|\S+ (?:19|20)\d\d))$/i); if (!m || !DATED.test(m[2])) continue; const l = b.runs.at(-1), cut = t.length - m[2].length; let n = 0; const main = [], rt = []; for (const r of b.runs) { const a = Math.max(0, Math.min(r.t.length, cut - n)); if (a) main.push({ ...r, t: r.t.slice(0, a) }); if (a < r.t.length) rt.push({ ...r, t: r.t.slice(a) }); n += r.t.length; } b.runs = merge(main); b.right = merge(rt.length ? rt : [l]); } }
  doc.v = 3; return doc;
}

// ---------- PDF ----------
export async function fromPdf(data, pdf) {
  const doc = await pdf.getDocument({ data, isEvalSupported: false }).promise, all = [], fonts = {}; let W = 595, H = 842, columns = false, low = 0; all.pitch = []; const pages = Math.min(doc.numPages, 6);
  for (let n = 1; n <= pages; n++) {
    const page = await doc.getPage(n), vp = page.getViewport({ scale: 2 }), cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height; W = vp.width / 2; H = vp.height / 2;
    const ctx = cv.getContext('2d', { willReadFrequently: true }); await page.render({ canvasContext: ctx, viewport: vp }).promise; const px = ctx.getImageData(0, 0, cv.width, cv.height), at = (x, y) => { const k = (Math.round(y) * cv.width + Math.round(x)) * 4; return [px.data[k], px.data[k + 1], px.data[k + 2]]; };
    const hex = c => `#${c.map(v => v.toString(16).padStart(2, '0')).join('')}`, far = c => 765 - c[0] - c[1] - c[2];
    const items = [];
    for (const it of (await page.getTextContent()).items) {
      if (typeof it.str !== 'string' || !it.str.trim()) continue; const [, , c, d, x, y0] = it.transform, s = Math.hypot(c, d) || it.height || 10; let f = fonts[it.fontName];
      if (!f) { let o = null; try { o = page.commonObjs.get(it.fontName); } catch { /* unnamed font */ } const nm = String(o?.name || '').replace(/^[A-Z]{6}\+/, ''); f = fonts[it.fontName] = { name: nm, b: !!o?.bold || !!o?.black || /bold|black|heavy|semib|demi|[-,]bd\b/i.test(nm), i: !!o?.italic || /ital|obliq/i.test(nm), sym: /symbol|wingding|dingbat/i.test(nm), n: 0 }; }
      f.n += it.str.length; items.push({ t: clean(it.str), x, y: H - y0, w: it.width, s, f });
    }
    await page.cleanup?.();
    const lineUp = list => { const L = []; for (const it of [...list].sort((a, b) => a.y - b.y || a.x - b.x)) { const l = L.findLast(q => Math.abs(q.y - it.y) < Math.max(q.s, it.s) * .5); if (l) { l.items.push(it); if (it.s > l.s) { l.s = it.s; l.y = it.y; } } else L.push({ y: it.y, s: it.s, items: [it] }); } return L.sort((a, b) => a.y - b.y); };
    const segs = l => { const out = []; for (const it of l.items.sort((a, b) => a.x - b.x)) { const g = out.at(-1), gap = g ? it.x - g.end : 0; if (!g || gap > Math.max(16, l.s * 1.9)) out.push({ x: it.x, end: it.x + it.w, items: [it] }); else { if (gap > l.s * .16 && !/\s$/.test(g.items.at(-1).t) && !/^\s/.test(it.t)) g.items.push({ ...it, t: ` ${it.t}` }); else g.items.push(it); g.end = Math.max(g.end, it.x + it.w); } } return out; };
    // A sidebar design: many lines start at one place well inside the page. Read one column, then the other.
    let groups = [items]; { const L = lineUp(items).map(segs), starts = {}; for (const l of L) for (const g of l.slice(1)) { if (GLYPH.test(l[0].items.map(i => i.t).join('').trim())) continue; const k = Math.round(g.x / 6); starts[k] = (starts[k] || 0) + 1; } const [k, c] = Object.entries(starts).sort((a, b) => b[1] - a[1])[0] || []; if (c > 8 && c > L.length * .3 && k * 6 < W * .72) { const X = k * 6 - 5, straddles = items.filter(i => i.x < X && i.x + i.w > X + 8); const top = straddles.length ? Math.max(...straddles.filter(i => i.y < H * .3).map(i => i.y), 0) : 0; columns = true; groups = [items.filter(i => i.y <= top), items.filter(i => i.y > top && i.x < X), items.filter(i => i.y > top && i.x >= X)].filter(g => g.length); } }
    for (const g of groups) {
      const L = lineUp(g), left = Math.min(...g.map(i => i.x)), right = Math.max(...g.map(i => i.x + i.w));
      let prev = null;
      for (const l of L) {
        let S = segs(l), bullet = false, gx = null; const g0 = S[0].x; const firstText = S[0].items.map(i => i.t).join('');
        if (GLYPH.test(firstText.trim()) || (S[0].items[0].f.sym && firstText.trim().length === 1) || (/^[o–-]$/.test(firstText.trim()) && S.length > 1)) { bullet = true; if (S[0].items.length > 1) S[0] = { ...S[0], items: S[0].items.slice(1), x: S[0].items[1].x }; else S = S.slice(1); }
        else if (BULLET.test(firstText) || GLYPH.test(S[0].items[0].t.trim())) { bullet = true; if (GLYPH.test(S[0].items[0].t.trim())) { S[0].items = S[0].items.slice(1); S[0].x = S[0].items[0]?.x ?? S[0].x; } else S[0].items[0] = { ...S[0].items[0], t: S[0].items[0].t.replace(BULLET, '') }; }
        if (bullet) gx = g0 - left; S = S.filter(q => q.items.length); if (!S.length) continue;
        const colour = it => { const y1 = Math.max(0, (it.y - it.s * .75) * 2), y2 = it.y * 2, x2 = Math.min(cv.width - 1, (it.x + it.w) * 2); let best = [255, 255, 255]; for (let y = y1; y < y2; y += 1) for (let x = it.x * 2; x < x2; x += 1) { const c = at(x, y); if (far(c) > far(best)) best = c; } return far(best) < 60 ? '#111111' : hex(best.every(v => v < 45) ? [17, 17, 17] : best); };
        const runs = q => { const c = {}; return merge(q.items.map(it => ({ t: it.t, b: it.f.b, i: it.f.i, c: c[it.f.name + it.s] ??= colour(it), s: Math.round(l.s * 2) / 2 }))); };
        const size = Math.round(l.s * 2) / 2, x = S[0].x, end = S.at(-1).end; let rt = null, rx = null, main = S;
        // Dates often sit in their own column a little short of the edge. They keep the exact place they had.
        if (S.length > 1 && !bullet) { const z = S.at(-1), flush = right - z.end < 3; if (right - z.end < 14 || (DATED.test(z.items.map(i => i.t).join('').trim()) && z.x - left > (right - left) * .4)) { rt = runs(z); main = S.slice(0, -1); if (!flush) rx = z.x - left; } }
        const mainRuns = merge(main.flatMap((q, i) => (i ? [{ ...runs(q)[0], t: '   ' }, ...runs(q)] : runs(q)))); if (!mainRuns.length) continue;
        const mid = (x + end) / 2, align = !rt && !bullet && !(prev && hang(prev, x - left, mainRuns)) && Math.abs(mid - (left + right) / 2) < 7 && x - left > 18 ? 'center' : 'left';
                const gap = prev ? l.y - prev.y : 0, same = prev && !bullet && !prev.b.right && !rt && gap < size * 1.55 && Math.abs(size - prev.b.size) < .6 && (Math.abs(x - prev.x) < 4 || hang(prev, x - left, mainRuns)) && align === 'left' && prev.b.align === 'left' && (prev.end > right - (right - left) * .2 || (/^[a-z(&]/.test(mainRuns[0].t) && hang(prev, x - left, mainRuns))) && prev.b.runs.at(-1).b === mainRuns[0].b && !prev.b.rule;
        if (same) { all.pitch.push(gap / size); const p = prev.b, a = textOf(p); p.runs = merge([...p.runs, { ...mainRuns[0], t: `${/[-/]$/.test(a) ? '' : ' '}${mainRuns[0].t}` }, ...mainRuns.slice(1)]); prev = { ...prev, y: l.y, end }; low = Math.max(low, l.y); continue; }
        // A line drawn under a heading.
        let rule = null; for (let y = Math.round((l.y + 1.5) * 2); y < Math.min(cv.height - 1, (l.y + size * .95) * 2) && !rule; y++) { let run = 0, col = null; for (let q = Math.round(left * 2); q < right * 2; q += 3) { const c = at(q, y); if (far(c) > 90) { run++; col = c; } } if (run * 3 > (right - left) * 2 * .8) rule = hex(col); }
        const b = { runs: mainRuns, right: rt, bullet, indent: Math.max(0, Math.round(x - left)), size, align, before: 0, gap: prev ? gap : 0, was: prev?.b, rule, ...(rx !== null && { rx }), ...(gx !== null && { gx }) }; low = Math.max(low, l.y); all.push(b); prev = { b, y: l.y, x, end };
      }
      all.margin = { l: Math.min(all.margin?.l ?? 999, left), r: Math.min(all.margin?.r ?? 999, W - right), t: n === 1 ? Math.min(all.margin?.t ?? 999, ...g.map(i => i.y - i.s)) : all.margin?.t };
    }
  }
  // How far apart their lines really are, so the copy takes up the same room as the original.
  const P = all.pitch.sort((a, b) => a - b), lh = P.length > 2 ? Math.max(.98, Math.min(1.7, P[P.length >> 1])) : 1.17; for (const b of all) { const w = b.was; if (w) b.before = Math.max(0, Math.min(70, b.gap - w.size * lh + .95 * (w.size - b.size) - (w.rule ? 2.5 : 0))); delete b.was; delete b.gap; }
  await doc.destroy(); const top = Object.values(fonts).filter(f => !f.sym).sort((a, b) => b.n - a.n)[0], name = top?.name || '', clampM = v => Math.max(28, Math.min(80, v ?? 50));
  const font = name.replace(/PSMT|MT$|PS$/g, '').split(/[-,]/)[0].replace(/([a-z])([A-Z])/g, '$1 $2').trim() || 'Calibri';
  return { v: 3, kind: 'pdf', lh, pages, columns, w: Math.round(W), h: Math.round(H), m: { l: clampM(all.margin?.l), r: Math.max(18, clampM(all.margin?.r) - 2.5), t: Math.max(18, Math.min(90, all.margin?.t ?? 50)), b: Math.max(14, Math.min(40, H - low - 6)) }, font: /^(?:g_|f\d|cid)/i.test(font) ? 'Calibri' : font, serif: SERIF.test(name), blocks: mark([...all]) };
}

// ---------- Word ----------
const WNS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
export async function unzip(buf) {
  const u = new Uint8Array(buf), v = new DataView(u.buffer, u.byteOffset, u.length); let e = u.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('not a zip'); const out = []; let p = v.getUint32(e + 16, true);
  for (let n = v.getUint16(e + 10, true); n > 0; n--) { const how = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), at = v.getUint32(p + 42, true), name = new TextDecoder().decode(u.subarray(p + 46, p + 46 + nl)), s = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), raw = u.slice(s, s + size); out.push([name, how === 0 ? raw : new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer())]); p += 46 + nl + xl + cl; }
  return out;
}
const kids = (n, name) => [...(n?.childNodes || [])].filter(c => c.nodeType === 1 && c.localName === name), kid = (n, name) => kids(n, name)[0], val = (n, a = 'val') => n?.getAttributeNS(WNS, a) || n?.getAttribute(`w:${a}`) || null, on = n => !!n && !/^(0|false|none)$/.test(val(n) || '1');
export const paragraphs = xml => [...xml.getElementsByTagNameNS(WNS, 'p')].filter(p => { for (let q = p.parentNode; q; q = q.parentNode) if (/^(Fallback|del|txbxContent)$/.test(q.localName) && q.localName !== 'txbxContent') return false; return true; });
export const runNodes = p => [...p.getElementsByTagNameNS(WNS, 'r')].filter(r => { for (let q = r.parentNode; q && q !== p; q = q.parentNode) if (/^(p|del|Fallback)$/.test(q.localName)) return false; return true; });
export const runText = r => [...r.childNodes].map(c => (c.localName === 't' ? c.textContent : c.localName === 'tab' ? '\t' : /^(br|cr)$/.test(c.localName) ? '\n' : c.localName === 'noBreakHyphen' ? '-' : '')).join('');
export async function fromDocx(buf) {
  const files = await unzip(buf), get = n => { const f = files.find(x => x[0] === n); return f && new DOMParser().parseFromString(new TextDecoder().decode(f[1]), 'application/xml'); }, xml = get('word/document.xml'), sty = get('word/styles.xml'), theme = get('word/theme/theme1.xml'); if (!xml) throw new Error('not a Word file');
  const styles = new Map((sty ? [...sty.getElementsByTagNameNS(WNS, 'style')] : []).map(s => [val(s, 'styleId'), s])), dflt = sty?.getElementsByTagNameNS(WNS, 'rPrDefault')[0], themeFont = k => theme?.getElementsByTagName(k === 'major' ? 'a:majorFont' : 'a:minorFont')[0]?.getElementsByTagName('a:latin')[0]?.getAttribute('typeface');
  const props = (o, rp) => { if (!rp) return o; const b = kid(rp, 'b'), i = kid(rp, 'i'), s = kid(rp, 'sz'), c = kid(rp, 'color'), f = kid(rp, 'rFonts'); if (b) o.b = on(b); if (i) o.i = on(i); if (s) o.s = +val(s) / 2; if (c && /^[0-9a-f]{6}$/i.test(val(c) || '')) o.c = `#${val(c)}`; if (f) { const n = val(f, 'ascii') || val(f, 'hAnsi'), t = val(f, 'asciiTheme'); if (n) o.f = n; else if (t) o.f = themeFont(/major/.test(t) ? 'major' : 'minor') || o.f; } if (kid(rp, 'caps') && on(kid(rp, 'caps'))) o.caps = true; return o; };
  const chain = id => { const out = []; for (let s = styles.get(id), n = 0; s && n < 8; n++, s = styles.get(val(kid(s, 'basedOn')))) out.unshift(s); return out; }, normal = [...styles.values()].find(s => val(s, 'type') === 'paragraph' && val(s, 'default') === '1'), blocks = [], fonts = {};
  paragraphs(xml).forEach((p, i) => {
    const pp = kid(p, 'pPr'), ch = chain(val(kid(pp, 'pStyle')) || (normal && val(normal, 'styleId'))), pps = [...ch.map(s => kid(s, 'pPr')), pp].filter(Boolean), base = ch.reduce((o, s) => props(o, kid(s, 'rPr')), props({ b: false, i: false, c: '#111111', s: 10, f: 'Calibri' }, kid(dflt, 'rPr'))), last = name => pps.map(x => kid(x, name)).filter(Boolean).at(-1);
    const runs = runNodes(p).map(r => { const o = { ...base }, rs = val(kid(kid(r, 'rPr'), 'rStyle')); for (const s of rs ? chain(rs) : []) props(o, kid(s, 'rPr')); props(o, kid(r, 'rPr')); return { ...o, t: clean(runText(r)) }; }).filter(r => r.t); const full = runs.map(r => r.t).join(''); if (!full.trim()) return;
    for (const r of runs) { fonts[r.f] = (fonts[r.f] || 0) + r.t.length; if (r.caps) r.t = r.t.toUpperCase(); } const tidy = a => merge(a.map(({ t, b, i: it, c, s }) => ({ t: t.replace(/\n/g, ' '), b: !!b, i: !!it, c, s })));
    const num = last('numPr'), typed = BULLET.test(full), bullet = (!!num && val(kid(num, 'numId')) !== '0') || typed; let mainR = runs, right = null; const cut = full.lastIndexOf('\t');
    if (cut > 0 && full.slice(cut + 1).trim() && full.slice(0, cut).trim() && !bullet) { let n = 0; mainR = []; right = []; for (const r of runs) { const a = Math.max(0, Math.min(r.t.length, cut - n)); if (a) mainR.push({ ...r, t: r.t.slice(0, a) }); if (a < r.t.length) right.push({ ...r, t: r.t.slice(a) }); n += r.t.length; } right = tidy(right.map(r => ({ ...r, t: r.t.replace(/\t/g, ' ') }))); }
    mainR = tidy(mainR.map(r => ({ ...r, t: r.t.replace(/\t+/g, '   ') }))); if (typed) { mainR[0].t = mainR[0].t.replace(BULLET, ''); }
    const jc = val(last('jc')), sp = last('spacing'), ind = last('ind'), bdr = kid(last('pBdr'), 'bottom'), size = Math.max(...mainR.map(r => r.s));
    blocks.push({ p: i, runs: mainR, right: right?.length ? right : null, bullet, indent: bullet ? Math.max(12, Math.min(40, (+(val(ind, 'left') || val(ind, 'start')) || 360) / 20)) : Math.min(60, Math.max(0, (+(val(ind, 'left') || val(ind, 'start')) || 0) / 20)), size, align: jc === 'center' ? 'center' : /right|end/.test(jc || '') ? 'right' : 'left', before: Math.min(18, (+val(sp, 'before') || 0) / 20), after: Math.min(12, (+val(sp, 'after') || 0) / 20), rule: bdr && !/none|nil/.test(val(bdr)) ? (/^[0-9a-f]{6}$/i.test(val(bdr, 'color') || '') ? `#${val(bdr, 'color')}` : '#333333') : null });
  });
  const sect = [...xml.getElementsByTagNameNS(WNS, 'sectPr')].at(-1), pg = kid(sect, 'pgSz'), mg = kid(sect, 'pgMar'), tw = (n, a, d) => (Math.abs(+val(n, a)) || d) / 20, font = Object.entries(fonts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Calibri', appX = get('docProps/app.xml'), pages = +appX?.getElementsByTagName('Pages')[0]?.textContent || 0;
  for (let i = 1; i < blocks.length; i++) blocks[i].before = Math.max(blocks[i].before, blocks[i - 1].after || 0);
  return { kind: 'docx', pages: Math.min(4, pages), w: tw(pg, 'w', 11906), h: tw(pg, 'h', 16838), m: { l: tw(mg, 'left', 1134), r: tw(mg, 'right', 1134), t: tw(mg, 'top', 1134), b: tw(mg, 'bottom', 1134) }, font, serif: SERIF.test(font), blocks: mark(blocks) };
}

// ---------- the original Word file, kept in this browser so it can be edited in place ----------
const db = () => new Promise((ok, no) => { const r = indexedDB.open('boutique-radar', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
// On a shared computer the file is only held in memory, so it is gone when the tab is.
let held, holding = false; export const holdFile = on => { holding = on; held = undefined; };
export async function keepFile(buf) { if (holding) { held = buf || null; return; } try { const d = await db(); await new Promise((ok, no) => { const t = d.transaction('files', 'readwrite'); if (buf) t.objectStore('files').put(buf, 'cv'); else t.objectStore('files').delete('cv'); t.oncomplete = ok; t.onerror = no; }); d.close(); } catch { /* private window: the Word file is rebuilt instead */ } }
export async function keptFile() { if (holding) return held || null; try { const d = await db(), x = await new Promise((ok, no) => { const r = d.transaction('files').objectStore('files').get('cv'); r.onsuccess = () => ok(r.result); r.onerror = no; }); d.close(); return x || null; } catch { return null; } }
