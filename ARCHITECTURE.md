# Mikdash — architecture & contracts

An immersive, browser-based (three.js r186, WebGLRenderer) walk through Har HaBayit and the Second Temple
in its final (Herodian) form, following the daily service hour by hour. **Accuracy to the research drives
every decision.** Read this whole file before touching code.

## 0. Authority of sources (READ FIRST)

| Use as AUTHORITY | Use ONLY as a cross-check / sample (never as a source of truth) |
|---|---|
| `../report/parts/*.md` — the research text (35k words). Especially §0 (conventions, master dimensions, elevation ladder), Parts I–V (architecture), VII (materials), VIII (living Temple), IX, X, **XI (locked decisions — the build baseline)**, XII (access & services), XIII (days in the life), XIV (final corrections). | `../engine/temple_manifest.json` + `build_manifest.py` (a code-generated sample layout) |
| `../sources/*.txt` — Hebrew primary texts (Middot, Tamid, Shekalim, Parah, Rambam Beit HaBechirah, Yoma, Zevachim, Ezra) for checking any claim | `../diagrams/*` (sample drawings, incl. sheet 10 ritual-clock design) |
| | `../video/VIDEO_NARRATION.md` (sample script) |

The `../` paths are siblings of this repository in the author's workspace; they are not part of the published repository.

Rules: (1) Geometry comes from `src/data/site.js`, which is derived from the report's dimension chains and
locks — never copy coordinates from the manifest or diagrams. (2) Anything the sources do not fix (exact
clock minutes, footprints marked unsourced, decorative detail, faces, city massing) is **reconstruction**:
allowed, but labeled `confidence: 'reconstruction'` in data and kept modest and consistent with §20/§25 of the
report (e.g. NO battlements/arrow loops/blind arcades; NO First-Temple imports like Yachin & Boaz; NO
Yechezkel 40–48 features beyond what the Mishnah imports; NO visible divine fire/glow — Second Temple, §32;
Kalya orev is an iron blade, NOT gold spikes). (3) Never use non-traditional or Christian reconstructions.
(4) Log every non-obvious reconstruction choice you make in `docs/decisions/<your-task>.md`
(one bullet: choice — why — what the alternative would be).

## 1. Frames & units (src/core/units.js)

* **Site frame** (all data files): X = east, Y = north, Z = up, in **amot**. Origin = SW corner of the
  500×500 clear interior of Har HaBayit. Z = 0 = threshold of the eastern gate of Har HaBayit.
  Elevation ladder (§0.4): Mount 0 · Ezrat Nashim +6 · Ezrat Yisrael +13.5 · Azarah +16 · Heichal floor +22 · crown +116.
* **World frame** (three.js): meters; +x east, +y up, −z north. `m2w(X,Y,Z)`, `w2m(v)`, `a(amot)`, `tf(tefachim)`,
  `boxToWorld(min,max)`. `AMAH` = 0.48 m default (R' Chaim Naeh); `?amah=feinstein|chazonish`.
* Headings are compass degrees: 0 N, 90 E, 180 S, 270 W. `headingToYaw`, `headingDir`.

## 2. Ownership (one task owns each path; do not edit files you don't own)

| Path | Owner task |
|---|---|
| `src/core/*`, `src/main.js`, `src/systems.js`, `src/world/index.js`, `src/world/geom.js`, `index.html`, `vite.config.js`, `tools/shot.mjs`, `ARCHITECTURE.md` | orchestrator (ask in your final report if you need a change) |
| `src/data/site.js` (+ `docs/site-model.md`) | site-model |
| `src/data/schedule.js`, `src/data/zones-content.js`, `src/data/glossary.js`, `src/data/offerings.js`, `tools/validate-schedule.mjs`, `tools/coverage.mjs` | schedule-data / offerings-data |
| `src/world/materials/**` | materials |
| `src/world/terrain/**`, `src/world/mount/**` | build-mount (terrain, Mount walls/gates/stoas, soreg, chel, causeway, city context) |
| `src/world/courts/**` | build-courts (Ezrat Nashim, 15 steps, Nikanor, Azarah walls/gates/chambers, Beit HaMoked, underground) |
| `src/world/altar/**` | build-altar (Mizbeach, kevesh, kiyor, slaughter zone, Ulam steps) — the duchan, Azarah pavement and amah channel are built by build-courts |
| `src/world/heichal/**` | build-heichal (Ulam, Heichal, Kodesh, vessels, parochot, KhK, ta'im, roof) |
| `src/time/**`, `src/env/**` | time-env |
| `src/render/**` (+ may refine `autoDetect` via a function exported from `src/render/`) | render |
| `src/player/**` | player |
| `src/people/**` | people |
| `src/sim/**` | sim |
| `src/audio/**` | audio |
| `src/photo/**` | photo |
| `src/ui/**` | ui |
| `docs/decisions/<task>.md` | each task its own file |

No new npm dependencies without stating why in your report (installed: three, three-mesh-bvh, postprocessing,
n8ao, vite, playwright-core). **Assets**: procedural/generated at runtime first — this keeps the page small,
license-clean and fast; prepared files only when made by a script in `tools/bake/` or CC0, under `public/assets/`,
listed in `docs/ASSETS.md`.
Google Fonts may be linked from index.html via the orchestrator (request it).

## 3. Boot & the shared context

`main.js`: Engine → `createContext` → `buildWorld(ctx)` (materials, then builders in order terrain, mount,
courts, altar, heichal) → systems in order **time, env, render, player, people, sim, audio, ui**, each
`export async function init(ctx)` → `ctx.bus.emit('ready')` → loop. Per-frame work:
`ctx.engine.onUpdate((dt, ctx) => …, PRIORITY.x)` (time 0, sim 10, people 20, player 30, env 40, fx 50,
audio 60, ui 70, render 100). Global for debugging: `window.__mikdash` (= ctx).

`ctx` fields (filled by owners): `engine renderer scene camera params quality units bus site el(id) elOpt(id)
colliders addCollider anchors addAnchor fires addFire mats time env fx post physics nav player people zones
schedule audio ui settings world`.

Bus events: `ready`, `time:jump` (t), `time:date` ({date}), `zone:change` ({zone, prev}), `player:arrived`
({target}), `settings:change` ({key, value}), `quality:change`, `ui:goto` ({target, speed}),
`audio:unlock`, `build:error`.

## 4. Site model — `src/data/site.js` (site-model task)

```js
export const SITE = {
  meta: { frame, amah: 'building amah = 6 tefachim', sources, generatedFrom: 'report parts …' },
  datums: { mount: 0, ezratNashim: 6, ezratYisrael: 13.5, azarah: 16, heichalFloor: 22, crown: 116 },
  axisY,                 // N–S coordinate of the east–west Temple axis
  elements: {            // id -> element
    'azarah.wall.north': {
      id, name: { en, he }, kind: 'wall'|'floor'|'gate'|'opening'|'stair'|'ramp'|'zone'|'fixture'|'slab'|'curtain'|'chamber',
      box: { min: [X,Y,Z], max: [X,Y,Z] },   // amot, axis-aligned, when meaningful
      params: { … },                          // kind-specific: steps/rise/tread/direction, radius, door count, etc.
      sources: ['Middot 2:6', …],             // the research citations for the numbers
      confidence: 'explicit'|'derived'|'locked'|'reconstruction',
      notes,
    }, …
  },
  zones: { [zoneId]: { boxes: [[min,max], …], priority, floorZ } },  // geometry of named places (see §8)
  chains: [ { name, axis: 'X'|'Y'|'Z', parts: [{ label, amot, source }], total, expected, ok } ],
};
export function el(id) …;  export function zoneGeometry(id) …;
```
Every number is built from named constants with citations (like a parametric builder), self-checked
against the Mishnaic chains (Middot 5:1–2, 4:6–7, 2:5–6, 3:1, 3:6 …) and the Part XI placement locks.
`docs/site-model.md` lists every element, its derivation, and every difference found vs the sample manifest.

## 5. World builders — `src/world/<area>/index.js`

`export async function build(ctx) → Object3D|null`. Rules:
* Read positions/dimensions ONLY from `ctx.site` (`ctx.el(id)`); read the report for form, materials, detail.
* Static geometry → `StaticBatcher` (src/world/geom.js): one merged mesh per material; colliders are
  registered automatically for batched geometry (`collide:false` for decorative/overhead bits; stairs should
  get a smooth ramp collider via `ctx.addCollider(geo, tag)` and `collide:false` on the step treads, or keep
  treads as colliders — the player handles 0.35 m step-up).
* Materials by key from `ctx.mats.get(key)` (keys in `src/world/materials/index.js`; ask materials to add).
  World-scaled UVs (1 UV = 1 m) — `applyWorldUV`, `siteBoxGeometry`.
* Detail by `ctx.quality.detail` (0 low … 3 ultra): e.g. capitals/moldings/drafted margins/relief only ≥1;
  instancing for repeated elements (columns, rings, steps).
* Budgets (whole world, MAIN VIEW PASS — shadow, cube-shadow and depth pre-passes are measured separately and must not
  stall frames): ≤ 350 draw calls at detail 0, ≤ 900 at 3; ≤ 1.5 M triangles at detail 0, ≤ 6 M at 3.
* Landscape-wide batches are split into **cells round the Mount** after the kit has built them and registered their
  colliders (`src/world/sectors.js`: `splitMeshes` for merged batches, `splitInstancedBySector` for instanced ones; same
  material instances, a cell under 4000 triangles joins one remainder piece), so three's frustum test can drop what lies
  behind the viewer. `?sectors=0` builds them whole (docs/decisions/perf-cpu.md, round 2).
* Register **anchors** for important points (`ctx.addAnchor('altar.top', { pos: [X,Y,Z], heading, label })`)
  and **fires/lamps** (`ctx.addFire({ id, kind, pos, size, schedule })`) — the render task turns fires into
  flames + lights. Movable parts the sim animates (gates' doors, curtains, the kiyor rising on the muchni,
  menorah lamps) must be separate named Object3Ds, registered as `ctx.movables.set(id, object)`.
* The mount builder registers anchor `start`: at the foot of the outer (Chel) steps on the east axis,
  facing west — the default spawn ("slightly before dawn at the outer steps leading into the Temple").

## 6. Time — `src/time/` (time-env task)

```js
ctx.time = {
  t,                 // minutes since local midnight, Israel Standard Time (UTC+2), cyclic [0,1440)
  speed, paused,     // speed = sim-seconds per real-second (1 = real time)
  date: { y, m, d }, weekday /*0=Sun*/, hebrew: { day, month, monthName, year, he },
  dayType,           // 'weekday' | 'friday' | 'shabbat'  (a festival keeps its weekday's type)
  occasions,         // [] | ['rosh-chodesh'] | ['sukkot', 'yom-tov', 'regel', …] (a festival's own name first, then helper
                     // tags: docs/decisions/festivals.md) — orthogonal to dayType (a Shabbat Rosh Chodesh is both); belongs to the
                     // civil date's DAYTIME as dayType does. roshChodesh (bool), occasionsEvening, occasionsAt(t),
                     // nextOccasion(id, from?, { notShabbat }?) -> 'YYYY-MM-DD'. Rosh Chodesh = the 1st of a month only, never 1 Tishrei.
  zmanim: { alot, sunrise, chatzot, minchaGedola, minchaKetana, plagHamincha, sunset, tzeit, midnight,
            shaahDay, shaahNight },   // minutes; GRA hours (sunrise→sunset; sunset→sunrise), alot = sun −16.1°
  set(t), setDate('YYYY-MM-DD'), setSpeed(n), pause(bool),
  toZmani(t) -> { half: 'day'|'night', hour /*0..12 fractional*/, label },
  fromZmani(half, hour) -> t,
  resolve(spec) -> t,  // spec: { at: 'alot'|'sunrise'|'sunset'|…, offset /*min*/ } | { dayHour: 8.5 } | { nightHour: 11 } | { clock: 'HH:MM' }
  parse(str) -> t,     // URL ?t= forms (see core/params.js)
  sun: { altitude, azimuth /*deg*/, dir /*world unit Vector3 toward sun*/ }, moon: { altitude, azimuth, dir, phase, illumination },
};
```
Default date **2026-11-02** (Monday, 22 Cheshvan — ordinary weekday, psalm 48); default time
**slightly before dawn** (alot − 6 min) unless `?t=`. Jerusalem 31.7780 N, 35.2354 E.

## 7. Environment & render

* **env** (time-env task): physically based sky (sunrise/twilight/night correct), sun + moon (phase) + stars,
  directional sun/moon light, sky/ground ambient, PMREM environment map refreshed as the sun moves (gold and
  marble need it), aerial-perspective fog. `ctx.env = { sunLight, moonLight, envMap, update(), skyColorAt(dir) }`.
* **render** (render task): tiered pipeline (`ctx.quality`): tone mapping, SMAA, bloom (fires/gold glints),
  AO (N8AO) on high+, shadows (cascaded on high+), adaptive resolution to hold frame rate, optional god-rays
  on ultra. **FX**: `ctx.fx` turns `ctx.fires` into flames/glow/smoke + a budgeted set of real lights
  (`quality.maxFireLights`, nearest to camera win); also `ctx.fx.attachTorch(object3D) -> handle`,
  `ctx.fx.smokeColumn({pos, …})` (altar & incense smoke rise **straight up** — Avot 5:5),
  `ctx.fx.smokeVeil({min, max, from})` (the incense lying under its room's ceiling), `ctx.fx.setFire(id, intensity)`.
* **photo** (`src/photo/`, loaded when opened): `ctx.photo.open()` stops the loop and path-traces the present view into the
  live post chain; `ctx.photo.available` follows `quality.photo`. It reads the scene as drawn, through the interface
  stated at the head of `photo/snapshot.js`: a new kind of lit mesh must keep to it (docs/decisions/photo-mode.md).
* **Lights and the depth pre-pass**: every scene light is made through `prepassLight` (render/prepass.js) so it is on
  the pre-pass's layer too; otherwise three re-keys every lit material each frame. Warm-ups of the pre-pass and of shadow
  depth programs pass `ctx.scene` as the light scene (render/warmup.js).
* **Exposure in and beside rooms** (`env/interiors.js`, `env/index.js`): `interiors.at(p)` gives a point's room and sky
  visibility; on an opening's plane and in the room's margin beyond it the opening is read as from the plane. Volumes
  flagged `colonnade` (the Mount's stoas) meter the part of the view that leaves between the columns at the outdoor
  level (`interiors.viewOut`, docs/decisions/final-qa.md).
* **Clouds** (`env/clouds*.js`): drawn only by the sky dome (stars hide behind them); weather is a pure function of the
  date (`?clouds=0`, `?cumulus=`, `?cirrus=`). Cumulus: prepared whole-sky maps (`public/assets/clouds/`, baked offline by
  `tools/bake/clouds.py`), lit at run time for the Sun's or Moon's direction, half the size where `ao === 'volume'` or
  there is no post. Cirrus: a tile baked in a Worker, cached in IndexedDB. Both load after 'firstFrame' in play.
* **Bounced light** (`env/gi.js`, docs/decisions/baked-light.md): a baked 3 m grid over the Mount (`public/assets/gi/`) gives
  each outdoor point its open sky and the sunlight off the stone round it, for 21 directions of the Sun, re-mixed in a
  Worker as the key light moves. Every tier. Rooms keep `env/interiors.js`. `?gi=0`: the sky alone.
* **Reflections**: low's gilded rooms mirror a prepared picture (`env/room-mirror.js`, `?room=0`); ultra's smooth surfaces mirror
  last frame's picture (`render/ssr.js`, `?ssr=0`).
* **Battery saver** (`core/saver.js`, `ctx.saver`, bus `saver:change`): the frame cap (phones 60 fps; 30 fps when saving).
* **Tier capabilities** (lowend-visuals): what each tier draws is chosen by flags in `ctx.quality` — `shadows`
  (`'static'` low: the static world only, re-rendered when it changes; `'cached'` medium; `'cascaded'` high/ultra),
  `shadowFilter` (`'pcf2'` low, `'pcf4'` low on phones, `'pcf5'`), `aa` (`'fxaa'` low, `'smaa'`), `ao` (`'volume'` low/medium, `'n8ao'` high/ultra),
  `interiors` (`'volume'` low/medium, `'exact'` high/ultra). Code reads the flag, never the tier's name. env's **visibility
  volume** (`env/visibility.js`, a Worker after the boot) holds each room's openings per 0.4–8 m cell (replacing the
  per-pixel aperture loop) and the precinct's ambient obscurance on a 2 m grid (ray-marched through a voxelisation of the
  collision soup, cached in IndexedDB).

## 8. Zones — geometry in `site.zones`, content in `src/data/zones-content.js`

site.js also provides `zoneAtSite(X,Y,Z)`, `zoneGeometry(id)`, `CANONICAL_ZONES`, station lists (e.g. `mount.watch-posts`,
`azarah.stations.kalpi`, `azarah.achsadra-route`) and `runChecks()`. Element `confidence` = its weakest defining number;
`params.fieldConfidence` holds per-field detail.
Canonical zone ids (both tasks must use these; may add sub-zones; site.js added: taim-roofs, ulam-upper,
lishkat-hakelim, lishkat-chashaim, lishkat-hakorban, lishkat-haparochet, beit-haeven, shushan-habirah, …):
`outside, kidron, har-hamishchah, parah-causeway, har-habayit, stoa, chel, soreg, gate-shushan, gate-chuldah-w,
gate-chuldah-e, gate-kiponus, gate-tadi, ezrat-nashim, en-gate-east, en-chamber-wood, en-chamber-lepers,
en-chamber-nazirites, en-chamber-oil, en-gallery, fifteen-steps, music-chambers, nikanor, ezrat-yisrael,
ezrat-kohanim, azarah, mizbeach, kevesh, slaughter-zone, bein-haulam-lamizbeach, kiyor, ulam-steps, ulam,
beit-hachalifot, heichal, amah-traksin, kodesh-hakodashim, taim, mesibah, aliyah, roof, gazit, golah,
etz-parhedrin, melach, parvah, medichin, beit-hamoked, underground-passage, beit-hatevilah, beit-avtinas,
beit-hanitzotz, gate-delek, gate-bechorot, gate-mayim, gate-nitzotz, gate-korban, gate-moked`.

`zones-content.js`: `export const ZONE_CONTENT = { [id]: { name: {en, he, translit}, sanctity /*0..10, §0.5*/,
access /*who may enter (Part XII §59)*/, services: [ … ] /*§60*/, description, sources: [ … ],
stand: [X,Y] /*good observer spot*/ } }`. Runtime: `ctx.zones = { current, at(worldPos) -> zone, list }`
(smallest/highest-priority containing box wins), emits `zone:change`.

## 9. Schedule & simulation — `src/data/schedule.js` + `src/sim/`

```js
export const EVENTS = [{
  id: 'tamid-morning-slaughter',
  title: { en, he },
  dayTypes: ['weekday','friday','shabbat'],        // omit = all
  occasion: 'rosh-chodesh',                        // optional: active only on a date carrying that occasion (or one of a list);
                                                   // the festivals' events and what they change: data/schedule-festivals.js
  onWeekday: 0,                                    // optional: only on that weekday (0 = Sunday … 6 = Shabbat)
  byOccasion: { 'rosh-chodesh': { when, … } },     // optional overrides on such a date (as byDay per day type);
                                                   // read through eventsFor(dayType, time)
  when: { start: <time spec>, end: <time spec> },  // see ctx.time.resolve; ordering is sourced, minutes are reconstruction
  timing: { confidence: 'explicit'|'ordering'|'reconstruction', note },
  zone: 'slaughter-zone',
  pos: [X, Y, Z] | { el: 'altar.top', f: [fx, fy, fz] },   // where it happens (site amot), or a site element
                                                    // ref: f = fractions within el.box (0..1 per axis; default [.5,.5,1] = top centre)
  view: { at: [X, Y] | { el, f }, heading },        // where an observer should stand to watch it (walkable!)
  summary,                                          // one line for the "happening now" list
  description,                                      // 1–3 short paragraphs, plain English, Hebrew terms transliterated
  participants: [{ role: 'kohen', count: 9, note }],
  sources: ['Tamid 3:9', …],
  sounds: ['shofar-set'],                           // cue ids (see §11)
  choreo: 'tamid-morning',                          // sim module id (several events may share one)
  importance: 1|2|3,                                // 3 = headline
  layer: 'halachic'|'ritual'|'aggadah',             // §36.2
}];
```
Conventions used by the data: `view.at` may be `[X, Y, Z]` — Z picks the floor level on stacked spots;
`dayTypes: ['occasional']` marks reference-only events that are never active on the clock (shown in the zone
info as "also here, on its days"). Zone sanctity is numbered 0–10 per the Rambam's count (BhB 7:12–13):
Eretz Yisrael 0 … Har HaBayit 3 … Heichal 9, Kodesh HaKodashim 10 (`SANCTITY_SCALE` in zones-content.js).
Validate with `node tools/validate-schedule.mjs` and `node tools/coverage.mjs` (no gap > 10 min in watchable activity on
any day type). Events may carry `offerings: [OFFERING_TYPES ids]` (src/data/offerings.js: step-by-step procedures,
stations, `offeringWindows(dayType, zmanim, {prevDayType, hebrew})`, `OFFERING_RULES`); time specs also accept
`{ at: 'midnight', offset }` and `{ clock: 'HH:MM' }`.

**Determinism:** everything the sim shows is a pure function of `(ctx.time.t, date)`; jumping the clock
re-poses every actor instantly (no accumulated state). Sound cues fire only when time passes a cue moment
during continuous play. Choreography modules: `src/sim/choreo/<id>.js` exporting
`{ id, init(ctx, events) -> state, update(ctx, state, t, dt) }`. `ctx.schedule = { events, active(t),
upcoming(t, n), at(zoneId, t), resolveTimes() }`.
Day-specific and standing duties added later live beside the daily service: `choreo/g7/` (Rosh Chodesh: the musaf's
pool, plan and concert), `choreo/temple-duties.js` (salting the ramp, wiping the altar, the showbread's reeds, the
afternoon call) and `gates.js gateTimes()` (door times shared with `night-watch.js`). Sources and what is staged without
one: `docs/decisions/rosh-chodesh.md`, `docs/decisions/source-gaps-staged.md`.

## 10. People — `src/people/` (people task)

`ctx.people.spawn({ role, seed }) -> Actor` with roles `kohen, kohen_gadol, kohen_gadol_white, segan, levi,
levi_boy, israelite, woman, elder, sanhedrin, guard_levi, nazir, child` and animals via
`ctx.people.spawnAnimal('lamb'|'ram'|'bull'|'goat'|'dove')`.
Actor: `setSite(X,Y,Z?)` (Z omitted → floor via `ctx.physics.floorAt`), `setPosition(vec3)`, `setHeading(deg)`,
`setPose(name, phase)`, `setProp(name|null, hand)`, `setVisible(bool)`, `dispose()`.
Poses: `stand walk run carry carry_shoulder prostrate bow kneel sing play_kinnor play_nevel play_cymbal
blow_trumpet blow_shofar raise_hands pour throw sprinkle sleep lie sit torch slaughter sweep circle_lot
point`. Props: `torch trumpet kinnor nevel cymbal chalil machtah_silver machtah_gold teni kuz kaf bazach
mizrak_gold mizrak_silver knife limb lamb_carcass log keys flask scroll sudar basket magrefah bowl lot`.
`ctx.people.crowd({ roles, count, region: {min:[X,Y], max:[X,Y]} | points, pose, heading, seed }) ->
{ setPose(name, phase), setVisible, setCount }` — GPU-instanced, cheap. Budget: `quality.maxFigures`.
What is drawn is prepared (`public/assets/people/`, `tools/bake/people/`; procedural until loaded or if it fails): `docs/decisions/people-prepared-assets.md`.
Actions, contents of vessels, casts and feet: `docs/decisions/actions-real.md` (contents.js, footwork.js, lyres.js; `sim/lib/{hands,throw,forks,giveway}.js`); checks `actions-check.mjs`, `feet-check.mjs`, `props-build.mjs` (node).
Checks: `src/people/dev/{layercheck,covercheck,eyecheck,geotime}.mjs [--prepared low|medium|high]` (node), `loadcheck.mjs` (browser).
Costume rules: report Part VIII §34 (kohanim: four white linen garments, barefoot; KG: eight garments;
Levites: no Mishnaic uniform — keep plain and flag).

## 11. Audio — `src/audio/` (audio task)

The background is recordings (`public/assets/audio/`, docs/decisions/sound-recordings.md), the rest procedural Web Audio.
`ctx.audio = { unlock(), cue(id, worldPos?, opts), loop(id, worldPos?, opts) ->
{ setGain, stop, setPosition }, setMaster(v) }`. Cue ids: `trumpet-tekiah trumpet-teruah shofar-set gate-boom
great-gate-open magrefah muchni knock barkai gevini shalom-call cymbal choir-psalm kinnor nevel chalil bells
grinder-chant sheep doves songbird swifts crowd-prostrate footsteps keys`. Loops: `fire torch water-channel
crowd-murmur wind sparrows night-insects choir`. Spatialized (HRTF on high, equalpower otherwise), distance-attenuated.

## 12. Player — `src/player/` (player task)

First-person walking: keyboard (WASD/arrows, Shift run, F fly, Space up in fly), mouse look (pointer lock),
touch (left joystick + drag look), gamepad optional. Capsule collision vs a BVH of `ctx.colliders`
(three-mesh-bvh); gravity; step-up 0.35 m; observer may walk ANYWHERE (incl. restricted zones — the UI informs).
`ctx.physics = { floorAt(x, z, fromY?), raycast(origin, dir, far) }`; `ctx.nav = { findPath(fromWorld, toWorld) }`
(grid A* sampled from colliders, multi-level aware); `ctx.player = { position, heading, pitch, mode,
goTo(target, speed) -> Promise, cancel() }` where target = `{ at:[X,Y], heading? }` | anchor name | Vector3
and speed ∈ `instant slow walk fast run` (instant = teleport; others walk the path at 0.8/1.4/2.4/4.5 m/s).

## 13. The interface (`src/ui/**`; spec: `docs/console-design.md`; cores: `docs/interface-core.md`)

Four labelled buttons (**Explore, Now, Map, More**), a strip at the top with the place and the time of day in words, and
nothing else on screen in play. A button opens the panel: a sheet above the bar on phones, a panel in the corner on wide
windows, beside the view and never over its middle. Pages stack over their button's page; Back, the browser's Back and
Esc go one level up. A press on the ground walks there, a drag looks round. The first screen offers a guided tour, a
free walk or a moment of the day. No interface in `shot=1`.

| Where | What |
|---|---|
| `app.js`, `index.js` | puts the parts together; `ctx.ui` (a proxy, so a change of language can mount it again in place) |
| `shell/` | bar and panel, place strip, first screen, target ring, bird's-eye, sound switch |
| `pages/` | Explore, Now, Map, More, and the pages under them, registered through the module registry |
| `console/` | cards, search, travel, Show me, captions, marks, picking, gamepad, layout, icons |
| `map/`, `mappanel.js` | the map: five steps of detail, names, badges, people (`docs/interface-core.md` 4.5); `inset.js`: a tour's small one |
| `timepanel.js` | the dial |
| `plain.js`, `../data/plain.js` | names and texts at the Simple level; Scholar shows the full data |
| `i18n/` | English is the key, `he.js` the Hebrew, loaded when chosen |
| `styles/` | the look: tokens in `base.css` |
| `../tours/` | guided tours and moments: data and a small engine |
| `../tours/drone.js`, `drone/` | the camera that follows the action of a stop from the air: looks ahead in the simulation, plans, flies (`docs/decisions/drone.md`) |
| `../pwa/` | the service worker of the built site |

Behind it: `ctx.inspect` (`src/sim/inspect*.js`, choreo `describe`/`locate` hooks, `src/data/objects.js`,
`src/data/people-info.js`), travel (`ctx.player.goTo(target, { way, pace })`, `travel:*` bus events,
`src/player/trip.js`) and search (`src/search/**`). Tests: `src/ui/dev/consoletest.mjs`, `maptest.mjs`, `i18ntest.mjs`,
`sourcestest.mjs`, `src/sim/dev/tests/inspect*.js`, `src/player/dev/triptest.mjs` and the search tests.

## 14. As-built API additions (summary — full detail in `docs/API.md`)

* **Light units:** scene values = photometric value × `ctx.env.preExposure`; the tone mapper applies `ctx.env.exposure`
  (≈1). Fires/lamps/emissives must follow this. `ctx.env.sunLight` is the single shadow-casting key light (sun by day,
  moon when the sun is below −4°). Custom ShaderMaterials with `fog: true` must include the stock fog chunks (env
  replaces them for aerial perspective; additive emitters use `mkFogTransmittance()` + `#define MK_FOG_DONE`).
* **Fires:** pass `size` in metres (omitted = per-kind preset). Static pyre/hearth/brazier fires get the fire-shadow
  slots on high/ultra. `ctx.fx.setFire(id, 0..1)` (eases), `attachTorch(obj, opts)`, `smokeColumn({kind:'incense',…})`,
  `ctx.fx.list()`.
* **Movables:** `ctx.movables.get('door:<element id>').userData.open(f)` (0 shut … 1 folded back; `openAmount`), also
  `curtain:<id>`, `wheel:azarah.chamber.golah` (`spin(rad)`), `altar.kiyor` (`raise(f)`), `heichal.menorah.lamp-N`
  (`setLit`; lamp-1 = ner ma'aravi), `heichal.nivreshet` (`glint()`), `parah.pyre` (`show(bool)`).
* **Physics/player:** `ctx.physics.floorAt(x,z)` without `fromY` returns the standable walking floor;
  with `fromY` the highest up-facing surface below it. Also `floorsAt`, `standFloor`, `findStand`, `rebuild`.
  `ctx.player.goTo()` resolves a boolean; `teleport`, `setLook`, `setInputEnabled(false)` (UI panels), `floorAtSite`.
  Colliders must be closed with outward normals; tag door leaves `'door'` or register them in `ctx.movables`.
* **People:** extra role `kohen_offduty`; props `shofar`, `machtah_gold_yk`, `folded_garments`; `setSite(X, Y, { near: Z })`
  on multi-level spots; crowd `layout: 'prostrate'`; `util.poseAlongPath`, `util.phaseFor`; `setProps(right, left)`,
  animal `setLead(human)`; service poses `semichah receive flay carry_limbs wave kemitzah melikah stoke toss salt
  hold_legs lead`; animal poses `bound bound_tied struggle walk_led stand_halter drink`; birds `pigeon turtledove`.
  Distinct prop batches are capped per tier (14/22/34/56, nearest first; torches exempt).
* **Audio:** composite helpers `ctx.audio.libation({people, walk})`, `ctx.audio.tekiahSet(pos)`; the ambience director
  owns all bed loops (sim must not create them; use `ctx.audio.ambience.setPopulation(n)`, `hush()/release()`);
  moving sources `{ follow: object3D }`. Captions via bus `'caption'`.
* **UI:** `ctx.ui.fade(to, ms)`, `open(panel)`; settings keys `quality amah volume mouseSensitivity invertY fov headBob
  labels aggadah reducedMotion captions musicStyle theme textSize contrast language level lookMode joystick`. Wants `ctx.zones.current` = zone id string,
  `ctx.zones.content` = ZONE_CONTENT, `ctx.schedule.active/upcoming/at` returning EVENTS objects (optional `t0/t1`).

* **Boot:** `ctx.bootTimes` (context, world, sys:*, ready, compiled, firstFrame, firstImage); shader warm-up with
  KHR_parallel_shader_compile in priority order (render/warmup.js, `ctx.env.bindPrograms()`); later material groups bake
  from 'firstFrame' in normal play ('ready' in shot mode); three's shader checks are off in production (`?shadercheck=1`).

## 15. Verification

* `npm run build` must pass. `node tools/shot.mjs [--q low|medium|high|ultra] "at=X,Y&look=H,P&t=…"` renders
  a PNG under `shots/` and prints console errors + draw calls/triangles; Read the PNG to inspect it.
  (This machine: Intel HD 4600 — a realistic low-end device. Shots of heavy scenes take a while.)
* Check console output is clean (no errors, no repeated warnings).
* Performance: low tier must stay interactive on this iGPU; report draw calls & triangles for your part.
* `node tools/warmup-check.mjs` boots every tier cold in production (shot + play) — the only check of cold boot.
* `node tools/goldens.mjs --label NAME [--against base --noise base2 --expect low,medium]` captures 6 views × 4 tiers and
  compares them with a golden set: tiers not in --expect must be unchanged (within the noise of two captures of one
  build), tiers in --expect must not move away from ultra's image of the same view. Goldens live in `shots/goldens/`
  (not committed): capture the base from a checkout of the base commit (e.g. a `git worktree`).
  `node tools/shot.mjs --prod` measures the production bundle.
