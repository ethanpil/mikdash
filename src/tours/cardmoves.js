// A tour's card out of the way: in a wide window it is dragged by its head (or, made small, by any part of it) and stays where it
// is put, whole on the screen; a double click on the head sends it back to its corner. On a phone held upright a stroke down on
// the head makes it small and a stroke up makes it large again. Moved by a transform only: nothing is laid out while it moves.
// (On a phone by its bottom edge: a transform would take the map, which is fixed to the screen, along with it.)
import { listen } from '../ui/dom.js';

const EDGE = 8, STROKE = 40; // px: kept from the screen's edge; a stroke

export function createCardMoves(app, el, { mini, setMini, enabled }) {
  let x = 0, y = 0;   // moved so far from its corner (px)
  let d = null;       // { id, x0, y0, bx, by, home, on }
  const wide = () => app.layout.mode === 'dock';
  const put = () => { el.style.transform = x || y ? `translate(${Math.round(x)}px, ${Math.round(y)}px)` : ''; };
  /** its box where it would stand unmoved */
  const home = () => { const r = el.getBoundingClientRect(); return { l: r.left - x, t: r.top - y, w: r.width, h: r.height }; };
  const hold = (h, X, Y) => {
    x = Math.max(EDGE - h.l, Math.min(innerWidth - EDGE - h.w - h.l, X));
    y = Math.max(EDGE - h.t, Math.min(innerHeight - EDGE - h.h - h.t, Y));
  };
  /** whole on the screen again (another size, another window) */
  function clamp() {
    if (!wide()) { x = y = 0; } else if (x || y) { const h = home(); if (h.w) hold(h, x, y); }
    put();
  }
  const isHandle = (t) => !!t.closest?.('.mk-tour__head, .mk-tour__mini') && !t.closest('a, input');
  el.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || !isHandle(e.target) || !enabled() || app.layout.mode === 'sheet-landscape') return;
    d = { id: e.pointerId, x0: e.clientX, y0: e.clientY, bx: x, by: y, home: home(), on: false };
  });
  const move = (e) => {
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
    if (!d.on) {
      if (Math.hypot(dx, dy) < 6) return;
      d.on = true;
      el.classList.add('is-moved');
    }
    if (wide()) { hold(d.home, d.bx + dx, d.by + dy); put(); } else el.style.marginBottom = `${-Math.max(mini() ? -30 : 0, dy)}px`;
  };
  const up = (e) => {
    if (!d || e.pointerId !== d.id) return;
    const was = d;
    d = null;
    if (!was.on) return;
    el.classList.remove('is-moved');
    // (what was a stroke is not a press on the button under it)
    const eat = (c) => { c.preventDefault(); c.stopPropagation(); };
    el.addEventListener('click', eat, true);
    setTimeout(() => el.removeEventListener('click', eat, true), 60);
    if (wide()) { app.updateCaptionGap?.(); return; }
    el.style.marginBottom = '';
    const dy = e.clientY - was.y0;
    if (e.type === 'pointerup' && (mini() ? dy < -STROKE / 2 : dy > STROKE)) setMini(!mini());
  };
  // (on the window: a quick hand is off the card before the first of them comes)
  listen(window, 'pointermove', move);
  listen(window, 'pointerup', up);
  listen(window, 'pointercancel', up);
  el.addEventListener('dblclick', (e) => { if (wide() && isHandle(e.target) && !e.target.closest('button')) { x = y = 0; put(); app.updateCaptionGap?.(); } });
  listen(window, 'resize', () => requestAnimationFrame(clamp));
  // (a longer text or the map makes it taller: still whole on the screen)
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => { if (!d) clamp(); }).observe(el);
  return { clamp };
}
