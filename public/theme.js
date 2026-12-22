// Colours, text size and language chosen in Settings. Runs before the page is drawn, so nothing flashes or jumps.
(() => {
  const root = document.documentElement, BAR = { light: '#ffffff', dark: '#0d1719' }, SCALE = { normal: 1, large: 1.12, largest: 1.25 };
  const bars = [...document.querySelectorAll('meta[name=theme-color]')], own = bars.map(m => m.content);
  const load = (key, ok, other) => { try { const v = localStorage.getItem(`ringgitfx-${key}`); return ok.includes(v) ? v : other; } catch (e) { return other; } };
  const save = (key, v) => { try { localStorage.setItem(`ringgitfx-${key}`, v); } catch (e) { /* private mode */ } };
  const look = { now: load('theme', ['light', 'dark'], 'auto') }, text = { now: load('text', ['large', 'largest'], 'normal') }, lang = { now: load('lang', ['ms', 'zh'], 'en') }, step = { now: load('step', ['small', 'big'], 'normal') };
  const applyLook = () => {
    if (look.now === 'auto') delete root.dataset.theme; else root.dataset.theme = look.now;
    bars.forEach((m, i) => { m.content = BAR[look.now] || own[i]; });
  };
  /** Enlarges the page, and moves the screen-size rules in styles.css along with it: larger text on a phone gets the layout of a narrower phone. */
  let scale = 1, rules;
  const applyText = () => {
    const s = Math.max(1, Math.min(SCALE[text.now], Math.min(screen.width, screen.height) / 270));
    if (s === scale) return;
    scale = s; root.style.setProperty('--text', s);
    rules = rules || [...document.querySelector('link[rel=stylesheet]').sheet.cssRules].filter(r => r.media && /\dpx/.test(r.media.mediaText) && !r.cssText.includes('--size')).map(r => ({ media: r.media, own: r.media.mediaText }));
    // "from 561px" starts right after "up to 560px" ends, at every scale
    for (const { media, own } of rules) media.mediaText = s === 1 ? own : own.replace(/(min-(?:width|height):\s*)?([\d.]+)px/g, (m, from, n) => (from ? `${from}${((n - 1) * s + 0.01).toFixed(2)}px` : `${(n * s).toFixed(2)}px`));
  };
  applyLook(); applyText();
  if (lang.now !== 'en') root.classList.add('wait'); // app.js puts the words in, then shows them
  window.prefs = {
    get: key => ({ look, text, lang, step })[key].now,
    scale: () => scale,
    set(key, v) {
      if (key === 'look') { look.now = v; save('theme', v); applyLook(); }
      if (key === 'lang') { lang.now = v; save('lang', v); }
      if (key === 'step') { step.now = v; save('step', v); }
      if (key === 'text') { text.now = v; save('text', v); applyText(); }
    },
  };
  // For a few seconds after publishing, old and new files can arrive mixed and the app cannot start. Then load it again, three times at most.
  addEventListener('load', () => {
    try {
      const key = 'ringgitfx-tries', tries = +sessionStorage.getItem(key);
      if (window.started) sessionStorage.removeItem(key);
      else if (tries < 3) setTimeout(() => { sessionStorage.setItem(key, tries + 1); location.reload(); }, 5000);
    } catch (e) { /* storage is blocked */ }
  });
})();
