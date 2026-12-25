# The realism and performance audit (December 2026)

A checklist for three.js scenes (grounding, collision, materials, light, sky, reflections, lens, stability, speed) was gone
through step by step. What was found and changed, what was checked and left, and what does not exist here.

## Tools it left
- `node src/world/dev/geo-check.mjs [--q low,high] [--only float,fight,wound,collide] [--part altar]`: builds the world in Node and
  lists pieces that touch nothing, faces that lie in one plane (flicker), faces turned inside out or lit from behind, and things
  a visitor walks through. `--who "X,Y,Z"` names the source lines that made a surface. Known false alarms: the gold gate's
  leaves against the wall they lie on when open, and the folds of the curtains.

## 1 Grounding, physics, motion
- Floating logs, jars and rosettes set down; a table's legs on low. A log pile's lowest logs may show a gap of a few mm on low
  (few-sided logs).
- Falling, flying, easing and the feet's corrections were steps per frame: now exact functions of the time passed, the same at
  30 and 144 frames a second.
- Feet: `feet-check` 0.7 % of frames drift over 12 cm/s, as before.

## 2 Collision and clipping
- Jars, hide and instrument racks, the nazirites' pots, the laver's wheel and the open leaves of the Mount's chambers are solid
  (`kit.block`: an invisible box, no triangles of the thing itself).
- Coplanar faces parted at the approaches, stoas, soreg, gates, courts and altar. Revolved shapes keep a sharp edge sharp
  (`latheCreased`, geom.js: it adds profile points, so read `g.parameters.points`, never the profile you passed).
- The near plane follows the picture's shape and field of view (`fitNear`, core/engine.js), so a wall one stands at is never cut
  open on a wide screen.

## 3 Materials
- Colour spaces, packed roughness/metalness/AO and texel density: right already. Firewood's roughness and the figures' skin and
  cloth now take the tier's anisotropy. On a multisampled canvas (phones) the lattice's and olives' cut edges are smoothed
  (`alphaToCoverage`).
- Plank doors have real V joints between their boards; the raised strips before them flashed as dashed white lines.

## 4 Light
- A room's opening read 0 from its plane outward in the shader and in the visibility bricks (the meter's copy was corrected
  before, room-light.md): a black band down every column and across the floor along the stoas' open side on low and medium. All
  three copies now read it as from the plane. They must be changed together: `mkAperture`, `cheapAperture`, `mainVisibility`.
- A visibility texel that lies outside its room holds what the room's wall sees (texels are up to 8 m long): a dark, sharp-edged
  corner in the stoas went with it.
- The stoas' roofs cast: the ceiling alone ends at the wall, and the shadow map's soft edge let a line of sun in there.
- The closed rooms were looked at one by one at midday: no other leak.

## 5 Sky and air
- Nothing to change: a physical sky with clouds that move by the date and hour, aerial perspective; flames, smoke and sparks
  fade where they meet a surface from medium up (low has no depth picture to do it with).

## 6 Reflections
- Ultra's live reflections halve the crossing seven times instead of four and start with less noise: polished copper was speckled.

## 7 Lens
- AgX, SMAA/FXAA/MSAA by tier and a bloom that starts above the exposure: left.

## 8 Stability
- Going round the same places and hours four times: geometries, textures, programs and memory settle after the first round.
- Low draws 160–310 calls a frame. High and ultra draw more because of the depth pre-pass and two sun shadow cascades.

## 9 Speed without loss
- The altar fire's shadow map leaves out the land beyond the Mount's walls and what lies past the light's reach (12 % fewer
  triangles a refresh).
- Not done, and why: KTX2 (most textures are made on the GPU at load; the few files are small as WebP and would grow), Draco or
  Meshopt (the prepared parts have their own compact format), freezing the last 219 matrices (well under 0.1 ms a frame).

## Not here
Vehicles, projectiles, ragdolls and window glass.
