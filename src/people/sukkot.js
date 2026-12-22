// Sukkot's own poses and things (sukkot-clips.js, sukkot-props.js), added to the people system the first time one of its
// scenes loads: an ordinary day bakes and builds none of it. The boys' rigs get the poses of the four kinds.
import { CLIP_KIT, HUMAN_CLIPS, SERVICE_CLIPS, SERVICE_ANY } from './clips.js';
import { PROPS, PROP_KIT } from './props.js';
import { sukkotClips } from './sukkot-clips.js';
import { sukkotProps } from './sukkot-props.js';

let clips = null;
/** first thing in a scene's init, before its pools and crowds are made */
export function addSukkotPeople(ctx) {
  if (!clips) {
    clips = sukkotClips(CLIP_KIT);
    Object.assign(SERVICE_CLIPS, clips); Object.assign(HUMAN_CLIPS, clips);
    for (const n in clips) if (n.startsWith('lulav')) SERVICE_ANY.add(n);
    Object.assign(PROPS, sukkotProps({ ...PROP_KIT, PROPS }));
  }
  const atlas = ctx?.people?.system?.atlas;
  if (!atlas) return;
  for (const rig of ['man', 'elder', 'boy', 'child']) {
    atlas.ensure(rig);                                           // (made ahead in a worker without these: people/prebake.js)
    atlas.extend([rig], rig === 'man' || rig === 'elder' ? clips : Object.fromEntries(Object.entries(clips).filter(([n]) => n.startsWith('lulav'))));
  }
}
