// Exact time: the dial of the day's seasonal hours with the day's services as arcs, the clock's play / pause and speed,
// the date, the zmanim and how the hours are counted (timepanel.js). An arc opens that service's card under the dial.
import { createTimeControl } from '../timepanel.js';
import { renderCard } from '../console/card.js';
import { seasonal, fromDial } from '../format.js';

export function timeSection(app) {
  const { ctx } = app;
  return {
    id: 'time', builtin: true,
    section: {
      id: 'time', label: { en: 'Choose exact time', he: 'בחירת שעה מדויקת' }, icon: 'time', order: 112, page: true, fullDetent: true,
      mount(el) {
        let card = null;
        const ctl = createTimeControl(app, { onArc: (ev, slot) => onArc(ev, slot) });
        function onArc(ev, slot = ctl.arcSlot) {
          const c = app.describe(`event:${ev.id}`);
          if (!c) return;
          card = renderCard(app, c);
          slot.replaceChildren(card.el);
          requestAnimationFrame(() => { card?.el.scrollIntoView({ block: 'nearest', behavior: app.reducedMotion() ? 'auto' : 'smooth' }); card?.focus(); });
          ctx.bus.emit('ui:card', { ref: `event:${ev.id}`, card: c });
        }
        el.append(ctl.el);
        // LT / RT on a gamepad: ∓ 1/12 seasonal hour
        app.stepClockFn = (hours) => { const z = ctx.time; if (z?.zmanim) z.set(fromDial(z, seasonal(z, z.t).s + hours)); };
        return {
          show(opts = {}) {
            ctl.rebuild();
            if (opts.focusEvent) { const ev = app.findEvent(opts.focusEvent); if (ev) onArc(ev); }
            if (opts.section === 'hours') ctl.openHours();
          },
          hide() {},
          update() { ctl.update(false); card?.update(); },
          control: ctl,
        };
      },
    },
  };
}
