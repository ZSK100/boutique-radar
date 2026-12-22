// Reads a CV file in the browser. The file is never uploaded anywhere.
let mammothLoading;
const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('The Word reader did not load. Try a PDF, or paste the text.')); document.head.append(s); });
export async function readCv(file) {
  if (file.size > 10 * 1024 * 1024) throw new Error('That file is over 10 MB. Export a smaller PDF, or paste the text.');
  const name = file.name.toLowerCase(); let text = '';
  if (name.endsWith('.pdf') || file.type === 'application/pdf') {
    const pdf = await import('./vendor/pdf.js'); pdf.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf.worker.js', import.meta.url).href;
    let doc; try { doc = await pdf.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise; } catch (e) { throw new Error(e?.name === 'PasswordException' ? 'That PDF is password protected. Save a copy without the password.' : 'That PDF could not be opened. Try saving it again, or paste the text.'); }
    for (let n = 1; n <= Math.min(doc.numPages, 12); n++) { let y = null; for (const it of (await (await doc.getPage(n)).getTextContent()).items) { if (typeof it.str !== 'string') continue; const ny = it.transform[5]; if (y !== null && Math.abs(ny - y) > 2) text += '\n'; text += it.str; if (it.hasEOL) text += '\n'; y = ny; } text += '\n'; }
    await doc.destroy();
  } else if (name.endsWith('.docx')) {
    if (!window.mammoth) await (mammothLoading ??= script(new URL('./vendor/mammoth.js', import.meta.url).href));
    try { text = (await window.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value; } catch { throw new Error('That Word file could not be opened. Save it as a PDF and try again.'); }
  } else if (name.endsWith('.txt') || file.type.startsWith('text/')) text = await file.text();
  else throw new Error('Use a PDF, a Word .docx file or plain text.');
  text = text.replace(/\u0000/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  if (text.length < 80) throw new Error('There is no readable text in that file. It may be a scanned picture, so paste the text instead.');
  return text;
}
