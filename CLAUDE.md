# Mikdash — project notes for developers and LLMs

Browser 3D walk-through of Har HaBayit and the Second Temple (three.js r186, WebGLRenderer, Vite).
Read `ARCHITECTURE.md` first: it holds the contracts, ownership map, frames/units and verification tools.

## Standing requirements from the user
- Accuracy to the research is paramount and drives every scene.
- People, animals, objects and textures in every scene must be ultra-realistic and properly attired for their role.
- Something must always be going on: between major rites, individuals' offerings (olah, chatat, asham, shelamim,
  todah, meal and bird offerings, libations) run whenever the halachah allows (between the two temidim, not on
  Shabbat) and are watchable from the "Happening now" list and the map; at night, the burning of the day's limbs and
  fats, the watch and the other night duties continue. `tools/coverage.mjs`/`validate-schedule.mjs` guard this.
- The map is labeled, shows the user's position and live activity per area, and lets the user select an area and go.
- Start: slightly before dawn at the outer (Chel) steps leading into the Temple.

## Ground truth
- The research lives one level up (`../report/parts/*.md`, `../sources/`), outside this repository: it is not
  published with it. It is the authority.
- `../engine/temple_manifest.json`, `../diagrams/`, `../video/` are SAMPLES (the user said so): use them only as
  cross-checks, never as the source of coordinates, timings or visual design.
- Geometry at runtime comes only from `src/data/site.js` (research-derived, self-checked dimension chains).

## Non-obvious choices (keep updated)
- Site frame X east / Y north / Z up in amot; world frame meters with −z north. Default amah 48 cm (R' Chaim Naeh).
- Figures draw prepared parts (heads, hands, feet, hair, tunics, mantles, mitres, beasts: `tools/bake/people`,
  `src/people/prepared.js`) fitted to the same rigs, through the same recipes, batches and programs; a part that is missing is
  modelled procedurally as before. They load after 'firstFrame'; `?prepared=0` leaves them out. Rebuild and lessons:
  docs/decisions/people-prepared-assets.md. Checks that build figures take `--prepared low|medium|high`.
- Procedural first, for size, licensing and load speed; prepared assets are allowed when made by our own scripts
  (`tools/bake/`, runtime files in `public/assets/`) or CC0, each noted in `docs/ASSETS.md`.
- Outdoor bounced light is baked (`tools/bake/gi.cpp` → `public/assets/gi/`, `src/env/gi.js`): one small 3D texture replaces
  the outdoor irradiance lookup on every tier. It depends on the geometry: after moving a wall outdoors, re-run
  `export-soup.mjs`, `gi.cpp`, `gi-pack.py`. The horizon term (`giH`, env/index.js `writeGI`) is held to 0.6 of the mean: one
  cosine cannot hold a sunset's glow and turned the walls facing away blue. `?gi=0` (docs/decisions/baked-light.md).
- Scanned stone (`public/assets/scan/`, `scan:` in `materials/gen/sets.js`) only roughens the researched blocks: coursing,
  joints and colour still come from the generators. `quality.micro` is the close-up layer; `detail` must stay a whole number.
- MkInteriors is declared twice, in `MK_BLOCK` (interiors.js) and as GLSL text (interiors-glsl.js): change both together.
- Phones take the same tiers spent differently (`PHONE`, `LEAN` in quality.js: the canvas's own MSAA, higher pixel ratio, no
  post) and at most 60 fps; `ctx.saver` (core/saver.js) holds 30 fps on the setting or a low battery. A lost graphics
  context reloads lean for an hour.
- Low's gold mirrors a prepared 4 KB picture of the Kodesh (env/room-mirror.js); ultra mirrors last frame's picture
  (render/ssr.js, `reflections: 'screen'`, read at boot).
- Simulation is a pure function of sim time so the clock can be scrubbed/jumped instantly.
- `THREE.Clock` is deprecated in r186 → engine uses `THREE.Timer`.
- Dev machine GPU is an Intel HD 4600: the `low` tier is tuned against it.
- three r186: `PCFSoftShadowMap` is removed (use `PCFShadowMap`); cascaded sun shadows use the native
  `three/addons/lights/SunLight.js` (exactly 2 cascades), not `CSM.js`, which clobbers material `onBeforeCompile`.
- `postprocessing` BlendFunction.SCREEN darkens HDR values ≥ 1 — use ADD for light in scene-linear buffers.
  Its GodRaysEffect rejects a sun disc near the far plane, so render/ has custom sun shafts (ultra).
- Light units: photometric × `ctx.env.preExposure`; tone mapping AgX + look (gain 1.15 for ACES parity).
- Env replaces three's fog and tonemapping shader chunks globally (aerial perspective before tone mapping).
- Materials are baked on the GPU at load (`src/world/materials/gen`). On ANGLE/D3D11 keep generator shaders
  loop-free, read noise from basis textures, single output: ALU noise or MRT costs 0.3–3 s per program on the
  HD 4600. Features narrower than a texel must be widened/faded or they alias. `?matfx=0`, `?mattex=0` debug.
- Masonry/sheet keys draw their joints analytically on low/medium (patch.js `mkJoint`: course coordinate + the jump of
  the block-local distance in the albedo alpha, box-filtered, ALU only, no new sampler or program); bake-side, coarse
  textures (>= 11–16 mm a texel) bake the MEAN of what they cannot resolve (pits, pecking, cavities) and drop detail
  above their Nyquist frequency instead of aliasing it; there the wall masonry's stone-to-stone variation is halved
  (`calm`) and the Herodian walls' baked AO eases to its mean between 8 and 32 m (`FOOT_AO`), or far walls read as a
  patchwork of bricks (docs/decisions/materials-realism.md).
- Worn ways are uniform data on the shared route code (patch.js `mkWear`; materials/index.js `wearUniforms(kind)`:
  `wear: true` the Mount's routes, `'steps'` the middles of the east-axis flights): no new program or sampler. Inside a
  route the code also eases the key's macro dust tint, so a "darker, polished" band nets to nothing (the Azarah's was
  dropped for that; docs/decisions/lifelike-wear.md).
- Clouds are read only by the visible sky dome and the stars: they never light the courts. Cumulus are prepared offline
  (`tools/bake/clouds.py` → `public/assets/clouds/`, three skies: few, scattered, broken): whole-sky maps in an azimuthal
  equidistant projection holding opacity, sky light and the sunlight from 5 light directions, which the dome weighs by the
  Sun's or Moon's direction (3 fetches a sky pixel on every tier, no loop; maps 1024² where `ao: 'volume'` or no post,
  else 2048²). Only the date's sky is loaded (a worker decodes it; in play after 'firstFrame' and faded in; shot mode waits).
  The cirrus is one tile baked in a Worker (`src/env/clouds-core.js`, IndexedDB-cached). Weather is a pure function of the
  date (`?clouds=0`, `?cumulus=`, `?cirrus=`); the cumulus map turns about the zenith by 0.5°/sim-minute; opacity drops
  with clock speed above 60× so a scrubbed sky does not strobe (docs/decisions/clouds-panorama.md).
- The altar's smoke is one ribbon per plume, a straight column (Avot 5:5; Yoma 21b), lit by the key light at half
  saturation. Its form and self-shadow are frames of a simulated plume (`tools/bake/smoke.py` → `public/assets/smoke/`,
  one array texture, loaded after 'firstFrame'; `?smoke=0` and the wait: the noise ribbon). Lay it up the column along
  ∫dh / r (square texels), and get the slowing rise from two drifting layers, not by stretching the tile. The incense is
  a noise staff to the ceiling with a veil under it (`fx.smokeVeil`, sim time). In the fx scene a program is compiled
  against `fx.scene`'s lights (none), not `ctx.scene`'s. Flames fade toward their card's sides and top (a torn tongue at a card edge tone-mapped to a pale flap on
  low). Lamps use the `style: 'oil'` flame preset: one small steady teardrop, no sparks (docs/decisions/sky-smoke-fire.md).
- Stars twinkle on every tier (the shader's existing term, on env's real-time clock, not sim time). Fog's surface
  aerosol follows the night's inversion: × (1 + `MORNING_HAZE` 1.5) from evening twilight until the Sun is 4° up, × 1 by
  30° and all afternoon, a function of the Sun's position; `api.haze` stays the user multiplier, `api.hazeDiurnal` reads
  out the factor (reconstruction; docs/decisions/lifelike-atmosphere.md).
- Nav is built in a Worker by rasterising collider triangles into a 0.5 m multi-level grid; a coarse block graph
  steers A*. Half-amah stairs need sub-step probes (|Δh| up to 0.8 m per cell when each rise ≤ 0.35 m).
- The background (crowd, birds, sheep, insects, wind, water, fires) is public-domain recordings (`tools/bake/sounds.py` →
  `public/assets/audio/`, `src/audio/recordings.js`), because the synthesised one was heard as moaning; the service's own
  sounds are synthesised in module Workers (`src/audio/worker.js`). Never bring back a bed that holds a tone at
  100–900 Hz: `node src/audio/dev/recordings-test.mjs`; `mixdown.mjs --out DIR` writes a minute of each hour to listen to.
  Weakest synthesised sound: the Levites' voices, kept under the lyres (docs/decisions/sound-recordings.md). The shofar and the two trumpets
  beside it are one synthesised buffer (`shofar-set`, times in timeline.js `SHOFAR_SET`; no free recording was found).
- `?debug=audio` opens an audition panel. Psalm melodies, choir size on low/medium, which birds and when, insect season:
  reconstruction (docs/decisions/audio.md).
- Wind bed gain = daylight × `windShape` (ambience.js): sim-time value-noise gusts (flat at ≥ 30× clock), an afternoon
  breeze (reconstruction) and env's per-date cumulus cover read from `ctx.env.clouds.uniforms.uCuUV.value.w` (no second
  weather model). The visitor's own barefoot steps (Berakhot 9:5) are one `footsteps` cue with `steps: 1` per stride from
  `ctx.player.position` (not in fly mode, ≤ 4.5 m/s, no camera jumps); an abrupt snap of the feet within a stride is a
  stair (`surface: 'stair'`); `ambience.setLayer('steps', 0)` mutes them. `node src/audio/dev/lifelike-test.mjs` checks
  both offline; nobody has listened to either (docs/decisions/lifelike-audio.md).
- Offerings: notar is burned by day only; at night the visible burning is the fats and limbs on the altar, turned
  all night (Rambam TuM 1:6); weekday fats are not burned on Shabbat, so Friday night shows the fire alone.
  Frequencies in OFFERING_RULES are totals that include the composite sets (yoledet, zav, nazir, metzora): stage
  from `frequency.alone` with one seeded day quantile, never perDay plus sets.
- People shaders: no dFdx/fwidth inside pattern branches (ANGLE/D3D11 flattens them; 10–18 s compiles); robes use
  a bake-time skirt cage + `clothSkin` flatten pass (MAX_BONES 36); people splice their own `lights_fragment_begin`.
- People CPU: an actor's `object3D` hangs under `people.system.actorRoot`, outside the scene, with `matrixAutoUpdate`
  off (1250+ pooled actors were 60 % of three's per-frame matrix update): move actors only through their setters; hidden
  actors tick lazily (`Actor._flush` before any setter that changes how a figure advances), so read `actor.phase` only
  after a flush. Per-frame code here often runs in Maglev, not TurboFan: a Set's `for…of`, closures, array literals,
  destructuring and `subarray` in a frame loop allocate. Measure with `tools/cpu-prof.mjs` (CDP profile + heap sampling
  that keeps what minor GCs collected); on SwiftShader measure the updaters with `engine.drawing = false`, since frames
  that take seconds run every sim LOD every frame (docs/decisions/perf-cpu.md).
- Idle life is baked into the clips, at no per-frame cost (docs/decisions/lifelike-people.md): `stand`, `stand~k`,
  `stand_hold` and `lead` are 16–20 s, 48-frame loops with one glance (`clips.js glance()`); the animals' `stand` /
  `stand_halter` have three idle variants (`animal-clips.js IDLE`) chosen by seed through `CLIP_VARIANTS`; `sit` /
  `sit_floor` breathe and glance (`sitIdle`), `sleep` / `lie` breathe slower and deeper, a lying animal breathes and
  flicks its ears; `walk~1..3` are the base walk with the head carried differently (legs, arms and stride identical:
  `src/people/dev/walk-variants-check.mjs`). Rites' moments (bow, prostration, blessing, semichah) are untouched. Check a new
  idle with `node src/people/dev/idle-probe.mjs <rig> <clips>` (travel, frame step, loop seam). Auto-advanced poses
  integrate their phase by frame time (`system.js _tick`), not sim time: idle phases do not scrub and differ between
  shot runs; `&pphase=` (debug=people) shows a given moment of an idle.
- Actions are real, not gestured (docs/decisions/actions-real.md: read it before staging a rite). What a vessel holds is in the
  prop's name (`mizrak_silver:blood/0.8>0.4@X,Y,Z`, people/contents.js): compare names with `baseProp()`, never `===`. A thing
  that is carried has its own hold (`PROPS[k].poses`), never the free swing of the arm. `sim/lib/hands.js` works on every script:
  it puts in the reach where a prop changes hands with a table or the floor, draws what lies beside a man, fills vessels at a
  `receive`. A cast onto the altar's fire leaves the hand at `LET_GO` (lib/throw.js), any other at `RELEASE[clip]` (contents.js);
  from there `ctx.altarFire` draws it.
- Nothing lies on the altar's piles without a hand: every log and shovelful is drawn from the minute a man lets it go (g2/woodwork.js,
  world/altar/wood-live.js, a pure function of the minute); actions-check's `itself` must stay 0.
- Feet: people/footwork.js holds the bearing foot to the floor at starts, stops, turns and bends, whatever path a script gives; it
  steers the walk's phase to the step it is on. Men abreast walk their own lane's metres (`Itin` `out.mf`, `Route.laneAt`), not the
  leader's. A pose without a walk that is carried along is a fault of the script. The hem follows a trailing leg (cloth.js `trail`).
- A prop or a clip has one name in the whole project: the sets are merged and the later one wins silently (`props-build.mjs` finds clashes
  and doubled keys). A thing that goes from hand to hand while both men stand (`table: 'hand'` on the step) keeps hands.js from
  putting in a reach to a table. A gate's minutes come from its men (`leaf.js`), only where the buildings are built: `openSim({ world: true })`.
- Firewood is drawn from photographed bark and split faces (`tools/bake/firewood.py`, `world/altar/woodpile.js` `makeLog`), one
  recipe for the piles, the wood chamber's stacks, the hearths and the logs in the hand (docs/decisions/altar-fire-real.md).
- Checks without a browser: `node src/people/dev/actions-check.mjs --date D` (every rite of a day against the rules above, with its
  sample count: a choreography that fails to load is otherwise silent), `feet-check.mjs`, `props-build.mjs`, `touch-check.mjs` (does the hand meet its thing? read its list, it does not know locks). `node-sim.mjs` runs the
  simulation in node; it must send `firstFrame` (seven choreographies plan only then) and stubs `ctx.altarFire`: a method added there
  needs its stub. Vite's node loader does not report a name declared twice in a module; `vite build` does.
- Curtains (the parochot, gate curtains, the lul's) and door leaves are movables, not colliders: a `ctx.physics.raycast`
  passes them. Anything that samples what the eye sees from a room must stop at the room's box unless the ray leaves
  through an open aperture (render/fx `roomExit`): fx's firelight adaptation saw past both parochot to the Azarah behind
  the Heichal and held the night Kodesh at 1/20 of env's exposure on every tier (black on low; docs/decisions/kodesh-night-fx.md).
- Performance (HD 4600, Edge, cold production, `tools/warmup-check.mjs`, play): first frame low ~13 s, medium ~22 s,
  high ~30 s, ultra ~37 s (gate-core; 20/35/52/64 before it, 56/115/190/235 before the perf pass). What the first view
  does not draw compiles after it: people hold every program but the far figures' and the props' LOD1 unless a figure in
  sight needs one; world materials the boot camera cannot see (an id pass) are hidden and revealed after the first view
  (docs/decisions/gate-core.md). Lessons: a synchronous WebGL query (getProgramParameter, getUniformBlockIndex,
  getProgramInfoLog, readPixels) waits for all queued GPU work — removing one only moves the wait; anything issued
  during the shader warm-up competes with the first view, so start non-view work after 'firstFrame'; the GPU process
  links three programs at a time, and a program a frame compiles synchronously waits behind every queued one, so
  background compiles (the baker's later kinds too) go through render/warmup.js `compileLater`, whose budget is
  the renderer's UNLINKED PROGRAMS, not queued objects (≤ logical cores − 2, none for 2.5 s after Enter): a program issued
  while all of ANGLE's (cores − 1) link workers are busy blocks the GPU process, which froze play 1–10 s after Enter
  (gate-core-r2); a shadow pass keys its depth programs
  with the light state the depth pre-pass left (all the scene's lights, see `prepassLight` below) and no fog, so
  warmup.js compileDepth compiles them with the scene's lights and its fog lifted; CSS animations of box-shadow/filter repaint every frame (the tag
  pulse cost 11 fps) — animate transform/opacity only; fps here is quantized by vsync, so A/B in-page, interleaved, in
  normal play.
- Every scene light carries the depth pre-pass's layer (render/prepass.js `prepassLight`, called where a light is made:
  env's key light, fx's fire-light pool, the cascades' SunLight). A light without it changes three's light state twice a
  frame and every lit material is re-keyed in the main pass (getProgram for 70+ materials: ≈ 1 ms of JS and ≈ 250 KB of
  garbage a frame); the pre-pass's warm-up compiles with `ctx.scene` as its light scene, because three keys even
  MeshDepthMaterial by the light counts (docs/decisions/perf-cpu.md, round 2).
- Landscape batches (the kits' city and Mount batches, the rocks, the groves' far level, the stoa columns) are split into
  cells round the Mount so three culls what lies behind the viewer (world/sectors.js: a disc, then rings × 6 sectors; a
  plain wedge from the centre never culls for a viewer on the Mount, its sphere holds the apex). A cell under 4000
  triangles joins one remainder piece per batch and a batch that would be mostly remainder stays whole: −20 to −27 % of
  the frame's triangles for +16 to +33 draw calls. Split after the kit has registered its colliders. `?sectors=0` builds
  them whole: the GPU benefit was never measured (no GPU where it was built), so A/B it on the HD 4600 before widening.
- A point on an opening's plane, or in a room's margin just beyond it, reads that opening as from the plane itself
  (env/interiors.js `apertureFraction`, `APERTURE_BEYOND`). It read 0, so an eye standing in a stoa's open side or in any
  doorway was metered as in a closed room: the court 16–20× over, white at any hour. The stoas are `colonnade` volumes:
  the share of the view that leaves between the columns (`viewOut`) is metered at the outdoor level. The shader's
  `mkAperture` and the visibility bricks read it the same way since the realism audit (they drew a black band there).
- A dim room by day is lifted toward the court's level, for whoever looks, from outside too, and the exposure of an eye inside is
  lowered by the same factor (env/interiors.js `liftOf`, `mkLift` in the shader, `?roomlift=0`): without it every room was black
  from outside and lit up on the step through its door (docs/decisions/room-light.md).
- The visitor walks 2 m/s, runs 7; the thumb stick's push sets the speed (`stickSpeed`, up to 6.5, two fingers × 1.7), a trip the
  visitor asks for is the brisker the longer it is (`BRISK`), and all of it goes × the clock's speed (up to 8), or nobody could be
  followed in fast time. A tour keeps its own time.
- On low the simulated flames are brightened in the dark (`dark` in FLAME_FS): there is no bloom, and they blend after tone mapping.
- Tier features are capability flags in `src/core/quality.js` (shadows static/cached/cascaded, shadowFilter, aa, ao,
  interiors); code reads flags, never tier names. Low/medium take room sky visibility and AO from env's visibility volume
  (`env/visibility.js`): per-room bricks of each opening's solid-angle share × the live door weights in the uniform block
  (doors never need a recompute), and a 2 m precinct AO grid ray-marched through a 1 m voxelisation of the collision soup
  in a Worker after the first view (a BVH ray-cast took minutes; huge terrain/plaza triangles must be clipped to the grid
  before voxelising), cached in IndexedDB. Its samplers ride in three's ShaderLib standard/physical uniforms with a
  texture whose clone() returns itself: a sampler3D a program declares but no material binds defaults to unit 0 and
  clashes with the material's own sampler types (GL error, geometry vanishes). Low's sun shadow is 'static' (no per-frame
  pass; figures keep contact shadows) with one hardware PCF tap: three's 5-tap lookup alone cost 4.3 ms of low's frame.
  `tools/goldens.mjs` guards every tier's image (6 views × 4 tiers, noise floor, closer-to-ultra verdicts).
- Photo mode (`src/photo/`, on demand; `ctx.photo.open()`, `?photo=1`): our own path tracer, because a library reads
  `material.map` and these materials get their look in `onBeforeCompile`. A twin of each live material keeps its shader up to
  `#include <lights_physical_fragment>` and writes the surface down instead of lighting it; the same twins drawn as points
  read back every vertex (skinned, instanced). A lit material whose shader loses that include or `mvPosition` breaks it.
  Check the tracer with `node src/photo/dev/check.mjs` (known answers, minutes, no app boot; docs/decisions/photo-mode.md).
- The interface is a circle with the logo whose strip holds five labelled buttons (Explore, Tours, Now, Map, More; it folds
  by itself after 90 s unused), the place strip with the speed beside it, and nothing else on screen in play
  (docs/console-design.md; the cores under it in docs/interface-core.md). A new feature is a page, a card section or a
  module of the registry, never another button on the view. Nothing of it runs before `firstFrame`; the map's raster, the
  search index and the card texts wait for the boot's compile queue to drain. Inspect is CPU picking (no GPU queries).
- The map (`ui/mappanel.js`, `ui/map/`): a gesture moves one layer by a transform and draws nothing; the plan is redrawn in
  small steps once the view is still. Detail comes by scale, only from `site.js` or the built scene. A name or badge that
  cannot keep 12 px clear is left out, never squeezed in. Speed is pass/fail: run `node src/ui/dev/maptest.mjs` after any
  change (docs/console-design.md "The map").
- Neither map may show a bare square of the Mount: both stand near the visitor (`ui/map/near.js`), name what is round them and go with
  them on a walk. When the map is slow, profile the page: what held it up was the altar's burning plan, now in
  `world/altar/burn.worker.js` (docs/decisions/altar-fire-real.md, tours-2.md "The map").
- A phone's map closes when a walk begins: on a walk outside a tour the tours' small map goes along instead (`ui/shell/walkmap.js`,
  setting `walkMap`), only while they walk and five seconds after. Test names on the page (`marks()`), not the map's own count:
  every second sheet was once without its names and the count did not know.
- Every interface string goes through `t()` (`src/ui/i18n/`): the English is the key, the Hebrew in `he.js`;
  `node src/ui/dev/i18ntest.mjs` fails on a missing one. A change of language or reading level mounts the interface again
  in place, so parts take their bus and engine from the scoped `app.ctx`, and `ctx.ui` is a proxy: never keep a reference
  to what it returned. CSS uses logical properties only (Hebrew mirrors by itself).
- Simple is the default reading level: plain names and texts come from `src/data/plain.js`, no badges, no transliteration
  without its meaning. Scholar shows the full data.
- A tap or click on open ground walks there (`app.walkTo`), on a person or a thing opens its card, on a wall names it.
  Dragging looks; the captured mouse is a setting. The thumb stick is on by itself on touch screens (left walks, right looks). A phone's sheet closes when a walk or a Show me
  starts. Anything that opens over the view must respect `app.layout.free`.
- A tour's card is a caption that folds into one line once read (`mayFold`), its map comes on arriving and goes: never let either
  stay large by itself, it hid half of a phone's view (docs/console-design.md).
- Tours (`src/tours/data/`) say only what the project's data supports, each stop with a primary source. A stop that names
  an action arrives a few seconds before it (`act`, `stay`, and `find` where the minute depends on the date): the
  man who acts fills 35–60 % of the picture, hands in view. After a change of a stop or of the choreography run
  `node src/tours/dev/tourcheck.mjs` (Node, minutes and views), then look at `--live <tour>:<stop> --sheet DIR`
  (docs/decisions/tours-days.md). `src/data/pictures.js` and `public/assets/ui/` are written by `tools/bake/ui-pictures.mjs`.
- After any interface change run `node src/ui/dev/consoletest.mjs` (behaviour, then an audit of contrast, sizes, names and
  overflow over six window sizes, both languages and themes, 100 and 150 % text).
- The drone (`src/tours/drone.js`, `drone/`; the Drone button on a tour's card) plans its flight by running the choreographies for
  the minutes ahead with nothing to be seen: what a script remembers must be a field of its slot, crowd or state, and an effect is
  marked as made only when `ctx.fx` made it. What stands on one date only goes through `datedSet`. After a change:
  `dronecheck.mjs`, `droneui.mjs` (src/tours/dev; docs/decisions/drone.md).
- On a tour's walk the clock reaches `stop.t` as the visitor ARRIVES; a kind of day the calendar does not know refuses the
  tour, it never shows another day. The card's map, walk and hour line: docs/decisions/tours-2.md.
- Occasions: `ctx.time.occasions` (Rosh Chodesh = the 1st of a month only, never 1 Tishrei: in the Temple the musaf
  was offered on one day, Rambam Kiddush HaChodesh 3:5–6) are orthogonal to `dayType`; events take `occasion` /
  `byOccasion` and are read through `eventsFor(dayType, time)`. Rosh Chodesh's limbs are laid on the altar top between
  the horns (TuM 6:3); its musaf psalm is not recorded (Ps 81 stands in, said so in the caption). Its 123 kohanim are
  pooled only on the first Rosh Chodesh date of a session (`src/sim/choreo/g7`), so an ordinary boot carries none.
- A bull's limbs that Yoma 2:7 gives to two or three men are carried whole (Rambam Ma'aseh HaKorbanot 6:19: the large
  limb of an ox is not divided): the prop rides ONE man's right palm (grip 'palm', seated level in people's
  `carry_heavy`) and reaches over his partners' palms; the group is one centre Script whose men are placed `HEAVY.pair`
  (0.634 m) apart each frame (g7 `bullFile` / rosh-chodesh-musaf `follow`), so the bulls and their crews are pooled at
  scale 1. The bulls' file goes round the altar's east and up the ramp's east half (two abreast do not fit between the
  yesod and the amah's channel). The flayed bull is the bull rig's own body lines skinned on the CPU to the bound pose
  (props.js `bullCarcass`), in the figure's place; a new prop needs a `PROPS_INFO` entry (`objects-check.mjs`).
- Gates: the night watch's own Levites draw the bars and open/shut the Mount and Azarah gates (Rambam KhM 3:2; door
  times from `gates.js gateTimes`, shared with night-watch.js); the kohanim still open the great gate (Tamid 3:7); Tadi
  never opens (Middot 1:3). Events may carry `onWeekday` (0 = Sunday: the showbread's reeds come out on Friday and go
  back on Sunday, Menachot 11:6, TuM 5:11). The musaf's limbs wait on the ramp's EAST lower half, the tamid's on the
  west (TuM 6:3). The afternoon call is an unnamed Levite of the officer's men (KhM 7:2), not Gevini (Yoma 20b gives
  his cry at dawn only). Libations are bought by day with the seals (Shekalim 5:3–5; KhM 7:10–13): one buyer per
  libation the individuals' offerings and the nazir/metzora sets stage, with the seal its animal needs, at a desk in Beit
  HaMoked's unsanctified half (Tamid 3:3 puts a chamber of seals in that hall; the desk's place by day is reconstruction);
  a kohen takes the wine to the silver table, where the existing libation-bearer takes up that jug (chambers-daily
  `seals-sale`). Staged gaps and their sources: docs/decisions/source-gaps-staged.md.
- Schedule times are relative to zmanim with a confidence level (explicit / ordering / reconstruction); the sources
  give the ORDER of the service, rarely minutes. The first lottery is staged in Beit HaMoked (Tamid 1:2), not the
  Gazit as report §27.2 has it. Report self-contradictions found while building are in `docs/report-errata.md`.

## Tools
- README.md is the public page on GitHub: its controls, URL parameters and credits mirror `src/ui/controls.js`,
  `src/core/params.js` and the About page (`src/ui/pages/about.js`). Update it when those change. Its three
  absolute links (live site, example, licence texts) hard-code `https://mikdash.net/`: change them if the domain
  changes (the share cards follow the deploy on their own).
- Hosting: GitHub Pages deployed by `.github/workflows/deploy.yml`, custom domain `mikdash.net`. The domain lives in the
  repo's Pages settings (no `CNAME` file: Actions deploys ignore it). DNS is in Cloudflare: GitHub's four `A` and four
  `AAAA` records on the apex and `www` → `ethanpil.github.io`, all "DNS only" so GitHub can issue and renew the
  certificate. Before turning on the Cloudflare proxy, set SSL/TLS mode to Full (strict).
- `npm run dev` / `npm run build`
- `node src/world/dev/scale-check.mjs --all` (`--built low,high` measures the drawn world in a browser): sizes of places, vessels,
  props, beasts and men against their sources; run it after changing any. Its table, and what differs and waits for a decision
  (the soreg's height; the golden altar and the other sizes found there were corrected since): docs/scale-audit.md. A vessel's profile, its `INSIDE`, `POUR` and grips change together.
- `node src/world/dev/geo-check.mjs` (Node, about a minute): what floats, flickers (coplanar), is inside out or can be walked through;
  run it after changing geometry. An opening's share of the sky is computed in three places that change together (`mkAperture`,
  `cheapAperture`, `mainVisibility`); `latheCreased` adds profile points; furniture is made solid by `kit.block`; the near plane
  is `fitNear`'s (core/engine.js): docs/decisions/realism-audit.md.
- `node tools/shot.mjs "at=X,Y&look=heading,pitch&t=sunrise+10"` → `shots/*.png` + console/draw-call report.
