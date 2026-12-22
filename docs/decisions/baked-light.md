# baked-light: bounced light outdoors, scanned stone, watertight meshes

Format: **choice**: why; what was considered instead.

## Bounced light
- **A 3 m grid of light over the Mount, path-traced offline** (`tools/bake/gi.cpp`). Outdoors the app had a sky lookup that
  ignored everything round the point, so a shaded wall facing a sunlit court was lit by blue sky alone and looked like a
  blue tile. The grid holds the sky each point sees and the sunlight that reaches it off stone, up to the last bounce that
  matters, for 21 directions of the Sun. Considered: lightmaps (every mesh would need a second UV set and tens of MB),
  screen-space GI (too dear for low, and it cannot see the wall behind the visitor).
- **One texture replaces one lookup.** Every lit program reads one small 3D texture in place of the outdoor irradiance map,
  so the weakest tier gets it too. Its GPU cost on the HD 4600 has **not been measured** (no GPU where it was built):
  A/B with `?gi=0`.
- **The Sun stays live.** Shadows, the Sun's path and the clock work as before; a worker re-mixes the grid when the key light
  has moved half a degree. If the files do not load, the old lookup is used. The Moon uses the same terms.
- Rooms keep their own light (`env/interiors.js`), which already accounts for doors that open and close.
- **The bake depends on the geometry.** After moving a wall, run `tools/bake/export-soup.mjs`, `gi.cpp`, `gi-pack.py`
  (commands at the top of each file; about 6 minutes at 512 rays on 4 cores).
- `mkGi` leaks: a wall thinner than a cell can pass a little light from one side to the other. The lookup is offset along the
  surface normal, which hides it at the Azarah's 5-amah walls.

## Scanned stone
- **The research draws the wall, the scan fills the stone.** Courses, block sizes, margins, joints and colours still come from
  the generators. A set with `scan:` (`gen/sets.js`) has a photographed surface laid into each block while it bakes: each
  block takes its own shifted patch, so no joint is crossed and no two stones match. Considered: ready-made wall textures
  (their coursing is not the one in the sources).
- The scans are stored without their own colour: `tools/bake/scan-pack.py` divides out the mean and the slow drift. They add
  variation to the researched colour and never set it. The altar stays white lime.
- **Low has a close-up layer now** (`micro: 'plain'` in `quality.js`): one extra fetch, paid for by the removed sky lookup.
  Medium and up keep the chisel strokes as well (`'comb'`). `detail` stays a whole number: modules index arrays with it.

## Meshes
- Box meshes are welded at T-junctions and thin ledges get a leaning normal on the FXAA tier (`world/gridmesh.js`): the
  sparkling white specks along walls and crowns on low were cracks and ledges thinner than a pixel.

## The city and the hills
- **Every house within 400 to 1100 m of the Mount (by tier) has small high windows, and some a door**: one dark quad each, 5 cm
  proud of the wall; a cut opening costs fifteen times as much and cannot be told apart at that distance. The houses on the
  walkable streets keep their real, recessed openings.
- **Walls are mostly limestone** (dressed or rubble) in place of about 60 % dark rubble and roof earth, still a value step
  below the Temple's marble.
- **Groves only outside the city**: in Jerusalem "no gardens or orchards are made" (Bava Kamma 82b). The same baraita
  forbids projections and balconies over the public way, so there are none, and no awnings.
- Low: 587 k triangles and 277 draw calls in the Azarah view (sunrise + 120, `at=235,275`), after cutting the added trees back

## Live reflections (ultra)
- **Smooth surfaces mirror last frame's picture** (`render/ssr.js`, `mkReflect`): gold, bronze, silver, water and polished marble
  show people, flames and the wall opposite. One sampler, read inside the lit programs, so no extra geometry pass. Where the
  ray leaves the picture the baked reflection stays. Read at boot (`reflections: 'screen'`), so switching to ultra in play
  needs a reload to get them. `?ssr=0` turns them off; `?ssr=1` gives them to medium and high.
- **A stand-in holds its place in ShaderLib's uniforms**: three replaces a render target's texture by null when it copies a
  material's uniforms, so every reflection was black and unused until a render showed it. Clearing `isRenderTargetTexture`
  instead makes three try to upload it after a resize.

## The Kodesh's gold on low (env/room-mirror.js)
- **A 4 KB picture of the room, taken from medium's own probe** (`tools/bake/room-mirror.mjs`, `room-mirror-pack.py`): by day
  through the open gate, and by the Menorah at night. Low and phones cannot capture the room live; their gold mirrored an
  even box and read as mustard paint. Box-projected, one fetch, inside the gilded rooms' branch only. `?room=0`: as before.
- **Fixed on the way**: the main opening's weight was packed as code + 8 × weight and read with mod 8, right only for a
  weight of 1; the Kodesh's gate has less, so low's gold never saw it. Now code + weight / 2.

## Sunset
- **The horizon term is held to 0.6 of the mean** (`writeGI`, env/index.js): the sky's brightness round the horizon is one
  cosine per colour, which a sunset's narrow glow exceeds; the walls facing away lost more red than they had and turned a
  vivid blue. Seen only in a render at sunset − 15: check a change to this light at sunrise, noon, sunset and night.
