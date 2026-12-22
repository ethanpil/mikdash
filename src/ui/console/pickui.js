// Pointing at people and things, on the inspect core (ctx.inspect: pick, pickCenter, hover, anchorOf). Pointer free:
// hover shows a name, a pointer cursor and a DOM ring at the subject's feet. Pointer captured or a gamepad: the centre
// reticle with its prompt. Click / tap / E / pad X picks; several candidates under the point give a chooser. Structure
// (walls, gates, chambers, stairs, ramps, floors) is scenery for a free click or tap: the ground is walked to
// (app.js tapAt), anything else shows a name chip that opens its card. E, an aimed click and Nearby open anything.
import { Vector3 } from 'three';
import { h, setText, listen } from '../dom.js';
import { t } from '../i18n/index.js';

const HOVER_HZ = 10, CENTER_HZ = 5, RING_HZ = 30;
const CHIP_MS = 6000; // (long enough to read the name and reach it with a thumb)
/** site element kinds that are the building itself, not a thing in it (site.js kinds; fixtures, curtains, fires stay) */
const STRUCT = new Set(['wall', 'gate', 'chamber', 'stair', 'slab', 'opening', 'ramp', 'floor', 'zone']);

export function createPickUI(app) {
  const { ctx } = app;
  const canvas = ctx.renderer?.domElement || document.getElementById('scene');
  const tip = h('div.mk-ptip', { 'aria-hidden': 'true' });
  const ring = h('div.mk-ring', { 'aria-hidden': 'true' });
  const reticle = h('div.mk-reticle', { 'aria-hidden': 'true' }, h('i'));
  const promptTxt = h('span');
  const promptCap = h('span.mk-kbd');
  const prompt = h('div.mk-rprompt', { 'aria-hidden': 'true' }, promptTxt, promptCap, h('span.mk-rprompt__v', t('What is it?')));
  // the chooser is mounted at the root (app.js), above the panel: from a tap just above a phone sheet it must not open
  // under it
  const chooser = h('div.mk-chooser.mk-pop.mk-live', { role: 'dialog', 'aria-label': t('Which one?'), hidden: true });
  const live = h('div.sr-only', { 'aria-live': 'polite' });
  // the name chip of a structure tapped (or clicked with the panel open): a tap on it opens the card
  const chipTxt = h('span');
  const nameChip = h('button.mk-namechip.mk-live', { type: 'button', hidden: true, on: { click: () => { const hit = chipHit; hideChip(); if (hit) app.card(hit); } } },
    chipTxt, h('span.mk-namechip__more', t('More')));
  const el = h('div.mk-picklayer', ring, reticle, prompt, tip, live);
  const v = new Vector3();

  const ins = () => ctx.inspect;
  let hoverHit = null, mouse = null, hoverAcc = 0, centerAcc = 0, ringAcc = 0, centerHit = null, ringRef = null, ahead = null, chooseRef = null;
  let chipHit = null, chipT = 0;
  /** a chooser row's subject: the ring moves to it now */
  function markChoice(ref) { chooseRef = ref; ringRef = ref; placeRing(); }

  /** a hit on the building itself (a wall, gate, chamber, stair, ramp, slab or floor; or the place's floor) */
  function isStructure(hit) {
    if (!hit) return false;
    if (hit.kind === 'place') return true;
    const m = /^el:(.+)$/.exec(hit.ref || '');
    if (!m) return false;
    const kind = ctx.site?.elements?.[m[1]]?.kind || ctx.elOpt?.(m[1])?.kind;
    return STRUCT.has(kind);
  }

  // ---------------- name chip ----------------
  function showChip(hit, x, y) {
    chipHit = hit;
    setText(chipTxt, app.labelOf(hit) || t('This place'));
    nameChip.hidden = false;
    const f = app.layout.free;
    const w = nameChip.offsetWidth || 180, hgt = nameChip.offsetHeight || 44;
    const cx = Number.isFinite(x) ? x : innerWidth / 2, cy = Number.isFinite(y) ? y : innerHeight / 2;
    nameChip.style.left = `${Math.round(Math.max(f.l + 8, Math.min(innerWidth - f.r - w - 8, cx - w / 2)))}px`;
    nameChip.style.top = `${Math.round(Math.max(f.t + 8, Math.min(innerHeight - f.b - hgt - 8, cy - hgt - 14)))}px`;
    clearTimeout(chipT);
    chipT = setTimeout(hideChip, CHIP_MS);
  }
  function hideChip() { clearTimeout(chipT); nameChip.hidden = true; chipHit = null; }
  listen(document, 'pointerdown', (e) => { if (!nameChip.hidden && !nameChip.contains(e.target)) hideChip(); }, true);

  // ---------------- hover (pointer free) ----------------
  listen(canvas, 'pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    mouse = { x: e.clientX, y: e.clientY, buttons: e.buttons };
  }, { passive: true });
  listen(canvas, 'pointerleave', () => { mouse = null; setHover(null); });
  // hoverHit: a subject a free click opens (it keeps the click from capturing the mouse); a structure only names itself
  let hoverStruct = false;
  function setHover(hit) {
    hoverStruct = isStructure(hit);
    hoverHit = hoverStruct ? null : hit;
    const on = !!hit;
    if (canvas) canvas.style.cursor = on && !hoverStruct ? 'pointer' : '';
    tip.classList.toggle('in', on);
    tip.classList.toggle('is-struct', on && hoverStruct);
    if (on) {
      setText(tip, app.labelOf(hit));
      // inside the free area (a panel's edge would cut a long name off)
      const f = app.layout.free;
      const w = tip.offsetWidth || 160, hgt = tip.offsetHeight || 28;
      const x = Math.max(f.l + 4, Math.min(innerWidth - f.r - w - 6, mouse.x + 14));
      const y = Math.max(f.t + 4, Math.min(innerHeight - f.b - hgt - 6, mouse.y + 16));
      tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    }
  }

  // ---------------- pick ----------------
  /**
   * pick at client px (or the centre); opens the card or a chooser. places false: the building itself is scenery, so
   * ground() is asked first (walk to the point) and a wall or a gate only shows its name. E (source 'key') also
   * announces "Ahead: …" for screen readers; announceOnly (the "What's ahead?" command) only announces it.
   */
  function pickAt(x, y, { source = 'click', pointerType = 'mouse', places = true, announceOnly = false, ground = null } = {}) {
    const I = ins();
    if (!I?.pick) return !places && !!ground?.(); // (?inspect=0: the ground still takes a tap)
    let hit = null;
    try { hit = Number.isFinite(x) ? I.pick(x, y) : I.pickCenter(); } catch (e) { console.error('[ui] pick', e); }
    // a tap or a free click on the building is scenery: a chip names it and opens its card. E and an aimed click open it
    // at once.
    if (!places && (!hit || isStructure(hit)) && !hit?.alternatives?.length) {
      if (ground?.()) { hideChip(); return true; }
      if (hit && hit.kind !== 'place') { showChip(hit, x, y); return true; }
      hit = null;
    }
    if (!hit) return false;
    hideChip();
    if (announceOnly) {
      ahead = hit;
      say(t('Ahead: {name}. Press Enter to read about it.', { name: app.labelOf(hit) || t('something') }));
      return true;
    }
    // E opens the card like a click; with a screen reader it also says what it is
    if (source === 'key') say(t('Ahead: {name}', { name: app.labelOf(hit) || t('something') }));
    if (hit.alternatives?.length) { choose(hit, x, y); return true; }
    app.card(hit);
    return true;
  }
  /** degrees right (+) or left (−) of the view's centre line, from the hit's world point (else its screen point) */
  function yawOf(c) {
    const cam = ctx.camera;
    let nx = null;
    if (c.world && cam) { v.copy(c.world).project(cam); if (v.z < 1) nx = v.x; }
    if (nx === null && c.screen) nx = (c.screen.x / innerWidth) * 2 - 1;
    if (nx === null || !cam) return null;
    const tanH = Math.tan(((cam.fov || 60) * Math.PI) / 360) * (cam.aspect || innerWidth / innerHeight);
    return (Math.atan(nx * tanH) * 180) / Math.PI;
  }
  const sideOf = (a) => {
    const m = Math.abs(a);
    if (m < 3) return t('ahead');
    return a < 0 ? (m < 10 ? t('slightly left') : m < 25 ? t('left') : t('far left')) : (m < 10 ? t('slightly right') : m < 25 ? t('right') : t('far right'));
  };
  /**
   * "Woman · 6 m"; rows still alike get, in turn, their bearing ("slightly left"), the distance to 0.5 m, then an
   * ordinal (nearest first), so no two rows read the same
   */
  function optionLabels(all) {
    const rows = all.map((c) => ({ c, name: app.labelOf(c) || c.ref, dist: Number.isFinite(c.distance) ? t('{n} m', { n: Math.max(1, Math.round(c.distance)) }) : '', side: '', n: '' }));
    const text = (r) => [r.name, r.dist, r.side, r.n].filter(Boolean).join(' · ');
    const alike = () => {
      const by = new Map();
      for (const r of rows) { const k = text(r); by.set(k, [...(by.get(k) || []), r]); }
      return [...by.values()].filter((g) => g.length > 1);
    };
    for (const g of alike()) for (const r of g) { const a = yawOf(r.c); if (a !== null) r.side = sideOf(a); }
    for (const g of alike()) for (const r of g) if (Number.isFinite(r.c.distance)) r.dist = t('{n} m', { n: (Math.round(r.c.distance * 2) / 2).toFixed(1) });
    for (const g of alike()) g.forEach((r, i) => { r.n = `#${i + 1}`; });
    return rows.map(text);
  }
  function choose(hit, x, y) {
    const all = [hit, ...hit.alternatives].slice(0, 5);
    // a captured mouse could not point at the options: free it first (the app caused this unlock)
    if (ctx.player?.locked) { app.expectUnlock?.(); try { ctx.player.unlock?.(); } catch { /* ignore */ } }
    const labels = optionLabels(all);
    // the row under focus or the pointer rings its subject in the world, so look-alikes can be told apart by sight
    chooser.replaceChildren(h('p.mk-chooser__h', t('Which one?')), ...all.map((c, i) => h('button.mk-pop__opt', {
      type: 'button', 'data-ref': c.ref,
      on: { click: () => { chooser.hidden = true; chooseRef = null; app.card(c); }, focus: () => markChoice(c.ref), pointerenter: () => markChoice(c.ref) },
    }, labels[i])));
    chooser.hidden = false;
    // inside the free area (above a phone sheet, beside the dock)
    const f = app.layout.free;
    const cx = Number.isFinite(x) ? x : innerWidth / 2, cy = Number.isFinite(y) ? y : innerHeight / 2;
    const w = chooser.offsetWidth || 260, hgt = chooser.offsetHeight || 220;
    const maxX = innerWidth - f.r - w - 8, maxY = innerHeight - f.b - hgt - 8;
    chooser.style.left = `${Math.max(f.l + 8, Math.min(maxX, cx + 10))}px`;
    chooser.style.top = `${Math.max(f.t + 8, Math.min(maxY, cy + 10 + hgt > innerHeight - f.b ? cy - hgt - 10 : cy + 10))}px`;
    chooser.querySelector('button')?.focus({ preventScroll: true });
  }
  listen(document, 'pointerdown', (e) => { if (!chooser.hidden && !chooser.contains(e.target)) chooser.hidden = true; }, true);
  chooser.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); chooser.hidden = true; } });
  // E with a screen reader: "Press Enter for details"
  listen(window, 'keydown', (e) => {
    if (!ahead) return;
    if (e.key !== 'Enter') { if (!['Shift', 'Control', 'Alt', 'Meta', 'e', 'E'].includes(e.key)) ahead = null; return; }
    if (e.target.closest?.('#ui-root button, #ui-root input, #ui-root a')) return;
    const hit = ahead;
    ahead = null;
    e.preventDefault();
    app.card(hit);
  });
  const say = (s) => { setText(live, ''); requestAnimationFrame(() => setText(live, s)); };

  // ---------------- ring ----------------
  function placeRing() {
    const ref = ringRef;
    const I = ins();
    if ((ring.dataset.ref || '') !== (ref || '')) ring.dataset.ref = ref || '';
    if (!ref || !I?.anchorOf || !ctx.camera) { ring.classList.remove('in'); return; }
    let p = null;
    try { p = I.anchorOf(ref); } catch { p = null; }
    if (!p) { ring.classList.remove('in'); return; }
    const cam = ctx.camera;
    v.copy(p).project(cam);
    if (v.z >= 1 || Math.abs(v.x) > 1.2 || Math.abs(v.y) > 1.2) { ring.classList.remove('in'); return; }
    const d = Math.max(0.5, cam.position.distanceTo(p));
    const fpx = innerHeight / 2 / Math.tan((cam.fov * Math.PI) / 360);
    const w = Math.max(14, Math.min(260, (1.1 / d) * fpx));
    const x = (v.x + 1) * 0.5 * innerWidth, y = (1 - v.y) * 0.5 * innerHeight;
    ring.style.transform = `translate(${(x - w / 2).toFixed(1)}px, ${(y - w * 0.18).toFixed(1)}px) scale(${(w / 100).toFixed(3)}, ${(w / 100 * 0.36).toFixed(3)})`;
    ring.classList.add('in');
  }

  // ---------------- tick ----------------
  function tick(dt) {
    const I = ins();
    const usable = !!I?.pick && !app.welcomeOpen?.() && !app.tours?.running;
    el.classList.toggle('is-off', !usable);
    if (!usable) return;
    const locked = !!ctx.player?.locked;
    const pad = app.input.mode === 'pad';
    // hover, pointer free
    hoverAcc += dt;
    if (!locked && mouse && !mouse.buttons && hoverAcc >= 1 / HOVER_HZ && I.hover) {
      hoverAcc = 0;
      let hit = null;
      try { hit = I.hover(mouse.x, mouse.y); } catch { hit = null; }
      setHover(hit);
    } else if (locked && (hoverHit || hoverStruct)) setHover(null);
    // reticle + prompt, locked or pad
    const showRet = (locked || pad) && !app.menuOpen?.() && !app.tours?.running;
    reticle.classList.toggle('in', showRet);
    centerAcc += dt;
    if (showRet && centerAcc >= 1 / CENTER_HZ) {
      centerAcc = 0;
      const vel = ctx.player?.velocity;
      const fast = vel && Math.hypot(vel.x, vel.z) > 2.2;
      if (!fast) { try { centerHit = I.pickCenter?.() || null; } catch { centerHit = null; } }
      const txt = app.labelOf(centerHit);
      setText(promptTxt, txt);
      setText(promptCap, app.input.cap('inspect') || 'E');
      prompt.classList.toggle('in', !!txt);
    } else if (!showRet) prompt.classList.remove('in');
    // the ring: under the hovered subject, else the subject of the open card
    ringAcc += dt;
    if (ringAcc >= 1 / RING_HZ) {
      ringAcc = 0;
      const cardRef = app.cardRef?.();
      if (chooser.hidden) chooseRef = null;
      ringRef = chooseRef || hoverHit?.ref || (cardRef && /^(actor|crowd|el|fire):/.test(cardRef) ? cardRef : null);
      placeRing();
    }
  }

  return { el, chooser, nameChip, tick, pickAt, hideChip, get hover() { return hoverHit; }, isStructure };
}
