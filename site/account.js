// Accounts are optional. Google Firebase holds the sign-in and one private copy of what the visitor has saved.
// Passwords go straight to Firebase over a secure connection. We never see or keep them.
import * as config from './config.js';

const A = config.ACCOUNTS || null, AUTH = A?.auth || 'https://identitytoolkit.googleapis.com', TOKEN = A?.token || 'https://securetoken.googleapis.com', DB = A?.db || 'https://firestore.googleapis.com';
const ME = 'boutique-radar:me', BASE = () => `projects/${A.project}/databases/(default)/documents`, PIECE = 700000, MOST = 8;
export const hasAccounts = !!(A?.key && A?.project), contact = A?.contact || '';

const read = box => { try { return JSON.parse(box.getItem(ME) || 'null'); } catch { return null; } };
let state = { rev: '', parts: 0, files: 0, fileId: '' };
let me = null, keepIn = true, token = '', until = 0;
try { me = read(sessionStorage); if (me) keepIn = false; else me = read(localStorage); } catch { /* storage blocked: signed out */ }
if (!hasAccounts) me = null; if (me?.at) state = me.at;
export const user = () => me && { uid: me.uid, email: me.email, stays: keepIn };
/** Someone who does not tick "keep me logged in" leaves nothing behind on this computer once the tab is closed. */
export const shelf = () => (me && !keepIn ? sessionStorage : localStorage);
const remember = () => { try { localStorage.removeItem(ME); sessionStorage.removeItem(ME); if (me) (keepIn ? localStorage : sessionStorage).setItem(ME, JSON.stringify(me)); } catch { /* this visit only */ } };

export class AccountError extends Error { constructor(code) { super(code); this.code = code; } }
async function call(url, body, { form = false, auth = '', method = 'POST' } = {}) {
  let r; try { r = await fetch(url, { method, headers: { ...(body && { 'content-type': form ? 'application/x-www-form-urlencoded' : 'application/json' }), ...(auth && { authorization: `Bearer ${auth}` }) }, ...(body && { body: form ? new URLSearchParams(body).toString() : JSON.stringify(body) }), signal: AbortSignal.timeout(20000) }); } catch { throw new AccountError('offline'); }
  const d = await r.json().catch(() => ({})); if (r.ok) return d; const e = (Array.isArray(d) ? d[0] : d)?.error || {}; throw new AccountError(String(e.status && (r.status !== 400 || /FAILED_PRECONDITION|ABORTED|ALREADY_EXISTS/.test(e.status)) && e.status !== 'INVALID_ARGUMENT' ? e.status : e.message || r.status).split(/\s*:\s/)[0].trim());
}
const words = { EMAIL_EXISTS: 'You already have an account with that email. Log in instead.', INVALID_LOGIN_CREDENTIALS: 'That email and password don’t match. Check them, or reset your password.', INVALID_PASSWORD: 'That email and password don’t match. Check them, or reset your password.', EMAIL_NOT_FOUND: 'That email and password don’t match. Check them, or reset your password.', INVALID_EMAIL: 'That email address doesn’t look right.', MISSING_EMAIL: 'Enter your email address.', WEAK_PASSWORD: 'Use at least 8 characters for your password.', PASSWORD_DOES_NOT_MEET_REQUIREMENTS: 'Try a stronger password, with letters and numbers.', TOO_MANY_ATTEMPTS_TRY_LATER: 'Too many tries. Wait a few minutes, then try again.', USER_DISABLED: 'This account has been switched off.', offline: 'We couldn’t connect. Check your internet and try again.', RESOURCE_EXHAUSTED: 'Accounts are busy today. Your work is still saved in this browser.', full: 'Your account is full, so your newest changes are only saved in this browser.' };
export const explain = e => words[e?.code] || 'Something went wrong on our side. Please try again in a minute.';

const auth = (what, body) => call(`${AUTH}/v1/accounts:${what}?key=${A.key}`, body);
function take(d, stays) { if (me?.uid !== d.localId) state = { rev: '', parts: 0, files: 0, fileId: '' }; me = { at: state, uid: d.localId, email: d.email, refresh: d.refreshToken }; keepIn = stays; token = d.idToken; until = Date.now() + (Number(d.expiresIn) - 90) * 1000; remember(); }
export async function signUp(email, password, stays) { if (password.length < 8) throw new AccountError('WEAK_PASSWORD'); take(await auth('signUp', { email: email.trim(), password, returnSecureToken: true }), stays); }
export async function signIn(email, password, stays) { take(await auth('signInWithPassword', { email: email.trim(), password, returnSecureToken: true }), stays); }
export const resetPassword = email => auth('sendOobCode', { requestType: 'PASSWORD_RESET', email: email.trim() }).catch(e => { if (e.code !== 'EMAIL_NOT_FOUND') throw e; }); // never say whether an address has an account
export function forgetMe() { me = null; token = ''; until = 0; state = { rev: '', parts: 0, files: 0, fileId: '' }; remember(); }
let asking = null;
async function pass() {
  if (!me) throw new AccountError('signed out'); if (token && Date.now() < until) return token;
  asking ||= call(`${TOKEN}/v1/token?key=${A.key}`, { grant_type: 'refresh_token', refresh_token: me.refresh }, { form: true }).then(d => { token = d.id_token; until = Date.now() + (Number(d.expires_in) - 90) * 1000; if (me && d.refresh_token) { me.refresh = d.refresh_token; remember(); } return token; }).catch(e => { throw /TOKEN_EXPIRED|USER_NOT_FOUND|USER_DISABLED|INVALID_REFRESH_TOKEN|INVALID_GRANT/i.test(e.code) ? new AccountError('ended') : e; }).finally(() => { asking = null; });
  return asking;
}

// ---------- packing: everything is squeezed into a few pieces, because one record can only hold 1 MB ----------
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); }, bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const through = async (u, S) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(S)).arrayBuffer());
export async function pack(o) { const u = new TextEncoder().encode(JSON.stringify(o)); return typeof CompressionStream === 'function' ? `z${b64(await through(u, new CompressionStream('gzip')))}` : `p${b64(u)}`; }
export async function unpack(s) { const u = bytes(s.slice(1)); return JSON.parse(new TextDecoder().decode(s[0] === 'z' ? await through(u, new DecompressionStream('gzip')) : u)); }
const cut = s => { const out = []; for (let i = 0; i < s.length; i += PIECE) out.push(s.slice(i, i + PIECE)); return out; };

// ---------- the private copy ----------
const now = s => { state = s; if (me) { me.at = s; remember(); } };
export const storedFile = () => state.fileId;
const at = p => `${BASE()}/users/${me.uid}${p ? `/box/${p}` : ''}`, num = f => Number(f?.integerValue || 0);
async function many(names, t) { if (!names.length) return []; const d = await call(`${DB}/v1/${BASE()}:batchGet`, { documents: names.map(at) }, { auth: t }), by = new Map(d.map(x => [x.found?.name, x.found?.fields?.d?.stringValue])); return names.map(n => by.get(at(n)) ?? null); }
/** { state, file } from the account, or null when there is nothing there yet. `since` skips the download when nothing has moved. */
export async function pull({ since = false, withFile = true } = {}) {
  const t = await pass(), d = await call(`${DB}/v1/${BASE()}:batchGet`, { documents: [at()] }, { auth: t }), doc = d[0]?.found; if (!doc) { if (state.rev) { until = 0; await pass(); } /* gone: was the account deleted on another device? */ now({ rev: '', parts: 0, files: 0, fileId: '' }); return null; }
  if (since && doc.updateTime === state.rev) return { same: true }; const n = num(doc.fields.parts), f = num(doc.fields.files), id = doc.fields.fileId?.stringValue || '', got = await many(Array.from({ length: n }, (_, i) => `main${i}`), t); if (got.some(x => x === null)) throw new AccountError('incomplete');
  let file = null; if (f && withFile) { const p = await many(Array.from({ length: f }, (_, i) => `file${i}`), t); if (p.every(Boolean)) file = bytes(p.join('')).buffer; }
  const out = await unpack(got.join('')); now({ rev: doc.updateTime, parts: n, files: f, fileId: id }); return { state: out, file, fileId: id };
}
/** Saves everything in one go. Throws 'moved' if another device saved first, so nothing is overwritten by mistake. `file` undefined leaves the stored CV file alone. */
export async function push(o, file, fileId = '') {
  const t = await pass(), main = cut(await pack(o)), f = file === undefined ? null : file ? cut(b64(new Uint8Array(file))) : []; if (main.length > MOST || (f && f.length > MOST)) { if (f?.length > MOST) return push(o, null, fileId); throw new AccountError('full'); }
  const files = f ? f.length : state.files, put = (n, d) => ({ update: { name: at(n), fields: { d: { stringValue: d } } } }), gone = [];
  for (let i = main.length; i < state.parts; i++) gone.push({ delete: at(`main${i}`) }); if (f) for (let i = f.length; i < state.files; i++) gone.push({ delete: at(`file${i}`) });
  const writes = [{ update: { name: at(), fields: { parts: { integerValue: String(main.length) }, files: { integerValue: String(files) }, fileId: { stringValue: String(fileId || '') }, saved: { integerValue: String(Date.now()) } } }, currentDocument: state.rev ? { updateTime: state.rev } : { exists: false } }, ...main.map((d, i) => put(`main${i}`, d)), ...(f || []).map((d, i) => put(`file${i}`, d)), ...gone];
  try { const r = await call(`${DB}/v1/${BASE()}:commit`, { writes }, { auth: t }); now({ rev: r.writeResults?.[0]?.updateTime || r.commitTime, parts: main.length, files, fileId: String(fileId || '') }); } catch (e) { if (/FAILED_PRECONDITION|ALREADY_EXISTS|NOT_FOUND|ABORTED/.test(e.code) || /does not match the required base version|already exists/i.test(e.message)) throw new AccountError('moved'); throw e; }
}
/** Deletes the private copy and then the account itself. Needs the password again, so nobody can do it from an unlocked laptop. */
export async function removeAccount(password) {
  const d = await auth('signInWithPassword', { email: me.email, password, returnSecureToken: true }); take(d, keepIn); await pull({ withFile: false }).catch(e => { if (e.code === 'offline') throw e; });
  const names = ['', ...Array.from({ length: MOST }, (_, i) => `main${i}`), ...Array.from({ length: MOST }, (_, i) => `file${i}`)]; await call(`${DB}/v1/${BASE()}:commit`, { writes: names.map(n => ({ delete: at(n) })) }, { auth: d.idToken }); await auth('delete', { idToken: d.idToken }); forgetMe();
}

/** Joins what is in this browser with what is in the account. Nothing saved in either place is lost. The newer CV wins. */
export function join(here, there) {
  if (!there) return { out: here || {}, newer: true }; const L = here || {}, both = k => ({ ...(there[k] || {}), ...(L[k] || {}) }), newer = !!(L.doc || L.profile?.cv) && (!(there.doc || there.profile?.cv) || (L.cvAt || 0) > (there.cvAt || 0)), cv = newer ? L : there, out = { ...there, ...L };
  for (const k of ['saved', 'applied', 'track', 'emailed']) out[k] = both(k); out.mine = both('mine'); out.mail = both('mail'); out.doc = cv.doc || null; out.cvAt = cv.cvAt || 0; out.cvs = newer ? L.cvs || {} : { ...(there.cvs || {}), ...(L.cvAt && L.cvAt === there.cvAt ? L.cvs || {} : {}) };
  const { cv: text, file, ...grades } = cv.profile || {}, other = Object.fromEntries(Object.entries((newer ? there : L).profile || {}).filter(([k, v]) => v && k !== 'cv' && k !== 'file')); out.profile = { ...other, ...Object.fromEntries(Object.entries(grades).filter(([, v]) => v)), ...(text && { cv: text }), ...(file && { file }) };
  const S = [L.seen, there.seen].filter(Boolean).sort((a, b) => (b.last || 0) - (a.last || 0))[0]; if (S) out.seen = S; return { out, newer };
}
