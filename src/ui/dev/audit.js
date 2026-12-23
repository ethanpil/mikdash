// What a person can see and press, measured in the page (consoletest.mjs runs it at every size, language, theme and text
// size): contrast ≥ 4.5 : 1, letters ≥ 14 px, controls ≥ 44 px on touch / 36 px with a mouse, a name for every control,
// nothing wider than the screen, nothing lying on top of a control. Returns a list of what is wrong.
export function audit({ touch = false } = {}) {
  const root = document.getElementById('ui-root');
  const bad = [];
  const W = innerWidth, H = innerHeight, MIN = touch ? 44 : 36;
  const say = (kind, el, note = '') => bad.push(`${kind}: ${el.tagName.toLowerCase()}.${[...el.classList].join('.')} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 32)}" ${note}`);
  const rgb = (s) => { const m = s.match(/[\d.]+/g)?.map(Number) || [0, 0, 0, 0]; return [m[0], m[1], m[2], m.length > 3 ? m[3] : 1]; };
  const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3]));
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  /** the colours that can lie under an element's text: its own ground, or (over the view) both ends of what the view can be */
  function grounds(el) {
    const layers = [];
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      const c = rgb(getComputedStyle(n).backgroundColor);
      if (c[3] > 0) layers.push(c);
      if (c[3] >= 1) return [layers.reduceRight((b, a) => over(a, b), [0, 0, 0])];
    }
    return [[0, 0, 0], [255, 255, 255]].map((v) => layers.reduceRight((b, a) => over(a, b), v));
  }
  // (wrapped out of its clipped line: not to be seen, as the place strip means it)
  const wrappedAway = (el, r) => { const w = el.closest('.mk-place__when'), b = w && w !== el && w.getBoundingClientRect(); return !!b && r.top >= b.bottom - 2; };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || r.bottom <= 0 || r.top >= H || r.right <= 0 || r.left >= W) return null;
    if (!el.checkVisibility?.({ visibilityProperty: true, opacityProperty: true })) return null;
    if (el.closest('.sr-only') || getComputedStyle(el).clipPath === 'inset(50%)') return null; // (for screen readers only)
    return r;
  };
  const scroller = (el) => el.closest('.mk-scroll, .mk-tour__body, .mk-tour__stops, .mk-welcome, .mk-mapcard, .mk-pop, .mk-bar');
  /** is the element's middle inside its scroller's own window? */
  const shown = (el, r) => { const s = scroller(el); if (!s || s === el) return true; const q = s.getBoundingClientRect(); const y = (r.top + r.bottom) / 2; return y > q.top + 2 && y < q.bottom - 2; };
  const CONTROL = 'button, a[href], input, summary, [role="button"], [role="option"], [role="switch"], [role="slider"]';
  for (const el of root.querySelectorAll('*')) {
    if (el instanceof SVGElement && el.tagName !== 'text') continue;
    const r = visible(el);
    if (!r) continue;
    if (wrappedAway(el, r)) continue;
    const cs = getComputedStyle(el);
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (own && shown(el, r)) {
      const fs = parseFloat(cs.fontSize) * (el.tagName === 'text' ? el.ownerSVGElement.getBoundingClientRect().width / el.ownerSVGElement.viewBox.baseVal.width : 1);
      if (fs < 13.95) say('small text', el, `${fs.toFixed(1)} px`);
      if (el.tagName !== 'text') {
        const fg = rgb(cs.color), c = Math.min(...grounds(el).map((g) => ratio(over(fg, g), g)));
        if (c < 4.5) say('contrast', el, c.toFixed(2));
      }
      if (cs.overflowX === 'hidden' && el.scrollWidth > el.clientWidth + 1 && !(el.title && cs.textOverflow === 'ellipsis')) say('cut off', el);
    }
    if ((r.left < -1 || r.right > W + 1) && !el.closest('.mk-markers, .mk-picklayer, .mk-goal, .mk-mapv__stage, .mk-tmap__stage') && cs.position !== 'fixed') say('outside the screen', el, `${Math.round(r.left)}..${Math.round(r.right)} of ${W}`);
    if (!el.matches(CONTROL) || el.closest('.mk-dial__events') || el.classList.contains('mk-dial__ring') || cs.pointerEvents === 'none') continue;
    const name = el.getAttribute('aria-label') || (el.getAttribute('aria-labelledby') || '').split(/\s+/).map((i) => document.getElementById(i)?.textContent || '').join('') || el.textContent.trim() || el.getAttribute('title');
    if (!name) say('no name', el);
    const inText = el.tagName === 'A' && cs.display.startsWith('inline');
    const min = inText ? 22 : MIN, w = inText ? 22 : MIN;
    if (r.height < min - 0.5 || r.width < w - 0.5) say('small target', el, `${Math.round(r.width)} × ${Math.round(r.height)}`);
    // what a press at its middle reaches
    const x = (Math.max(r.left, 0) + Math.min(r.right, W)) / 2, y = (r.top + r.bottom) / 2;
    if (y > 0 && y < H && shown(el, r) && !el.closest('.mk-markers')) {
      const hit = document.elementFromPoint(x, y);
      if (hit && !el.contains(hit) && !hit.contains(el)) say('covered', el, `by .${[...hit.classList].join('.')}`);
    }
  }
  for (const s of root.querySelectorAll('.mk-scroll, .mk-tour__body, .mk-welcome')) if (visible(s) && s.scrollWidth > s.clientWidth + 1) say('scrolls sideways', s, `${s.scrollWidth} > ${s.clientWidth}`);
  if (document.documentElement.scrollWidth > W + 1) bad.push(`the page is wider than the screen: ${document.documentElement.scrollWidth}`);
  const p = root.querySelector('.mk-panel'), pr = p && visible(p);
  // (the map is the one page meant to be looked at instead of the view)
  if (pr && !p.classList.contains('is-wide') && root.dataset.layout === 'dock' && Math.min(pr.right, W - pr.left) > W * 0.5) bad.push(`the panel covers the middle of the view (${Math.round(pr.right)} of ${W})`);
  return [...new Set(bad)];
}
