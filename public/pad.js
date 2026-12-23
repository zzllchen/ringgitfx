// Our own number pad, in place of the phone's keyboard. Computers keep their own keyboard.
const $ = id => document.getElementById(id), root = document.documentElement, EASE = 'cubic-bezier(.22,1,.36,1)';
const touch = matchMedia('(hover:none) and (pointer:coarse)'), calm = matchMedia('(prefers-reduced-motion: reduce)');

/** `id`: the figure being changed. `fresh`: it was only just tapped, so the first key starts a new one. */
export const pad = { id: null, fresh: false };
/** True while a figure is being typed, so a new rate must not write over it. */
export const busy = id => document.activeElement === $(id) || (pad.id === id && !pad.fresh);
/** Shows the cursor behind the figure, and the figure in grey while it is fresh. */
export function drawPad() {
  if (!pad.id) return;
  const el = $(pad.id); el.classList.toggle('fresh', pad.fresh); el.parentNode.querySelector('.mark span').textContent = el.value;
}

/** Makes a change of layout glide instead of jump. */
function glide(change) {
  const parts = [...document.querySelectorAll('body[data-view=convert] #view-convert > *')], look = () => parts.map(e => e.getBoundingClientRect()), before = look();
  change();
  if (calm.matches) return;
  const zoom = +getComputedStyle(document.body).zoom || 1;
  look().forEach((now, i) => {
    if (!now.height) return;
    const by = (before[i].top - now.top) / zoom;
    if (!before[i].height) parts[i].animate([{ opacity: 0 }, {}], { duration: 300 });
    else if (Math.abs(by) > 1) parts[i].animate([{ transform: `translateY(${by}px)` }, {}], { duration: 320, easing: EASE });
  });
}

/**
 * `figures`: for each input, `zone` (what to tap), `typed` (a key changed it), `left` (finished) and `see` (what should stay in view).
 * In a list, `next` gives the one to go to after it, and the pad's tick becomes an arrow. `passed`: the arrow or tick was pressed on it.
 */
export function setUpPad(figures) {
  const keys = $('pad'), many = $('many');
  const open = id => {
    if (pad.id === id) { pad.fresh = false; drawPad(); return; } // a second tap: carry on with the figure that is there
    const was = pad.id; if (was) finish(was);
    pad.id = id; pad.fresh = $(id).value !== ''; many.value = many.textContent = /amount/.test(id) ? '000' : '00';
    const list = figures[id].next; keys.classList.toggle('more', Boolean(list?.())); $(id).parentNode.classList.add('on');
    glide(() => { root.dataset.pad = list ? 'list' : id; figures[id].see.scrollIntoView({ block: 'nearest', behavior: list && !calm.matches ? 'smooth' : 'auto' }); }); drawPad();
  };
  const finish = id => { pad.id = null; $(id).classList.remove('fresh'); $(id).parentNode.classList.remove('on'); figures[id].left?.(); };
  const close = () => { stop(); if (!pad.id) return; const was = pad.id; glide(() => { delete root.dataset.pad; }); finish(was); };
  const press = k => {
    if (!pad.id) return;
    if (k === 'next' || k === 'done') figures[pad.id].passed?.();
    if (k === 'next') { open(figures[pad.id].next()); $('say').textContent = `${$(pad.id).getAttribute('aria-label')} ${$(pad.id).value}`; return; }
    if (k === 'done') { close(); return; }
    const el = $(pad.id), now = el.value;
    el.value = k === 'clear' ? '' : k === 'delete' ? now.slice(0, -1) : (pad.fresh ? '' : now) + k;
    pad.fresh = false; figures[pad.id].typed(el); drawPad();
    el.parentNode.querySelector('.mark i').getAnimations?.().forEach(a => { a.currentTime = 0; }); // the cursor stays lit while typing
  };

  let held, hold, mine = 0; const stop = () => { clearTimeout(hold); clearInterval(hold); };
  keys.addEventListener('pointerdown', e => {
    const key = e.target.closest('button'); if (!key || e.button) return;
    const mouse = e.pointerType === 'mouse'; held = mouse ? key : null; mine = mouse ? 0 : Date.now(); press(key.value);
    if (!calm.matches) key.animate([{ backgroundColor: 'var(--press)', transform: 'scale(.95)' }, {}], { duration: 280, easing: 'ease-out' });
    stop(); if (key.value === 'delete') hold = setTimeout(() => { hold = setInterval(press, 80, 'delete'); }, 450); // keep it down to clear quickly
  });
  // A touch already did its work above. The click that follows must do nothing: by then the pad may be gone, and it would press what was under it
  keys.addEventListener('touchstart', e => { if (e.cancelable && Date.now() - mine < 600) e.preventDefault(); }, { passive: false });
  addEventListener('pointerdown', e => { if (!keys.contains(e.target)) mine = 0; }, true);
  addEventListener('click', e => { if (Date.now() - mine < 600) { mine = 0; e.preventDefault(); e.stopImmediatePropagation(); } }, true); // the page was still gliding, so the phone sent it anyway
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, stop);
  keys.addEventListener('click', e => { const key = e.target.closest('button'); if (key && key !== held) press(key.value); held = null; }); // screen readers send only this
  keys.addEventListener('contextmenu', e => e.preventDefault());

  for (const [id, { zone }] of Object.entries(figures)) {
    zone.addEventListener('click', e => { if (touch.matches && !e.target.closest('.cur, button')) { e.preventDefault(); open(id); } });
    $(id).addEventListener('focus', () => { if (touch.matches) { $(id).blur(); if (pad.id !== id) open(id); } });
  }
  const elsewhere = at => pad.id && at.closest && !at.closest('#pad, #swap') && (at.closest('.cur') || !Object.values(figures).some(f => f.zone.contains(at)));
  addEventListener('pointerup', e => { if (elsewhere(e.target) && !e.target.closest('button, a')) close(); }); // a tap anywhere else puts the pad away
  addEventListener('click', e => { if (elsewhere(e.target)) close(); }, true); // on a button only once the tap has landed: closing moves the page
  addEventListener('keydown', e => { // a tablet with a keyboard
    if (!pad.id || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = /^[\d.]$/.test(e.key) ? e.key : { Backspace: 'delete', Enter: keys.classList.contains('more') ? 'next' : 'done', Escape: 'done' }[e.key];
    if (k && !(e.key === 'Enter' && e.target.closest?.('button, a'))) { e.preventDefault(); press(k); }
  });
  const fit = () => { for (const id in figures) $(id).readOnly = touch.matches; if (!touch.matches) close(); };
  touch.addEventListener?.('change', fit); fit();
  return close;
}
