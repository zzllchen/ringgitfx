// Our own currency list, in place of the browser's menu: a sheet from the bottom on phones, a card beside the currency on larger screens.
const $ = id => document.getElementById(id), root = document.documentElement;
const wide = matchMedia('(min-width:561px) and (min-height:501px)');
const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';

/** `sides`: for each currency button, `now` (the code it shows), `codes` (what to offer) and `pick` (one was chosen). Returns a function that closes the list. */
export function setUpPicker(sides, flag, name) {
  const sheet = $('sheet'), list = $('choices'), rows = () => [...list.children];
  let side = null, back = null;

  const place = () => { // under the box it belongs to and as wide; the rows close up, then the card moves up, where the screen ends first
    if (!side) return;
    sheet.style.left = sheet.style.top = sheet.style.width = ''; list.style.removeProperty('--row');
    if (!wide.matches) return;
    const box = $(`${side}-cur`).closest('.box, .set'), at = box.getBoundingClientRect(), zoom = at.width / box.offsetWidth || 1, end = innerHeight / zoom - 12;
    const page = document.querySelector('header').getBoundingClientRect(), room = page.width / zoom, below = at.bottom / zoom + 8, width = Math.min(Math.max(box.offsetWidth, 480), room - 24); // the header spans the page without its scroll bar
    list.style.setProperty('--row', `${Math.max(matchMedia('(hover:hover)').matches ? 32 : 40, Math.min(44, Math.floor((end - below - 18) / Math.ceil(list.children.length / 2))))}px`);
    sheet.style.width = `${width}px`;
    sheet.style.left = `${Math.max(12, Math.min((at.left - page.left) / zoom, room - width - 12))}px`;
    sheet.style.top = `${Math.max(page.bottom / zoom + 8, Math.min(below, end - sheet.offsetHeight))}px`;
  };
  const open = which => {
    side = which; const { now, codes } = sides[side], button = $(`${side}-cur`), all = codes();
    $('sheet-h').textContent = button.closest('.box, .set').querySelector('label').textContent;
    list.innerHTML = all.map(c => `<button type="button" role="option" tabindex="-1" data-code="${c}" aria-selected="${c === now()}"><img src="${flag(c)}" alt="" width="28" height="21"><b>${c}</b><span>${name(c)}</span>${TICK}</button>`).join('');
    list.style.setProperty('--half', Math.ceil(all.length / 2));
    button.setAttribute('aria-expanded', true); root.dataset.sheet = side; place();
    list.classList.toggle('scrolls', list.scrollHeight > list.clientHeight + 1);
    const chosen = rows().find(r => r.getAttribute('aria-selected') === 'true') ?? list.firstChild;
    if (window.CloseWatcher) { back = new CloseWatcher(); back.onclose = () => { back = null; close(); }; } // Android's Back button
    chosen.focus({ preventScroll: true }); chosen.scrollIntoView({ block: 'nearest' });
  };
  const close = () => {
    if (!side) return;
    const button = $(`${side}-cur`); side = null; back?.destroy(); back = null;
    delete root.dataset.sheet; sheet.style.transform = sheet.style.transition = $('shade').style.opacity = '';
    button.setAttribute('aria-expanded', false); button.focus({ preventScroll: true });
  };

  for (const which in sides) {
    $(`${which}-cur`).addEventListener('click', () => (side ? close() : open(which)));
    $(`${which}-cur`).addEventListener('keydown', e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(which); } });
  }
  for (const id of ['shade', 'away']) $(id).addEventListener('click', close);
  let drag = null, dragged = false;
  list.addEventListener('click', e => {
    const row = e.target.closest('button'); if (!row || !side || dragged) return;
    for (const r of rows()) r.setAttribute('aria-selected', r === row);
    sides[side].pick(row.dataset.code); close();
  });

  /* Pull the sheet down to put it away */
  sheet.addEventListener('pointerdown', e => { dragged = false; drag = wide.matches || (list.classList.contains('scrolls') && list.contains(e.target)) ? null : { y: e.clientY, by: 0, at: e.timeStamp }; });
  addEventListener('pointermove', e => {
    if (!drag || !side) return;
    drag.by = Math.max(0, e.clientY - drag.y);
    if (drag.by > 6) dragged = true;
    if (!dragged) return;
    const zoom = sheet.getBoundingClientRect().width / sheet.offsetWidth || 1;
    sheet.style.transition = 'none'; sheet.style.transform = `translateY(${drag.by / zoom}px)`; $('shade').style.opacity = Math.max(0, 1 - drag.by / sheet.offsetHeight);
  });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, e => {
    if (!drag) return;
    const { by, at } = drag; drag = null; sheet.style.transition = '';
    if (dragged && (by > 110 || by / (e.timeStamp - at) > 0.35)) close(); else sheet.style.transform = $('shade').style.opacity = '';
  });

  /* Keyboard: arrows, the first letter, Escape */
  let typed = '', since = 0;
  sheet.addEventListener('keydown', e => {
    const all = rows(), i = all.indexOf(document.activeElement), go = n => { e.preventDefault(); all[Math.max(0, Math.min(all.length - 1, n))].focus(); };
    if (e.key === 'ArrowDown') go(i + 1); else if (e.key === 'ArrowUp') go(i - 1); else if (e.key === 'Home') go(0); else if (e.key === 'End') go(all.length - 1);
    else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); close(); }
    else if (/^[a-z]$/i.test(e.key) && !e.ctrlKey && !e.metaKey) { typed = (e.timeStamp - since < 700 ? typed : '') + e.key.toUpperCase(); since = e.timeStamp; const n = all.findIndex(r => r.dataset.code.startsWith(typed)); if (n >= 0) go(n); }
  });
  // The keyboard gets a visible place marker. Fingers and mice do not need one
  addEventListener('keydown', e => { if (!e.ctrlKey && !e.metaKey && !e.altKey) root.dataset.keys = ''; }, true);
  addEventListener('pointerdown', () => { delete root.dataset.keys; }, true);
  for (const type of ['resize', 'scroll']) addEventListener(type, place, { passive: true });
  return close;
}
