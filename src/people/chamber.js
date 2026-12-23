// The poses of the chambers' work (chamber-clips.js), added to the people system after the first view: a boot bakes none.
import { CLIP_KIT, HUMAN_CLIPS, SERVICE_CLIPS } from './clips.js';
import { chamberClips } from './chamber-clips.js';

let clips = null;
export function addChamberPeople(ctx) {
  if (!clips) {
    clips = chamberClips(CLIP_KIT);
    Object.assign(SERVICE_CLIPS, clips); Object.assign(HUMAN_CLIPS, clips);
  }
  ctx?.people?.system?.atlas?.extend(['man'], clips);
}
