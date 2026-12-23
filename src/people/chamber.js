// The poses and things of the chambers' work (chamber-clips.js, chamber-props.js), added to the people system after the first view: a boot bakes none.
import { CLIP_KIT, HUMAN_CLIPS, SERVICE_CLIPS } from './clips.js';
import { HELD_VESSELS, PROPS, PROP_KIT } from './props.js';
import { chamberClips } from './chamber-clips.js';
import { chamberProps } from './chamber-props.js';

let clips = null;
export function addChamberPeople(ctx) {
  if (!clips) {
    clips = chamberClips(CLIP_KIT);
    Object.assign(SERVICE_CLIPS, clips); Object.assign(HUMAN_CLIPS, clips);
    const things = chamberProps({ ...PROP_KIT, PROPS });
    Object.assign(PROPS, things);
    for (const k in things) if (k[0] !== '_') HELD_VESSELS.add(k);        // drawn in a man's hands at LOD 2 too (≈ 3 m away on low)
    for (const k of ['salt', 'hide', 'dough', 'billet', 'coins', 'seal']) HELD_VESSELS.add(k);
  }
  ctx?.people?.system?.atlas?.extend(['man'], clips);
  ctx?.people?.system?.atlas?.extend(['elder'], { sit_down: clips.sit_down });
}
