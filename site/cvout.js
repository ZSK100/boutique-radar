// Shows the tailored CV as a page and saves it as Word or PDF, in the design it arrived in.
import { textOf, paragraphs, runNodes, runText, unzip } from './cvdoc.js';
const face = d => (d.serif ? 'serif' : /arial|helvet|liberation sans|inter|roboto|open ?sans|lato|poppins|montserrat|verdana|tahoma|segoe|source sans|nunito|raleway|aptos/i.test(d.font) ? 'sans' : 'carlito');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]), hex = c => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : '#111111');

// ---------- fitting the page count ----------
const loaded = {};
const vendor = n => (loaded[n] ??= import(`./vendor/${n}.js`));
const styleOf = r => (r.b ? 'Bold' : '') + (r.i ? 'Italic' : '') || 'Regular', files = {};
const fontFile = n => (files[n] ??= fetch(new URL(`./fonts/cv/${n}.ttf`, import.meta.url)).then(r => { if (!r.ok) throw new Error('font'); return r.arrayBuffer(); }));
async function fontsFor(pdf, f, need = ['Regular', 'Bold', 'Italic', 'BoldItalic']) { const out = {}; for (const s of need) out[s] = await pdf.embedFont(await fontFile(`${f}-${s}`), { subset: false }); return out; }
const rulers = {};
/** Measures words with the same fonts the PDF uses. */
const ruler = f => (rulers[f] ??= (async () => {
  const [L, F] = await Promise.all([vendor('pdf-lib'), vendor('fontkit')]), pdf = await L.PDFDocument.create(); pdf.registerFontkit(globalThis.fontkit || F.default || F); const font = await fontsFor(pdf, f), chars = new Set(font.Regular.getCharacterSet()), seen = new Map();
  const safe = t => [...t.replace(/[\t\n]/g, ' ')].map(c => (chars.has(c.codePointAt(0)) ? c : c.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').split('').filter(x => chars.has(x.codePointAt(0))).join(''))).join('');
  return { L, F, safe, width: (t, st, size) => { const k = `${st}|${t}`; if (!seen.has(k)) seen.set(k, font[st].widthOfTextAtSize(t, 100) / 100); return seen.get(k) * size; } };
})());
// Spacing gives way first, then the type by a little: [type size, space between lines, line height]. Past SNUG, wording is put back to its original length before the type gets any smaller.
const STEPS = [[1, 1, 1.22], [1, .8, 1.19], [1, .6, 1.16], [1, .45, 1.13], [.98, .45, 1.13], [.96, .4, 1.12], [.94, .4, 1.11], [.92, .35, 1.1], [.9, .3, 1.09], [.88, .25, 1.08], [.85, .2, 1.06]], SNUG = 6;
const filled = blocks => blocks.filter(b => textOf(b).trim());
function plan(M, doc, blocks, [k, sp, lh0], cuts = new Set()) {
  const lh = doc.lh ? Math.max(.98, doc.lh * lh0 / 1.22) : lh0;
  const wide = doc.w - doc.m.l - doc.m.r, floor = doc.h - doc.m.b + 2, spots = [], starts = [0];
  const wrap = (runs, width) => { const out = [[]]; let x = 0; for (const r of runs) for (const w of M.safe(r.t).split(/(?<=\s)/)) { const s = r.s * k, st = styleOf(r), full = M.width(w, st, s); if (x && x + M.width(w.trimEnd(), st, s) > width + .2) { out.push([]); x = 0; } const last = out.at(-1).at(-1); if (last && last.r === r) { last.t += w; last.w += full; } else out.at(-1).push({ r, t: w, w: full, s }); x += full; } return out; };
  const B = blocks.map(b => { const ind = b.align === 'left' ? b.indent || 0 : 0, rw = b.right && b.rx ? wide - b.rx + 6 : b.right ? b.right.reduce((a, r) => a + M.width(M.safe(r.t), styleOf(r), r.s * k), 0) + 10 : 0, lines = wrap(b.runs, wide - ind - rw), high = b.size * k * lh; return { ind, lines, high, h: lines.length * high + (b.rule ? 2.5 : 0) }; });
  let y = doc.m.t, total = 0; blocks.forEach((b, i) => {
    const gap = i ? b.before * sp : 0, own = B[i].h; let keep = own, n = i; while (blocks[n + 1] && !blocks[n].bullet && (blocks[n].head || blocks[n + 1].bullet)) { n++; keep += blocks[n].before * sp + B[n].h; if (blocks[n].bullet) break; }
    if (i && (cuts.has(i) || y + gap + keep > floor)) { starts.push(i); y = doc.m.t; } else y += gap; total += gap + own; spots.push({ page: starts.length - 1, y, ...B[i] }); y += own;
  });
  return { k, sp, lh, spots, starts, pages: starts.length, total, room: floor - doc.m.t };
}
/** Lays the CV out on exactly as many pages as were uploaded. `step` says how hard that was; `over` means it could not be done. */
export async function layout(doc, all) {
  const M = await ruler(face(doc)), blocks = filled(all), goal = doc.pages || plan(M, doc, filled(doc.blocks), STEPS[0]).pages; let step = 0, p = plan(M, doc, blocks, STEPS[0]); while (p.pages > goal && step < STEPS.length - 1) p = plan(M, doc, blocks, STEPS[++step]);
  if (p.pages < goal) { // Shorter than the original, so the last part starts on its own page.
    const can = blocks.flatMap((b, i) => (i > 1 && !b.bullet && (b.head || !blocks[i - 1].head) ? [i] : [])), at = []; let sum = 0; blocks.forEach((b, i) => { at[i] = sum; sum += b.before + p.spots[i].h; }); const cuts = new Set();
    if (p.pages === goal - 1) { const top = p.starts.at(-1), i = can.filter(c => c > top && at[c] - at[top] < p.room * .9).at(-1); if (i) cuts.add(i); } else for (let n = 1; n < goal; n++) { const i = [...can].sort((a, b) => Math.abs(at[a] - sum * n / goal) - Math.abs(at[b] - sum * n / goal)).find(c => !cuts.has(c)); if (i) cuts.add(i); }
    p = plan(M, doc, blocks, STEPS[0], cuts); p.cut = [...cuts].map(i => blocks[i].id);
  }
  // A shorter version is spread out to end where the original did, instead of leaving a gap at the foot of the page.
  if (doc.kind === 'pdf' && goal === 1 && p.pages === 1) { const want = Math.min(plan(M, doc, filled(doc.blocks), STEPS[0]).total, p.room - 1), slack = blocks.slice(1).reduce((n, b) => n + b.before, 0); if (want > p.total + 2 && slack > 10) { const q = plan(M, doc, blocks, [STEPS[step][0], STEPS[step][1] + Math.min(1.2, (want - p.total) / slack), STEPS[step][2]]); if (q.pages === 1) p = q; } }
  return { ...p, step, goal, over: p.pages > goal, M };
}
/** Puts the longest rewrites back to their original wording until the CV fits comfortably on its pages. */
export async function fit(doc, blocks) {
  const base = await layout(doc, doc.blocks), limit = Math.max(SNUG, base.step), was = new Map(doc.blocks.map(b => [String(b.id), b])), grew = b => (b.changed && was.has(String(b.id)) ? textOf(b).length - textOf(was.get(String(b.id))).length : 0); let L = await layout(doc, blocks), back = 0;
  while ((L.over || L.step > limit) && back < 60) { const b = [...blocks].sort((x, y) => grew(y) - grew(x))[0]; if (!b || grew(b) <= 0) break; blocks = blocks.map(x => (x === b ? was.get(String(b.id)) : x)); back++; L = await layout(doc, blocks); }
  return { blocks, L, back, tight: L.over || L.step > limit };
}

// ---------- on screen ----------
/** `L` is the layout from above. `locked` turns editing off while a suggestion is waiting for a yes. */
export function drawPage(el, doc, blocks, L, locked = false) {
  const { k = 1, sp = 1, lh = doc.lh || 1.22, starts = [0] } = L || {}, u = v => `calc(${(v / doc.w * 100).toFixed(3)}cqw)`, runs = a => a.map(r => `<span style="color:${hex(r.c)};font-size:${u(r.s * k)}${r.b ? ';font-weight:700' : ''}${r.i ? ';font-style:italic' : ''}">${esc(r.t)}</span>`).join('');
  const line = (b, i, first) => `<div class="ln${b.bullet ? ' bu' : ''}${b.changed ? ' new' : ''}${b.prop ? ' prop' : ''}" data-line="${esc(b.id)}" style="font-size:${u(b.size * k)};margin-top:${u(first ? 0 : b.before * sp)};padding-left:${u(b.align === 'left' ? b.indent || 0 : 0)};text-align:${b.align}${b.rule ? `;border-bottom:${u(.8)} solid ${hex(b.rule)};padding-bottom:${u(1.5)}` : ''};line-height:${lh}">${b.prop ? `<em class="flag">${b.prop === 'new' ? 'New' : 'Changed'}</em>` : ''}${b.bullet ? `<i style="font-size:${u(b.size * k * (b.gx != null ? 1.4 : 1))};line-height:${b.gx != null ? (lh / 1.4).toFixed(3) : lh};left:${u(b.gx ?? Math.max(0, (b.indent || 12) - 10))}">•</i>` : ''}<span class="tx"${locked ? '' : ' contenteditable="true" spellcheck="true" role="textbox"'} aria-label="CV line" data-id="${esc(b.id)}">${runs(b.runs)}</span>${b.right ? `<span class="rt"${b.rx ? ` style="width:${u(doc.w - doc.m.l - doc.m.r - b.rx)}"` : ''}>${runs(b.right)}</span>` : ''}</div>`;
  const list = filled(blocks), ends = [...starts.slice(1), list.length]; el.style.fontFamily = `cv-${face(doc)}`;
  el.innerHTML = starts.map((a, n) => `<div class="sheet" style="padding:${u(doc.m.t)} ${u(doc.m.r)} ${u(Math.min(doc.m.b, 30))} ${u(doc.m.l)};min-height:${u(doc.h)}">${list.slice(a, ends[n]).map((b, i) => line(b, a + i, !i)).join('')}</div>`).join('');
}

// ---------- PDF ----------
export async function toPdf(doc, all, title) {
  const plan = await layout(doc, all), { L, F, safe } = plan.M, blocks = filled(all), pdf = await L.PDFDocument.create(); pdf.registerFontkit(globalThis.fontkit || F.default || F); pdf.setTitle(title); pdf.setProducer('Boutique Radar'); pdf.setLanguage('en-GB');
  const font = await fontsFor(pdf, face(doc), [...new Set(['Regular', ...blocks.flatMap(b => [...b.runs, ...(b.right || [])]).map(styleOf)])]), of = r => font[styleOf(r)], rgb = c => L.rgb(...[1, 3, 5].map(i => parseInt(hex(c).slice(i, i + 2), 16) / 255)), wide = doc.w - doc.m.l - doc.m.r, k = plan.k, pages = Array.from({ length: plan.pages }, () => pdf.addPage([doc.w, doc.h]));
  blocks.forEach((b, i) => {
    const s = plan.spots[i], pg = pages[s.page]; s.lines.forEach((l, n) => {
      const y = doc.h - (s.y + n * s.high + b.size * k * .95), len = l.reduce((a, q, i) => a + (i === l.length - 1 ? of(q.r).widthOfTextAtSize(q.t.trimEnd(), q.s) : q.w), 0); let x = doc.m.l + s.ind; if (b.align === 'center') x = doc.m.l + (wide - len) / 2; else if (b.align === 'right') x = doc.w - doc.m.r - len;
      if (b.bullet && !n) pg.drawText('•', { x: doc.m.l + (b.gx ?? Math.max(0, (s.ind || 12) - 10)), y: y - (b.gx != null ? b.size * k * .1 : 0), size: b.size * k * (b.gx != null ? 1.4 : 1), font: font.Regular, color: rgb(b.runs[0].c) });
      for (const q of l) { if (q.t.trim()) pg.drawText(q.t, { x, y, size: q.s, font: of(q.r), color: rgb(q.r.c) }); x += q.w; }
      if (b.right && !n) { const R = b.right.map(r => ({ r, t: safe(r.t), f: of(r), s: r.s * k })); let rx = b.rx ? doc.m.l + b.rx : doc.w - doc.m.r - R.reduce((a, q) => a + q.f.widthOfTextAtSize(q.t, q.s), 0); for (const q of R) { pg.drawText(q.t, { x: rx, y, size: q.s, font: q.f, color: rgb(q.r.c) }); rx += q.f.widthOfTextAtSize(q.t, q.s); } }
    });
    if (b.rule) { const y = doc.h - (s.y + s.lines.length * s.high + 1); pg.drawLine({ start: { x: doc.m.l, y }, end: { x: doc.w - doc.m.r, y }, thickness: .8, color: rgb(b.rule) }); }
  });
  return { blob: new Blob([await pdf.save()], { type: 'application/pdf' }), pages: plan.pages };
}

// ---------- Word ----------
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = d => { let c = ~0; for (const x of d) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
export function zip(files) {
  const enc = new TextEncoder(), parts = [], dir = []; let at = 0;
  const rec = (sig, n, d, c, extra) => { const v = new DataView(new ArrayBuffer(sig === 0x04034b50 ? 30 : 46)); let o = 0; const w2 = x => { v.setUint16(o, x, true); o += 2; }, w4 = x => { v.setUint32(o, x, true); o += 4; }; w4(sig); if (extra !== undefined) w2(20); w2(20); w2(0x800); w2(0); w2(0); w2(0x5c21); w4(c); w4(d.length); w4(d.length); w2(n.length); w2(0); if (extra !== undefined) { w2(0); w2(0); w2(0); w4(0); w4(extra); } return new Uint8Array(v.buffer); };
  for (const [name, data] of files) { const n = enc.encode(name), d = typeof data === 'string' ? enc.encode(data) : data, c = crc(d); dir.push(rec(0x02014b50, n, d, c, at), n); const h = rec(0x04034b50, n, d, c); parts.push(h, n, d); at += h.length + n.length + d.length; }
  const size = dir.reduce((s, x) => s + x.length, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true);
  return new Blob([...parts, ...dir, new Uint8Array(e.buffer)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
const X = s => s.replace(/[\u0000-\u0008\u000b-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Puts the new words into the visitor's own Word file and moves its paragraphs, leaving every style, margin and font alone. */
async function editDocx(buf, blocks, adj) {
  const files = await unzip(buf), part = files.find(f => f[0] === 'word/document.xml'), xml = new DOMParser().parseFromString(new TextDecoder().decode(part[1]), 'application/xml'), ps = paragraphs(xml), body = xml.getElementsByTagNameNS('*', 'body')[0];
  // A line the visitor added copies the paragraph beside it, so it looks the same.
  blocks = blocks.map(b => { if (b.p != null || !ps[b.like]) return b; const c = ps[b.like].cloneNode(true); ps[b.like].after(c); ps.push(c); return { ...b, p: ps.length - 1, changed: true }; });
  const setText = (p, old, next) => {
    const W = p.namespaceURI, rs = runNodes(p).filter(r => runText(r)); let text = next; const typed = rs.map(runText).join('').match(/^\s*[•●▪◦‣·○■□➢❖✓\uf0b7\uf0a7o–\-*]\s+/u)?.[0]; if (typed && !next.startsWith(typed)) text = typed + next;
    const put = (r, t) => { for (const c of [...r.childNodes]) if (/^(t|tab|br|cr|noBreakHyphen|softHyphen)$/.test(c.localName)) r.removeChild(c); if (!t) return; const e = xml.createElementNS(W, 'w:t'); e.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve'); e.textContent = t; r.appendChild(e); };
    let i = 0; for (; i < rs.length - 1 && text.startsWith(runText(rs[i])); i++) text = text.slice(runText(rs[i]).length); const rest = rs.slice(i); if (!rest.length) return; const main = [...rest].sort((a, b) => runText(b).length - runText(a).length)[0]; for (const r of rest) put(r, r === main ? text : '');
  };
  for (const b of blocks) if (b.changed && ps[b.p]) setText(ps[b.p], '', textOf(b));
  // Lists inside a table cell are reordered where they are. Everything at the top level is put back in the new order.
  const top = n => { while (n && n.parentNode !== body) n = n.parentNode; return n; };
  const cells = new Map(); for (const b of blocks) { const p = ps[b.p]; if (p && p.parentNode !== body && b.bullet) { const g = cells.get(p.parentNode) || []; g.push(p); cells.set(p.parentNode, g); } }
  for (const [parent, want] of cells) { const spots = want.map(p => { const m = xml.createComment(''); parent.insertBefore(m, p); return m; }).sort((a, b) => (a.compareDocumentPosition(b) & 4 ? -1 : 1)); want.forEach((p, i) => parent.insertBefore(p, spots[i])); spots.forEach(m => m.remove()); }
  const all = new Set(ps.filter(p => runNodes(p).some(r => runText(r).trim()))), units = [], own = new Map(); let cur = null;
  for (const n of [...body.childNodes]) { if (n.nodeType !== 1 || n.localName === 'sectPr') continue; const has = [...all].some(p => n === p || n.contains(p)); if (has || !cur) { cur = { nodes: [n], has }; units.push(cur); own.set(n, cur); } else cur.nodes.push(n); }
  const order = []; if (units[0] && !units[0].has) order.push(units[0]); for (const b of blocks) { const u = own.get(top(ps[b.p])); if (u && !order.includes(u)) order.push(u); } const sect = [...body.childNodes].find(n => n.localName === 'sectPr') || null; for (const u of units) for (const n of u.nodes) n.remove(); for (const u of order) for (const n of u.nodes) body.insertBefore(n, sect);
  // The original page breaks may now sit in the wrong place, so they go, and one is added only if the CV would otherwise lose a page.
  for (const n of [...xml.getElementsByTagNameNS('*', 'br')]) if ([...n.attributes].some(a => a.localName === 'type' && a.value === 'page')) n.remove(); for (const n of [...xml.getElementsByTagNameNS('*', 'pageBreakBefore')]) n.remove();
  for (const id of adj.cut || []) { const p = ps[blocks.find(b => b.id === id)?.p]; if (!p || p.parentNode !== body) continue; const W = p.namespaceURI; let pp = [...p.childNodes].find(n => n.localName === 'pPr'); if (!pp) p.prepend(pp = xml.createElementNS(W, 'w:pPr')); const after = [...pp.childNodes].findLast(n => /^(pStyle|keepNext|keepLines)$/.test(n.localName)), e = xml.createElementNS(W, 'w:pageBreakBefore'); if (after) after.after(e); else pp.prepend(e); }
  let out = new XMLSerializer().serializeToString(xml); const [k, sp, lh] = adj.scale, squeeze = t => { let s = t; if (k < 1) s = s.replace(/(<w:szC?s? w:val=")(\d+)"/g, (_, a, n) => `${a}${Math.max(14, Math.floor(n * k))}"`); if (sp < 1) s = s.replace(/<w:spacing [^>]*>/g, m => m.replace(/(w:(?:before|after)=")(\d+)"/g, (_, a, n) => `${a}${Math.round(n * sp)}"`).replace(/(w:line=")(\d+)"/, (_, a, n) => `${a}${Math.round(n * lh / 1.22)}"`)); return s; };
  part[1] = new TextEncoder().encode(squeeze(out)); const st = files.find(f => f[0] === 'word/styles.xml'); if (st && (k < 1 || sp < 1)) st[1] = new TextEncoder().encode(squeeze(new TextDecoder().decode(st[1]))); return zip(files);
}
/** Rebuilds a Word file in the look of the PDF it came from. */
function newDocx(doc, blocks, L) {
  const { k, sp, lh } = L, cuts = new Set(L.starts.slice(1));
  const tw = v => Math.round(v * 20), wide = tw(doc.w - doc.m.l - doc.m.r), run = r => `<w:r><w:rPr><w:rFonts w:ascii="${X(doc.font)}" w:hAnsi="${X(doc.font)}" w:cs="${X(doc.font)}"/>${r.b ? '<w:b/>' : ''}${r.i ? '<w:i/>' : ''}<w:color w:val="${hex(r.c).slice(1)}"/><w:sz w:val="${Math.round(r.s * k * 2)}"/></w:rPr><w:t xml:space="preserve">${X(r.t)}</w:t></w:r>`;
  const body = blocks.map((b, i) => `<w:p><w:pPr>${b.head ? '<w:keepNext/>' : ''}<w:keepLines/>${cuts.has(i) ? '<w:pageBreakBefore/>' : ''}${b.bullet ? '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>' : ''}${b.rule ? `<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="${hex(b.rule).slice(1)}"/></w:pBdr>` : ''}${b.right ? `<w:tabs>${b.rx ? `<w:tab w:val="left" w:pos="${tw(b.rx)}"/>` : `<w:tab w:val="right" w:pos="${wide}"/>`}</w:tabs>` : ''}<w:spacing w:before="${i && !cuts.has(i) ? tw(b.before * sp) : 0}" w:after="0" w:line="${tw(b.size * k * lh)}" w:lineRule="exact"/>${b.indent && b.align === 'left' ? `<w:ind w:left="${tw(b.indent)}"${b.bullet ? ` w:hanging="${tw(b.gx != null ? Math.max(6, b.indent - b.gx) : Math.min(10, b.indent))}"` : ''}/>` : ''}<w:jc w:val="${b.align}"/></w:pPr>${b.runs.map(run).join('')}${b.right ? `<w:r><w:tab/></w:r>${b.right.map(run).join('')}` : ''}</w:p>`).join('');
  const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', N = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"', T = 'application/vnd.openxmlformats-officedocument.wordprocessingml.', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  return zip([['[Content_Types].xml', `${H}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${T}document.main+xml"/><Override PartName="/word/numbering.xml" ContentType="${T}numbering+xml"/></Types>`],
    ['_rels/.rels', `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="${R}/officeDocument" Target="word/document.xml"/></Relationships>`],
    ['word/_rels/document.xml.rels', `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="${R}/numbering" Target="numbering.xml"/></Relationships>`],
    ['word/numbering.xml', `${H}<w:numbering ${N}><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="280" w:hanging="200"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`],
    ['word/document.xml', `${H}<w:document ${N}><w:body>${body}<w:sectPr><w:pgSz w:w="${tw(doc.w)}" w:h="${tw(doc.h)}"/><w:pgMar w:top="${tw(doc.m.t)}" w:right="${tw(doc.m.r)}" w:bottom="${tw(Math.max(18, doc.m.b - 16))}" w:left="${tw(doc.m.l)}" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>`]]);
}
/** For the visitor's own Word file we cannot see Word's page breaks, so the new version is kept no taller than the original was. */
async function squeezeFor(doc, blocks, L) { const at = (b, s) => plan(L.M, doc, b, s), room = L.room * L.goal, target = Math.max(at(filled(doc.blocks), STEPS[0]).total, room * .9); return STEPS.find(s => at(blocks, s).total <= target) || STEPS.at(-1); }
export async function toWord(doc, all, original) {
  const plain = { k: 1, sp: 1, lh: 1.22, starts: [0] }, L = await layout(doc, all).catch(() => plain), blocks = filled(all); if (doc.kind === 'docx' && original) try { return await editDocx(original, blocks, { cut: L.cut, scale: L.M ? await squeezeFor(doc, blocks, L) : STEPS[0] }); } catch { /* rebuild it instead */ } return newDocx(doc, blocks, L);
}
