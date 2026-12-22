// Colours, text size and language chosen in Settings. Runs before the page is drawn, so nothing flashes or jumps.
(() => {
  const root = document.documentElement, BAR = { light: '#ffffff', dark: '#0d1719' }, SCALE = { normal: 1, large: 1.12, largest: 1.25 };
  const bars = [...document.querySelectorAll('meta[name=theme-color]')], own = bars.map(m => m.content), view = document.querySelector('meta[name=viewport]');
  const load = (key, ok, other) => { try { const v = localStorage.getItem(`ringgitfx-${key}`); return ok.includes(v) ? v : other; } catch (e) { return other; } };
  const save = (key, v) => { try { localStorage.setItem(`ringgitfx-${key}`, v); } catch (e) { /* private mode */ } };
  // Phones and tablets: the page is laid out for a slightly narrower screen and enlarged, so every layout rule still fits. Computers: see --text in styles.css.
  const touch = matchMedia('(pointer: coarse)').matches && !/Windows|CrOS|X11/.test(navigator.userAgent);
  const look = { now: load('theme', ['light', 'dark'], 'auto') }, text = { now: load('text', ['large', 'largest'], 'normal') }, lang = { now: load('lang', ['ms', 'zh'], 'en') };
  const applyLook = () => {
    if (look.now === 'auto') delete root.dataset.theme; else root.dataset.theme = look.now;
    bars.forEach((m, i) => { m.content = BAR[look.now] || own[i]; });
  };
  const applyText = () => {
    const s = Math.max(1, Math.min(SCALE[text.now], Math.min(screen.width, screen.height) / 270));
    if (touch) { if (s > 1) view.content = `initial-scale=${s}, minimum-scale=${s}, viewport-fit=cover`; } else root.dataset.text = text.now;
  };
  applyLook(); applyText();
  if (lang.now !== 'en') root.classList.add('wait'); // app.js puts the words in, then shows them
  window.prefs = {
    get: key => ({ look, text, lang })[key].now,
    /** Saves a choice. True means the page has to load again to show it (text size on a phone). */
    set(key, v) {
      if (key === 'look') { look.now = v; save('theme', v); applyLook(); }
      if (key === 'lang') { lang.now = v; save('lang', v); }
      if (key === 'text') { const was = text.now; text.now = v; save('text', v); if (touch) return was !== v; applyText(); }
      return false;
    },
  };
})();
