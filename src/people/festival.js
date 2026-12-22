// The festival scenes' own poses and things (festival-clips.js, festival-props.js), added to the people system the first
// time such a scene loads: an ordinary day bakes and builds none of it.
//   addFestivalPeople(ctx)   call it first in a scene's init, before its pools are made
import { CLIP_KIT, HUMAN_CLIPS, SERVICE_CLIPS } from './clips.js';
import { PROPS, PROP_KIT } from './props.js';
import { festivalClips } from './festival-clips.js';
import { festivalProps } from './festival-props.js';

let clips = null;
export function addFestivalPeople(ctx) {
  if (!clips) {
    clips = festivalClips(CLIP_KIT);
    Object.assign(SERVICE_CLIPS, clips); Object.assign(HUMAN_CLIPS, clips);   // (a rig baked from now on has them too)
    Object.assign(PROPS, festivalProps({ ...PROP_KIT, PROPS, clips }));
  }
  ctx?.people?.system?.atlas?.extend(['man', 'elder'], clips);
}
