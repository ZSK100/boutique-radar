// Opens the CV file a visitor chose. The file itself never leaves the browser.
import { fromPdf, fromDocx, fromText, plain, keepFile } from './cvdoc.js';
export async function readCv(file) {
  if (file.size > 10 * 1024 * 1024) throw new Error('That file is over 10 MB. Export a smaller PDF, or paste the text.');
  const name = file.name.toLowerCase(), buf = await file.arrayBuffer(); let doc; await keepFile(null);
  if (name.endsWith('.pdf') || file.type === 'application/pdf') {
    const pdf = await import('./vendor/pdf.js'); pdf.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf.worker.js', import.meta.url).href;
    try { doc = await fromPdf(new Uint8Array(buf.slice(0)), pdf); await keepFile(buf); } catch (e) { throw new Error(e?.name === 'PasswordException' ? 'That PDF is password protected. Save a copy without the password.' : 'That PDF could not be opened. Try saving it again, or paste the text.'); }
  } else if (name.endsWith('.docx')) { try { doc = await fromDocx(buf.slice(0)); await keepFile(buf); } catch { throw new Error('That Word file could not be opened. Save it as a PDF and try again.'); } }
  else if (name.endsWith('.txt') || file.type.startsWith('text/')) doc = fromText(await file.text()); else throw new Error('Use a PDF, a Word .docx file or plain text.');
  const text = plain(doc.blocks).trim(); if (text.length < 80) throw new Error('There is no readable text in that file. It may be a scanned picture, so paste the text instead.');
  return { text, doc };
}
