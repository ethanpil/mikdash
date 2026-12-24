// A tour's card is moved out of the way by hand, on every screen: dragged by its head, by any part of the one line it folds into,
// and with a finger by its words too. It stays where it is put (whole on the screen, and at the edge it is nearest to when it folds
// or grows) until the screen is turned; let go near its own place it goes back into it, a double click sends it there. Pushed down
// over the lower edge it folds. Moved by a transform only: nothing is laid out while it moves.
import { listen } from '../ui/dom.js';

const EDGE = 8, STROKE = 40, NEAR = 28; // px: kept from the screen's edge; pushed over the edge; back into its place

export function createCardMoves(app, el, { mini, setMini, enabled, onPut }) {
  let x = 0, y = 0;   // moved so far from its corner (px)
  let top = null;     // it hangs from its upper edge, this far down (px), when it is in the upper half; null: it stands on its lower edge
  let side = null;    // { l } or { r }: the side it keeps to, that far from the screen's left (px)
  let mode = '', d = null; // the layout it was moved in; { id, x0, y0, bx, by, home, on, over }
  const put = () => { el.style.transform = x || y ? `translate(${Math.round(x)}px, ${Math.round(y)}px)` : ''; };
  /** its box where it would stand unmoved */
  const home = () => { const r = el.getBoundingClientRect(); return { l: r.left - x, t: r.top - y, w: r.width, h: r.height }; };
  const hold = (h, X, Y) => {
    x = Math.max(EDGE - h.l, Math.min(innerWidth - EDGE - h.w - h.l, X));
    y = Math.max(EDGE - h.t, Math.min(Math.max(0, innerHeight - EDGE - h.h - h.t), Y));
  };
  const back = () => { x = y = 0; top = side = null; put(); };
  /** whole on the screen again (another size, another window) */
  function clamp() {
    if (mode && mode !== app.layout.mode) { mode = ''; back(); }
    const b = el.querySelector('.mk-tour__body');
    if (b) el.classList.toggle('can-scroll', b.scrollHeight > b.clientHeight + 1);
    if (!x && !y) return;
    const h = home();
    if (h.w) hold(h, !side ? x : side.l != null ? side.l - h.l : side.r - h.l - h.w, top == null ? y : top - h.t);
    put();
  }
  const isHandle = (e) => {
    const t = e.target;
    if (!t.closest || t.closest('a, input')) return false;
    return !!t.closest('.mk-tour__head, .mk-tour__mini') || (e.pointerType !== 'mouse' && !el.classList.contains('can-scroll') && !!t.closest('.mk-tour__body'));
  };
  el.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || d || !isHandle(e) || !enabled()) return;
    d = { id: e.pointerId, x0: e.clientX, y0: e.clientY, bx: x, by: y, home: home(), on: false, over: 0 };
  });
  const move = (e) => {
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
    if (!d.on) {
      if (Math.hypot(dx, dy) < 6) return;
      d.on = true;
      el.classList.add('is-moved');
    }
    hold(d.home, d.bx + dx, d.by + dy);
    d.over = d.by + dy - y; // (how far it is pushed beyond the lower edge)
    put();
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
    const h = was.home, t = h.t + y;
    if (Math.hypot(x, y) < NEAR) back();
    else { mode = app.layout.mode; top = t + h.h / 2 < innerHeight / 2 ? t : null; side = h.l + x + h.w / 2 < innerWidth / 2 ? { l: h.l + x } : { r: h.l + x + h.w }; }
    if (e.type === 'pointerup' && was.over > STROKE && !mini() && app.layout.isSheet) setMini(true);
    onPut?.();
  };
  // (the gesture is the card's own: else the browser lets a flick run out, and swallows the next tap while it does)
  el.addEventListener('touchmove', (e) => { if (d && e.cancelable) e.preventDefault(); }, { passive: false });
  // (on the window: a quick hand is off the card before the first of them comes)
  listen(window, 'pointermove', move);
  listen(window, 'pointerup', up);
  listen(window, 'pointercancel', up);
  el.addEventListener('dblclick', (e) => { if (isHandle(e) && !e.target.closest('button')) { back(); onPut?.(); } });
  listen(window, 'resize', () => requestAnimationFrame(() => { clamp(); onPut?.(); }));
  // (a longer text makes it taller: still whole on the screen)
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => { if (!d) clamp(); }).observe(el);
  return { clamp };
}
