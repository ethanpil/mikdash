// One browser history entry per level of the panel, so the browser's (and the phone's) Back goes one level up.
// Traversals (back / go) are asynchronous: a pushState issued before the popstate of a pending back lands on the wrong
// entry, and a later go(-n) would then leave the page. So every operation is queued and run in order, each traversal
// waiting for its popstate (or 1 s) before the next. A popstate that is not ours is the browser's Back. The queue
// outlives a mount: when the interface is mounted again (a change of language), the old mount's entries are still being
// taken back while the new one opens its pages.
let depth = 0, busy = false, busyT = 0, onBack = null;
const ops = [];

function run() {
  while (!busy && ops.length) {
    const op = ops.shift();
    try {
      if (op === 'push') { history.pushState({ mk: depth + 1 }, ''); depth++; }
      else if (depth > 0) {
        const n = op === 'clear' ? depth : 1;
        depth -= n;
        busy = true;
        clearTimeout(busyT);
        busyT = setTimeout(() => { busy = false; run(); }, 1000);
        history.go(-n);
      }
    } catch { busy = false; }
  }
}
globalThis.addEventListener?.('popstate', () => {
  if (busy) { busy = false; clearTimeout(busyT); run(); return; }
  depth = onBack ? Math.max(0, depth - 1) : 0;
  onBack?.();
});

export const hist = {
  push() { ops.push('push'); run(); },
  pop() { ops.push('pop'); run(); },
  clear() { ops.length = 0; ops.push('clear'); run(); },
  get depth() { return depth; },
  /** fn: the browser's Back was pressed */
  set onBack(fn) { onBack = fn; },
};
