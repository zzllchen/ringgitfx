// Light, dark, or the same as the device ("auto"). Runs before the page is drawn, so the other colours never flash first.
(() => {
  const KEY = 'ringgitfx-theme', BAR = { light: '#ffffff', dark: '#0d1719' };
  const bars = [...document.querySelectorAll('meta[name=theme-color]')], own = bars.map(m => m.content);
  let now = 'auto';
  const apply = () => {
    if (now === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = now;
    bars.forEach((m, i) => { m.content = BAR[now] || own[i]; });
  };
  try { const saved = localStorage.getItem(KEY); if (BAR[saved]) now = saved; } catch (e) { /* private mode */ }
  apply();
  window.theme = {
    get: () => now,
    set(choice) { now = BAR[choice] ? choice : 'auto'; try { localStorage.setItem(KEY, now); } catch (e) { /* private mode */ } apply(); },
  };
})();
