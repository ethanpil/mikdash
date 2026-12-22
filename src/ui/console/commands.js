// Built-in commands for search: the clock, bird's-eye and walking, captions, sound, the tours, the first screen, what is
// ahead. Each: { id, title: { en, he }, keywords, key?, when?, run(app) }. Modules add theirs through the registry.
import { soundToggle } from '../shell/sound.js';
import { t, N } from '../i18n/index.js';
import { TOURS } from '../../tours/index.js';

const LIST = [
  { id: 'pause', title: N('Stop the clock'), keywords: ['pause', 'freeze', 'time', 'hold'], key: 'P', when: (a) => !a.ctx.time?.paused, run: (a) => a.ctx.time?.pause(true) },
  { id: 'play', title: N('Let the clock run'), keywords: ['play', 'resume', 'start', 'time', 'unpause'], key: 'P', when: (a) => !!a.ctx.time?.paused, run: (a) => a.ctx.time?.pause(false) },
  ...[1, 10, 60, 600].map((n) => ({
    id: `speed-${n}`, title: n === 1 ? N('Clock at real speed') : N('Clock {n} times faster'), vars: { n }, keywords: ['speed', 'fast', 'faster', 'time', 'clock', `${n}x`, `${n}×`],
    run: (a) => { a.ctx.time?.setSpeed(n); a.ctx.time?.pause(false); },
  })),
  { id: 'fly', title: N('Bird’s-eye view'), keywords: ['fly', 'air', 'above', 'bird'], key: 'F', when: (a) => a.ctx.player?.mode !== 'fly', run: (a) => a.birdseye.up() },
  { id: 'walk', title: N('Back to walking'), keywords: ['walk', 'land', 'ground'], key: 'F', when: (a) => a.ctx.player?.mode === 'fly', run: (a) => a.birdseye.down() },
  { id: 'subtitles-on', title: N('Captions on'), keywords: ['subtitles', 'captions', 'text'], when: (a) => a.ctx.settings.get('captions') === false, run: (a) => a.ctx.settings.set('captions', true) },
  { id: 'subtitles-off', title: N('Captions off'), keywords: ['subtitles', 'captions', 'text'], when: (a) => a.ctx.settings.get('captions') !== false, run: (a) => a.ctx.settings.set('captions', false) },
  { id: 'sound-off', title: N('Sound off'), keywords: ['mute', 'silence', 'quiet', 'audio', 'volume'], when: (a) => a.ctx.settings.get('volume') > 0, run: (a) => soundToggle(a.ctx) },
  { id: 'sound-on', title: N('Sound on'), keywords: ['unmute', 'audio', 'volume'], when: (a) => !(a.ctx.settings.get('volume') > 0), run: (a) => soundToggle(a.ctx) },
  { id: 'welcome', title: N('The first screen again'), keywords: ['welcome', 'intro', 'start', 'introduction', 'tutorial'], run: (a) => { a.close(); a.welcome?.show(); } },
  { id: 'ahead', title: N('What is in front of me?'), keywords: ['ahead', 'front', 'what is this', 'inspect', 'look'], key: 'E', when: (a) => !!a.ctx.inspect?.pickCenter, run: (a) => a.whatsAhead?.() },
];
export const commands = () => [
  ...LIST.map((c) => ({ ...c, title: { en: c.vars ? c.title.replace('{n}', c.vars.n) : c.title, he: t(c.title, c.vars) } })),
  ...TOURS.map((r) => ({ id: `tour-${r.id}`, title: { en: `Tour: ${r.title.en}`, he: `סיור: ${r.title.he}` }, keywords: ['tour', 'guide', 'guided', 'סיור', r.id, r.day || '', r.lead?.en || '', r.lead?.he || ''].filter(Boolean), run: (a) => a.startTour(r.id) })),
];

/** "Map", "Exact time"…: one command per page (built-in and modules'), so a search for its name finds a way there */
export function sectionCommands(app) {
  return (app.modules?.sections?.() || []).map((rec) => {
    const s = rec.def.section;
    const l = typeof s.label === 'string' ? { en: s.label } : s.label;
    return {
      id: `open-${s.id}`, title: { en: l.en || s.id, he: l.he }, keywords: [(l.en || '').toLowerCase(), l.he || '', s.id, 'section', 'menu', 'open', 'show'],
      key: s.keyCap || null, run: (a) => a.open(s.id, { from: 'nav' }),
    };
  });
}
