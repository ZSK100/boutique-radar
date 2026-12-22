const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', pound: '£', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', bull: '•', hellip: '…', euro: '€', middot: '·', eacute: 'é' };
export const decode = s => String(s ?? '').replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
  if (e[0] === '#') { const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; }
  return ENT[e.toLowerCase()] ?? m;
});
/** HTML to readable plain text. Output is only ever shown with textContent, never as markup. */
export function toText(html) {
  return decode(String(html ?? '')
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<li[^>]*>\s*(?:<p[^>]*>)?/gi, '\n• ').replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|ul|ol|tr|section)>/gi, '\n\n').replace(/<[^>]+>/g, ''))
    .replace(/\r/g, '').replace(/[ \t\u00a0]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').replace(/\n\n(?=• )/g, '\n').trim();
}
export const links = html => [...String(html ?? '').matchAll(/href=["']?(https?:\/\/[^"' >]+)/gi)].map(m => decode(m[1]));
export const slugify = s => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const londonToday = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(d);
export const isoDay = v => { if (!v) return null; const d = new Date(v); return isNaN(d) ? null : londonToday(d); };
