// Tiny DOM helpers + inline icons (no assets).

/** h('div.cls#id', { attrs, on: {click}, style }, ...children) */
export function h(tag, props, ...children) {
  const m = /^([a-z0-9-]+)?((?:[.#][\w-]+)*)$/i.exec(tag) || [];
  const el = document.createElement(m[1] || 'div');
  for (const part of (m[2] || '').match(/[.#][\w-]+/g) || []) {
    if (part[0] === '.') el.classList.add(part.slice(1)); else el.id = part.slice(1);
  }
  if (props && (typeof props !== 'object' || props instanceof Node || Array.isArray(props))) { children.unshift(props); props = null; }
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'class') el.className += ` ${v}`;
      else if (k in el && typeof v !== 'string') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  append(el, children);
  return el;
}

// Listeners on the window, the document or the canvas outlive the interface's own elements, and the interface is mounted
// again when its language changes: listen() ties them to the current mount, endScope() removes them all.
let scope = new AbortController();
export const listen = (target, type, fn, opts) => target?.addEventListener(type, fn, { ...(opts === true ? { capture: true } : opts), signal: scope.signal });
export function endScope() { scope.abort(); scope = new AbortController(); }

export function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

/** Hebrew text node, isolated and right-to-left */
export function he(text, cls = '') {
  return h(`span.he${cls ? `.${cls}` : ''}`, { lang: 'he', dir: 'rtl' }, text || '');
}

export function clear(el) { while (el.firstChild) el.firstChild.remove(); return el; }

/** replace an element's children (null / false / undefined are skipped, arrays flattened, as in h()) */
export function fill(el, ...children) { clear(el); return append(el, children); }

/** set textContent only when it changed (avoids layout churn in per-frame updates) */
export function setText(el, text) {
  const s = String(text ?? '');
  if (el.textContent !== s) el.textContent = s;
}
