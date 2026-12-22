// The photo's own small bar: what is happening, how far along, Save picture, Back. It stands alone (nothing of src/ui is
// used or changed): while it is open the rest of the page is inert, every key stays here, and Esc goes back.
import { strings } from './strings.js';

const CSS = `
.photo-open > *:not(canvas):not(.photo-bar):not(script):not(style) { visibility: hidden !important; }
.photo-bar { position: fixed; z-index: 2000; inset: auto 0 max(16px, env(safe-area-inset-bottom)); margin: 0 auto; box-sizing: border-box;
  width: fit-content; min-width: min(420px, calc(100vw - 24px)); max-width: min(680px, calc(100vw - 24px)); padding: 14px 16px; border-radius: 12px;
  background: rgba(16, 14, 11, .9); color: #f6efdf; border: 1px solid rgba(226, 196, 132, .4);
  font: 400 17px/1.45 system-ui, "Segoe UI", Roboto, "Noto Sans Hebrew", Arial, sans-serif; }
.photo-bar:focus { outline: none; }
.photo-bar p { margin: 0 0 10px; }
.photo-track { height: 6px; border-radius: 3px; background: rgba(246, 239, 223, .22); overflow: hidden; margin: 0 0 12px; }
.photo-track > i { display: block; height: 100%; width: 100%; background: #e2c484; transform: scaleX(0); transform-origin: 0 50%; }
.photo-bar[dir=rtl] .photo-track > i { transform-origin: 100% 50%; }
.photo-row { display: flex; flex-wrap: wrap; gap: 10px; }
.photo-bar button { flex: 1 1 auto; min-height: 46px; padding: 8px 18px; font: inherit; font-weight: 600; line-height: 1.2; color: #f6efdf; cursor: pointer;
  background: transparent; border: 1px solid rgba(246, 239, 223, .55); border-radius: 8px; }
.photo-bar button.main { background: #e2c484; border-color: #e2c484; color: #1b160d; }
.photo-bar button:disabled { opacity: .45; cursor: default; }
.photo-bar button:focus-visible { outline: 3px solid #fff; outline-offset: 2px; }
@media (max-height: 420px) { .photo-bar p { margin-bottom: 6px; } .photo-track { margin-bottom: 8px; } .photo-bar { padding: 8px 12px; } }
`;

/** @param {{ onSave: () => void, onBack: () => void }} on */
export function createOverlay({ onSave, onBack }) {
  const S = strings();
  const el = (name, props = {}, ...kids) => { const e = Object.assign(document.createElement(name), props); e.append(...kids); return e; };
  const style = el('style', { textContent: CSS });
  const text = el('p');
  text.setAttribute('role', 'status');
  const fill = el('i');
  const track = el('div', { className: 'photo-track' }, fill);
  track.setAttribute('role', 'progressbar');
  track.setAttribute('aria-label', S.title);
  track.setAttribute('aria-valuemin', '0');
  track.setAttribute('aria-valuemax', '100');
  const save = el('button', { type: 'button', className: 'main', textContent: S.save, disabled: true });
  const back = el('button', { type: 'button', textContent: S.back });
  const bar = el('div', { className: 'photo-bar', dir: S.dir, tabIndex: -1 }, text, track, el('div', { className: 'photo-row' }, save, back));
  bar.lang = S.dir === 'rtl' ? 'he' : 'en';
  bar.setAttribute('role', 'dialog');
  bar.setAttribute('aria-modal', 'true');
  bar.setAttribute('aria-label', S.title);
  save.addEventListener('click', onSave);
  back.addEventListener('click', onBack);

  // keys: ours alone. Tab stays among our buttons (the rest of the page is inert), Enter and Space press them
  const keys = (e) => {
    e.stopImmediatePropagation();
    if (e.type === 'keydown' && e.key === 'Escape') { e.preventDefault(); onBack(); }
  };
  for (const t of ['keydown', 'keyup', 'keypress']) window.addEventListener(t, keys, true);
  const before = document.activeElement;
  const inert = [...document.body.children].filter((e) => !e.inert);
  for (const e of inert) e.inert = true;
  document.head.append(style);
  document.body.append(bar);
  document.body.classList.add('photo-open');
  bar.focus({ preventScroll: true });

  return {
    S, bar,
    say(msg) { if (text.textContent !== msg) text.textContent = msg; },
    /** the count changes twice a second or so: shown, but not read out each time */
    count(msg) { text.setAttribute('aria-live', 'off'); text.textContent = msg; },
    announce(msg) { text.setAttribute('aria-live', 'polite'); text.textContent = msg; },
    progress(f) {
      const v = Math.min(1, Math.max(0, f));
      fill.style.transform = `scaleX(${v.toFixed(4)})`;
      track.setAttribute('aria-valuenow', String(Math.round(v * 100)));
    },
    canSave(on) { save.disabled = !on; },
    /** only words and the way back */
    message(msg) { track.hidden = save.hidden = true; track.style.display = save.style.display = 'none'; text.textContent = msg; back.classList.add('main'); back.focus(); },
    close() {
      for (const t of ['keydown', 'keyup', 'keypress']) window.removeEventListener(t, keys, true);
      document.body.classList.remove('photo-open');
      for (const e of inert) e.inert = false;
      bar.remove();
      style.remove();
      if (before?.isConnected) before.focus?.({ preventScroll: true });
    },
  };
}
