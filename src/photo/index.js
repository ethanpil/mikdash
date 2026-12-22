// Photo mode: the visitor stops the moment and the view before them is drawn again by following light paths, sharper by the
// second, to save as a picture or leave for the walk. Loaded only when opened (main.js `ctx.photo`), so a boot pays nothing.
// How it works and what it leaves out: docs/decisions/photo-mode.md.
import { createOverlay } from './overlay.js';
import { surfaceUniforms, collect, capture } from './snapshot.js';
import { buildAsync } from './bvh.js';
import { PhotoTracer } from './tracer.js';

const PASSES = 512;                 // the picture is called finished after this many
const SHOW_FROM = 3;                // passes before the picture takes the frozen frame's place
const MAX_PIXELS = 2560 * 1440;     // the working buffers take ≈ 125 bytes a pixel
const TRIANGLES = 1.5e6;            // the world the light travels through (≈ 65 MB on the card)

/** null when this device and quality can make a photo, else which of the two stands in the way */
export function photoObstacle(ctx) {
  const gl = ctx.renderer.getContext();
  const force = ctx.params?.raw?.get?.('photo') === '1';
  if (!ctx.post?.pipeline?.post || !(ctx.quality.photo || force)) return 'tier';
  const ok = gl.getExtension('EXT_color_buffer_float') && gl.getParameter(gl.MAX_DRAW_BUFFERS) >= 4 && gl.getParameter(gl.MAX_COLOR_ATTACHMENTS) >= 4
    && gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS) >= 16 && gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 4096
    && gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT).precision >= 23;
  return ok ? null : 'device';
}

let open = null;

/**
 * Open photo mode on the present view. The promise resolves when the visitor is back in the walk: { passes, saved }.
 * Opening it again meanwhile returns the same promise. Bus: 'photo:open', 'photo:close'. ctx.photo.session while open:
 * { passes, of, ready } (tests read it).
 */
export function openPhoto(ctx) {
  open ||= run(ctx).finally(() => { open = null; });
  return open;
}

async function run(ctx) {
  const { engine, renderer, canvas = renderer.domElement } = ctx;
  if (engine.lost) return { passes: 0, saved: 0 };
  const leave = new AbortController();
  const { signal } = leave;
  const session = { passes: 0, of: +(ctx.params?.raw?.get?.('photoPasses') || PASSES), saved: 0, ready: false };
  if (ctx.photo) ctx.photo.session = session;
  const left = new Promise((r) => signal.addEventListener('abort', r));
  let tracer = null;

  try { if (document.pointerLockElement) document.exitPointerLock(); } catch { /* not locked */ }
  const input = ctx.player?._input?.enabled;       // (the Menu or the welcome may hold part of it off)
  ctx.player?.setInputEnabled?.(false);
  ctx.bus.emit('photo:open', session);
  const ui = createOverlay({ onBack: () => leave.abort(), onSave: () => save() });
  const { S } = ui;

  // the picture has the tier's full resolution, whatever the walk had to drop to (render/adaptive.js)
  const adaptive = ctx.post?.adaptive, was = adaptive && { on: adaptive.enabled, scale: adaptive.scale };
  const fit = () => {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    const pr = Math.min(engine.pixelRatio, Math.sqrt(MAX_PIXELS / (w * h)));
    if (Math.abs(renderer.getPixelRatio() - pr) < 1e-3) return;
    renderer.setPixelRatio(pr);
    ctx.post.pipeline.setSize(w, h);
  };
  const live = () => { fit(); engine.renderFn(0); };
  let resized = false;
  const onResize = () => { resized = true; };   // (engine.js has already resized the canvas: its listener is older)
  const lost = () => leave.abort();             // main.js puts up its notice and reloads the page where the visitor stood
  window.addEventListener('resize', onResize);
  canvas.addEventListener('webglcontextlost', lost);

  function save() {
    if (!tracer || tracer.count < 1) return;
    tracer.present();                            // (toBlob reads the canvas as drawn in this very task)
    canvas.toBlob((blob) => {
      if (!blob) { ui.announce(S.notSaved); return; }
      const a = document.createElement('a'), url = URL.createObjectURL(blob);
      const d = new Date(), z = (n) => String(n).padStart(2, '0');
      a.href = url;
      a.download = `mikdash-${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      session.saved++;
      session.blob = blob;
      ui.announce(S.saved);
      quiet = performance.now() + 2500;
    }, 'image/png');
  }
  let quiet = 0;                                 // the count waits while another word is up
  let set = null;

  const make = async () => {
    const uniforms = surfaceUniforms();
    const rest = () => new Promise((r) => setTimeout(r, 0)).then(() => signal.throwIfAborted());
    if (adaptive) { adaptive.enabled = false; adaptive.set(1); }
    live();
    ui.say(S.reading);
    await new Promise((r) => requestAnimationFrame(r)); // (the bar shows before the work begins)
    await rest();
    const t0 = performance.now();
    set = collect(ctx, uniforms);
    const max = +(ctx.params?.raw?.get?.('photoTris') || (navigator.deviceMemory < 8 ? TRIANGLES / 2 : TRIANGLES));
    const soup = await capture(renderer, ctx.camera, set, uniforms, max, (d, n) => { ui.progress((0.5 * d) / n); return rest(); });
    session.triangles = { kept: soup.count, seen: soup.seen, least: soup.least };
    if (!soup.count) throw new Error('photo: nothing to draw');
    const t1 = performance.now();
    ui.say(S.building);
    ui.progress(0.55);
    const tree = await buildAsync(soup.pos, soup.pack, signal);
    const t2 = performance.now();
    ui.say(S.shaders);
    ui.progress(0.8);
    tracer = new PhotoTracer(ctx, set);
    session.tracer = tracer;
    await tracer.init(tree, signal);
    session.times = { read: Math.round(t1 - t0), tree: Math.round(t2 - t1), programs: Math.round(performance.now() - t2), nodes: tree.nodeCount };
    session.skipped = set.skipped;
    signal.throwIfAborted();
    ui.progress(0);
    ui.say(S.first);
    let shown = 0;
    await new Promise((resolve, reject) => {
      signal.addEventListener('abort', resolve);
      const frame = () => {
        if (signal.aborted) return;
        try {
          if (resized) {
            // a new size: the frozen walk again until the picture has begun anew
            resized = false;
            tracer.unhook?.();
            live();
            tracer.hook();
            ui.canSave(false);
          }
          if (tracer.tick()) {
            const n = (session.passes = tracer.count), now = performance.now();
            if (now > quiet) ui.count(n < session.of ? S.drawing(n, session.of) : S.done);
            ui.progress(n / session.of);
            // often at first, when every pass shows; then as the gain slows
            if (n === Math.min(SHOW_FROM, session.of) || n >= session.of || (n > SHOW_FROM && now - shown > Math.min(2000, 100 + 12 * n))) {
              tracer.present();
              shown = now;
              session.ready = tracer.count > 0;    // (a dark room's picture begins once more: tracer.js adapt)
              ui.canSave(session.ready);
            }
            if (n >= session.of && session.ready) { ui.announce(S.done); return wait(); }
          }
          requestAnimationFrame(frame);
        } catch (e) { reject(e); }
      };
      // finished: nothing runs any more but a watch for a new size
      const wait = () => { if (signal.aborted) return; if (resized) frame(); else setTimeout(wait, 200); };
      frame();
    });
  };

  try {
    const no = photoObstacle(ctx);
    // the walls and buildings that a boot shows only later (main.js, the deferred materials) belong in the picture
    if (!no && ctx.photo?.settled) {
      ui.say(S.reading);
      await Promise.race([ctx.photo.settled, left]);
      signal.throwIfAborted();
    }
    // the moment stands still: no updates, no frames (the loop's clock starts afresh in engine.start)
    engine.stop();
    if (no) { ui.message(S[no]); await left; } else await make();
  } catch (e) {
    if (!signal.aborted) {
      console.error('[photo]', e);
      tracer?.unhook?.();
      ui.message(S.failed);
      await left;
    }
  } finally {
    window.removeEventListener('resize', onResize);
    canvas.removeEventListener('webglcontextlost', lost);
    tracer?.dispose();
    set?.dispose();
    ui.close();
    delete session.tracer;
    if (ctx.photo) ctx.photo.session = null;
    ctx.player?.setInputEnabled?.(input && typeof input === 'object' ? input : true);
    if (!engine.lost) {
      if (was) {
        renderer.setPixelRatio(engine.pixelRatio * adaptive.scale);
        ctx.post.pipeline.setSize(canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight);
        adaptive.set(was.scale);
        adaptive.enabled = was.on;
      }
      engine.start(ctx);
    }
    ctx.bus.emit('photo:close', session);
  }
  return { passes: session.passes, saved: session.saved };
}
