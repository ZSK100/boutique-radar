// Turns each plain dropdown into a styled one. The real <select> stays underneath and holds the value, so the rest of the site is unchanged.
const native = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
let n = 0, open = null;
const labelOf = s => s.getAttribute('aria-label') || [...(s.closest('label')?.childNodes || [])].filter(x => x.nodeType === 3).map(x => x.textContent.trim()).join(' ');
function upgrade(s) {
  if (s.hidden || s.dataset.nice) return; s.dataset.nice = 1;
  const id = `pick-${++n}`, box = document.createElement('span'), btn = document.createElement('button'), list = document.createElement('span'), name = labelOf(s); let at = -1, typed = '', timer;
  box.className = 'pick'; btn.type = 'button'; btn.className = 'pick-btn'; list.className = 'pick-list'; list.id = id; list.popover = 'auto'; list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', name);
  for (const [k, v] of Object.entries({ role: 'combobox', 'aria-haspopup': 'listbox', 'aria-expanded': 'false', 'aria-controls': id })) btn.setAttribute(k, v);
  s.before(box); box.append(btn, s, list); s.tabIndex = -1; s.setAttribute('aria-hidden', 'true');
  const items = () => [...list.children], choices = () => [...s.options].filter(o => o.value || !('prompt' in s.dataset));
  const paint = () => { const o = s.selectedOptions[0]; btn.textContent = o?.textContent || ''; btn.dataset.tone = o?.dataset.tone || ''; btn.classList.toggle('empty-pick', !native.get.call(s)); btn.setAttribute('aria-label', `${name}: ${btn.textContent}`); };
  const mark = i => { const a = items(); if (!a.length) return; at = Math.max(0, Math.min(a.length - 1, i)); a.forEach((x, k) => x.classList.toggle('at', k === at)); btn.setAttribute('aria-activedescendant', a[at].id); a[at].scrollIntoView({ block: 'nearest' }); };
  const place = () => {
    const r = btn.getBoundingClientRect(), below = innerHeight - r.bottom - 14, above = r.top - 14, up = below < Math.min(260, list.scrollHeight) && above > below, w = Math.min(Math.max(r.width, 170), innerWidth - 16);
    Object.assign(list.style, { width: `${w}px`, left: `${Math.max(8, Math.min(r.left, innerWidth - w - 8))}px`, maxHeight: `${Math.min(340, up ? above : below)}px`, top: up ? 'auto' : `${r.bottom + 6}px`, bottom: up ? `${innerHeight - r.top + 6}px` : 'auto' });
  };
  const show = () => {
    list.replaceChildren(...choices().map((o, i) => { const x = document.createElement('span'), m = o.textContent.match(/^(.*) \((\d+)\)$/); x.setAttribute('role', 'option'); x.id = `${id}-${i}`; x.dataset.i = o.index; if (o.dataset.tone) x.dataset.tone = o.dataset.tone; x.setAttribute('aria-selected', o.selected); x.append(m ? m[1] : o.textContent); if (m) { const c = document.createElement('small'); c.textContent = m[2]; x.append(c); } return x; }));
    list.showPopover(); place(); mark(Math.max(0, choices().findIndex(o => o.selected)));
  };
  const hide = () => { if (list.matches(':popover-open')) list.hidePopover(); };
  const choose = i => { const o = s.options[items()[i]?.dataset.i]; hide(); btn.focus(); if (!o || o.selected) return; s.selectedIndex = o.index; paint(); s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); };
  // Code elsewhere sets select.value directly, so repaint when it does.
  Object.defineProperty(s, 'value', { configurable: true, get() { return native.get.call(s); }, set(v) { native.set.call(s, v); paint(); } });
  new MutationObserver(paint).observe(s, { childList: true }); s.addEventListener('focus', () => btn.focus());
  let wasOpen = false; btn.addEventListener('pointerdown', () => { wasOpen = open === list; });
  btn.addEventListener('click', e => { e.preventDefault(); if (wasOpen) { wasOpen = false; hide(); } else if (list.matches(':popover-open')) hide(); else show(); });
  list.addEventListener('toggle', e => { const on = e.newState === 'open'; btn.setAttribute('aria-expanded', on); if (on) open = list; else { if (open === list) open = null; btn.removeAttribute('aria-activedescendant'); } });
  list.addEventListener('pointermove', e => { const i = items().indexOf(e.target.closest('[role=option]')); if (i >= 0 && i !== at) mark(i); });
  list.addEventListener('mousedown', e => e.preventDefault());
  list.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); const i = items().indexOf(e.target.closest('[role=option]')); if (i >= 0) choose(i); });
  btn.addEventListener('keydown', e => {
    const on = list.matches(':popover-open'), k = e.key;
    if (!on) { if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(k)) { e.preventDefault(); show(); } return; }
    if (k === 'ArrowDown') mark(at + 1); else if (k === 'ArrowUp') mark(at - 1); else if (k === 'Home') mark(0); else if (k === 'End') mark(1e4); else if (k === 'Enter' || (k === ' ' && !typed)) choose(at);
    else if (k === 'Escape') { e.stopPropagation(); hide(); } else if (k === 'Tab') { hide(); return; }
    else if (k.length === 1 && !e.metaKey && !e.ctrlKey) { typed += k.toLowerCase(); clearTimeout(timer); timer = setTimeout(() => { typed = ''; }, 700); const i = items().findIndex(x => x.textContent.toLowerCase().replace('£', '').startsWith(typed.replace('£', ''))); if (i >= 0) mark(i); } else return;
    e.preventDefault();
  });
  paint();
}
/** Very old browsers have no popovers, so they keep the standard dropdown. */
export function niceSelects(root = document) { if ('popover' in HTMLElement.prototype) root.querySelectorAll('select').forEach(upgrade); }
addEventListener('scroll', e => { if (open && e.target !== open) open.hidePopover(); }, true);
addEventListener('resize', () => open?.hidePopover());
