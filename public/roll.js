// Rolls a figure to its next value digit by digit, like a meter. `face` is what people see; the real text stays in the element beside it.
const REEL = [...'0123456789'].join('\n'), calm = matchMedia('(prefers-reduced-motion: reduce)');

export function roll(face, text) {
  const cells = face.cells ?? (face.cells = new Map()), first = cells.size === 0;
  const point = text.lastIndexOf('.'), end = point < 0 ? text.length : point, stay = new Set();
  [...text].forEach((c, i) => {
    const place = end - i, digit = c >= '0' && c <= '9'; // counted from the decimal point, so the ones stay the ones when a figure grows
    let cell = cells.get(place);
    if (cell && cell.digit !== digit) { cell.remove(); cell = null; }
    if (!cell) {
      cell = document.createElement('span'); cell.digit = digit; cell.place = place; cell.className = digit ? 'digit off' : 'off';
      if (digit) { const reel = document.createElement('span'); reel.textContent = REEL; cell.append(reel); }
      face.insertBefore(cell, [...face.children].find(e => e.place < place) ?? null);
      cells.set(place, cell);
      if (first) cell.classList.remove('off');
    }
    if (digit) cell.next = c; else cell.textContent = c;
    stay.add(place);
  });
  if (!first) face.offsetWidth; // new digits start from nothing, then roll in
  for (const [place, cell] of cells) {
    const on = stay.has(place); cell.classList.toggle('off', !on);
    if (on && cell.digit) cell.firstChild.style.transform = `translateY(${-10 * cell.next}%)`;
    if (!on) { const go = () => { if (cell.classList.contains('off')) { cell.remove(); if (cells.get(place) === cell) cells.delete(place); } }; if (calm.matches) go(); else setTimeout(go, 300); }
  }
}
