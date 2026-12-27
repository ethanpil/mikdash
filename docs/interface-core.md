# The cores under the interface

Inspect (what is it, what is it doing, take me to see it), travel and search, as they are built, and the registry new
sections use. They were specified together with the interface before this one (the "console", replaced in 2026), so the
text speaks of its Menu, sections and wireframes: read those as the panel and pages of
[console-design.md](console-design.md), which is the interface's own spec. The section numbers are kept, because the
code cites them.

## 4. Flows

### 4.1 Inspect a person, animal, object or place

1. **Point.**
   - Desktop, pointer free: on `mousemove` over the canvas, A calls `ctx.inspect.hover(x, y)`, which B throttles to
     10 Hz and caches. A hit sets `cursor: pointer`, a name tooltip ("Kohen · slaughtering") and the DOM ring.
   - Locked or gamepad: A calls `pickCenter()` at 5 Hz while the observer is not moving faster than walking. A hit
     shows the reticle prompt "[E] Inspect".
2. **Pick.**
   - Click, tap, E or X → `ctx.inspect.pick(x, y)`, or `pickCenter()`.
   - Candidates within the pixel tolerance → `hit.alternatives`. A shows a **chooser** ("3 here: Kohen, receiving the
     blood · Kohen, slaughtering · Lamb").
   - `null` → on touch, wake the beacon; on mouse, nothing (or lock, per §2.2).
3. **Card.** A calls `ctx.inspect.describe(hit)` and pushes a card view.
   - The Menu opens at the card: dock content, or the phone peek sheet.
   - A sets the view inset. If the subject is outside the free area, A calls `ctx.inspect.frame(hit)`, a 400 ms ease.
   - The card's **NOW** line re-describes at 4 Hz (`describe(hit, t).now` only).
   - If the subject is culled or out of range, NOW reads "Out of sight". Show me still works through the event.
4. **Card contents per kind** (all produced by B, §6.2):

   | Kind | Contents |
   |---|---|
   | person | Role name (he, en), the pool's phrase ("one of the kohanim at the slaughter"), NOW (doing + progress), WHY, WHO (role and attire, sourced), HOLDING (props with names), confidence, sources |
   | animal | Kind, NOW ("being led to the rings for an olah"), WHY (the offering it is for), sources |
   | crowd | The group phrase ("Israelites of the ma'amad"), NOW, WHY |
   | object | Name, WHAT IT IS FOR (sourced purpose, or none), measures (amot and m, with confidence), IN ACTION (event list with times), sources |
   | place | See Here (§3.5) |
   | event | Window, progress, summary, description, Who (participants), Timing (confidence + note), Sources. Dynamic groups list instances |
   | offering | Names, category, who brings it, the steps (each with its station: tap = place card), today's frequency, sources |
   | term | Hebrew, transliteration, definition, aka, sources, "Seen in" (places, events, objects that cite it) |
   | role | The role's who and attire, and where they are now (the Happening entries with participants of that role) |

5. **Actions** (always in this order, only those that apply): **See in action** (1–2 variants), **Follow**, **Go**,
   **Map**, **Learn**, then module actions (for example "Listen ▸").

**See in action: behaviour (B's director; A renders the bar).**

**Choosing the moment.** B returns it in each `see-in-action` action, as `t`, `date` and `mode`:

| Situation | Mode | Label |
|---|---|---|
| The subject's step is in progress now | `now` | "▸ Watch now (≈4 min left)" |
| In progress, and the user may want the start | `jump` (rewind) | Secondary: "▸ From the start (≈08:12)" |
| Starts later today, gap ≤ 20 sim min | `warp` | "▸ Skip ahead 14 min" |
| Starts later today, gap > 20 sim min | `jump` | "▸ Skip to ≈10:12 (in 1 h 33)" |
| Already over today | `jump` (rewind) | Primary: "▸ Rewind to ≈07:43". Secondary when it recurs: "▸ Tomorrow, ≈07:40" (`date` = tomorrow) |
| A dynamic offering instance that is over | — | "▸ Show me another olah (≈ in 6 min)", the next instance of that type, else the earliest today |

The label always says what will happen.

**Steps:**

1. **Return snapshot:** `{ date, t, speed, paused, feet, heading, pitch, mode }`. An active trip is cancelled; when one
   is running, the card says "This stops your walk".
2. **Place.** If the observer is more than 20 m from the moment's view point, or has no line of sight to the subject's
   position at the target time:
   - veil (`ctx.ui.fade(1, 220)`);
   - `ctx.player.teleport(view, { fade: false })`, where the view is `schedule.viewOf(ev)`, a step view, or B's
     computed stand.
3. **Time:**
   - `now`: no change. If the clock is paused it plays; the speed becomes 1×.
   - `warp`:
     - `setSpeed(v)` with `v = clamp(gap·60/4, 10, 600)`, so the warp takes about 4 s of real time.
     - Over the last 0.5 sim min the speed eases toward 1×. The warp ends at `t_target − 0.1`, then plays at 1×.
     - During the warp, the master audio dips to 25 % via `ctx.audio.setMaster`, and is restored at the end.
       `inspect.show.phase === 'warping'` tells A to hold captions.
   - `jump`:
     - Under the veil: `setDate(date)` if it differs. With a new date, the director **waits for the plan job**
       (`ctx.schedule.runtime.plans.done`, capped at 8 s) and shows "Preparing that day's service…" on the veil.
     - Then `time.set(t_target − 0.1)`, `pause(false)`, `setSpeed(1)`.
     - Landing 6 s before the moment means the event's own cues (never in `[t0, t0+0.5)`, lib/cue.js) fire in
       continuous play.
4. **Frame:**
   - Resolve the subject after the time change: `subjectKey` → choreo `locate()` → its slot or position. Fallback: the
     event `pos`.
   - `ctx.player.setLook()` puts the subject at the centre of the free area (the view inset); pitch toward chest height,
     clamped −25° … +10°.
   - Lift the veil.
5. **Follow** (when the action has `follow: true`, or after a click on [◎ Follow]):
   - Each frame (B, at `PRIORITY.player − 1`) turns the view toward the subject at up to 90°/s.
   - It stops on any `look` or `move` intent (bus `player:intent`), when the subject cannot be located, or after 3 min.
6. **Show-me bar (A):**
   - Label, mode text ("Skipping ahead 14 min" / "Rewinding to ≈07:43" / "Tomorrow, ≈07:40"), progress (sim time
     during a warp; indeterminate during a jump), [Skip ⇥] (warp → jump now), [Cancel] (restore the snapshot).
   - After `showing`, a chip: "Showing: X · ↶ Back to 08:39 at Ezrat Nashim" for 30 s, then the **[↶ Back]** chip in
     the header clock block and the beacon wake row. That chip lasts until the next trip or show, or for 10 min.
   - **Back** restores the snapshot under the veil.

### 4.2 Cue and caption gate during a warp

During `warping`, A holds incoming captions. It keeps the last one and logs all of them. Audio is dipped by the
director, so cue bursts are not jarring. At 1× after the warp, everything behaves normally. No sim or audio changes
are needed.

### 4.3 Travel

- **Way:** Walk (1.4 m/s) | Run (4.5 m/s) | Instant (a veiled teleport).
- **Pace:** ½× | 1× | 2× | 5× | 10×; not used for Instant.
- At 10×, Walk is 14 m/s and Run is 45 m/s. The pace is a **sub-stepped multiplier of the walker and the controller**
  (C, §6.3). It is not a higher m/s, so collision, stairs and nav corners stay stable. The sim clock is unaffected.
- **Settings:** `travelWay` (default `walk`) and `travelPace` (default 1). Any change in a Go menu or the travel bar
  writes them (they are sticky, as today).
- **Migration of `travelSpeed`:** instant → instant; slow → walk ½×; walk → walk 1×; fast → walk 2×; run → run 1×.
- **Start.** Any [Go ▸] calls `ctx.player.goTo(target, { way, pace, label })`.
  - The Menu stays open in dock layout, and collapses to its compact header strip on phones so the walk is visible.
  - The travel bar appears.
  - The minimap and Map draw the route.
  - A polite live region announces "Walking to the Mizbeach, 84 metres".
- **During.**
  - **Pace:** the bar's buttons, + / − (when the Map stage is not focused), or pad D-pad ← →.
  - **Way:** the [Walk | Run] toggle.
  - **Look around freely** with mouse, trackpad, touch look or the right stick. The view eases back to the walker's
    look-ahead 2.5 s after the last look input.
  - **[Skip ⇥]** = `ctx.player.finishTrip()` (a veiled teleport to the target).
  - **[■ Stop]** = `cancel()`.
  - **Movement input stops the trip:** WASD, arrows (focus in the world), the joystick, the left stick, F, or pad B
    when walking.
- **Comfort at ≥ 5×.** Head bob is off for the trip. A static CSS radial vignette fades in by opacity. There is no FOV
  change and no filter.
- **Arrival.** The **ARRIVED** banner shows the destination place or "In place to watch: X". For an event that is not
  active yet, it adds [Show me ▸] (warp or jump to its start). Arrival is announced politely.
- **Instant** shows the ARRIVED banner only.

### 4.4 Search

**Where.** The header field on every Menu view. Opened from the world by `/`, by Ctrl/⌘+K, or by the Search chip.

**Engine.** C's `src/search/` (§6.3). It is built in idle time after `firstFrame` and rebuilt on `time:date`, plus
live providers. It indexes:

- places (zones);
- things (site elements plus `objects.js` aliases);
- rites (today's events, plus occasional events flagged as such);
- live **dynamic instances** ("Olah · at the slaughter · now");
- offering types;
- people roles (`people-info.js`);
- words (glossary);
- Learn sections;
- settings (with keywords: "subtitles", "captions", "volume", "mouse", "fov", "quality");
- Help topics;
- commands (registry: pause, play, speed 10×, fly, walk, subtitles on/off, replay welcome, what's ahead);
- module sources.

**Matching.**

- Hebrew:
  - niqqud and cantillation stripped;
  - final letters folded;
  - geresh, gershayim and maqaf normalised;
  - prefixes ה/ו/ב/ל/מ/ש tried as variants;
  - a matres-lectionis-free skeleton (י/ו dropped) as a lower tier.
- Transliteration:
  - folds ch/kh/h, tz/ts/z, k/q/c/ck, ph/f, w/v, th/t, doubled letters, ei/ai/ay/ey;
  - the Ashkenazi s↔t variant (Shabbos, Beis, ezras);
  - a vowel-free consonant skeleton as a lower tier, which covers kodoshim/kodashim and Mizbeach/Mizbe'ach.
- English: case, diacritics, apostrophes, an optional leading "the"/"ha".
- **Wrong keyboard layout:** each query is also tried through the Israeli SI-1452 map in both directions, so `nzcj` →
  מזבח and `שךאש` → `altar`.

**Ranking.** Exact > prefix > token prefix > substring > skeleton > Damerau-1 (tokens ≥ 4 chars), weighted by kind.

- The section's scope gets a ×1.5 boost.
- Active events ×1.3; the current zone and nearby things ×1.2.
- Recent selections ×1.1.

**Results.** Grouped by kind, max 6 per group in "All" (a "more" row expands). Scope chips with counts.

| Kind | Row | Enter | Ctrl/⌘+Enter | Secondary button |
|---|---|---|---|---|
| Place | ▦ name he · en · parent area | Place card | Go | [Go ▸] |
| Thing | ◇ name · area | Object card | Go | [Show me ▸] if it has an in-action entry, else [Go ▸] |
| Rite / dynamic | ✦ title · place · now / in | Event card | Go | [Go ▸] [Show me ▸] |
| Offering type | ⟡ name · category | Offering card | — | [Show me one ▸] |
| Role | ☺ name | Role card | — | — |
| Word | ❡ he · translit · definition (1 line) | Term card | — | — |
| Setting | ⚙ label · current value | Settings at that control | — | Inline toggle or value |
| Help / Learn | ? title | That topic | — | — |
| Command | ⌘ title · key cap | Runs it | — | — |

**Behaviour.**

- ↑↓ move, Enter opens, Ctrl/⌘+Enter goes. Esc clears the field, then a second Esc goes back.
- Hebrew IME: A queries on `input`, and only after `compositionend`. Debounce 60 ms.
- On phones the sheet goes to the full detent while the keyboard is up.

### 4.5 The map

`src/ui/mappanel.js` (the parts, the loop, choosing), `map/view.js` (gestures: numbers only), `map/plan.js` (the drawing
as a list of steps), `map/things.js` (furniture and vessels), `map/labels.js`, `map/badges.js`, `map/people.js`,
`map/model.js` (places; prepared in idle time after the first view). `map/inset.js` is the small map on a tour's card, made
of the same parts (`docs/decisions/tours-2.md`); `map/near.js` says how near both stand to a visitor. `shell/walkmap.js` shows it on a phone's walks outside a tour.

- Everything on the plan lies in one layer, in css px of the view it was last drawn for: a canvas 6 % larger than the view
  on each side (at most 2 device pixels a px), a 320 px picture of the whole Mount behind it for fast drags, an SVG for
  what changes (rooms in use, the choice, the route, the people), names and badges as elements.
- A gesture sets one `transform` a frame and draws nothing. The handlers read no layout. Beyond 1.35 × or 0.74 × the names
  and badges hide until the view is still.
- 150 ms after the last movement (300 ms with a finger still down) the plan is drawn sharp: steps run until 6 ms of a frame are used, the rest in the next;
  a new gesture drops what is left. Names are placed last and kept for the last 24 views.
- Opening: the small picture, drawn beforehand in idle time after the boot has settled, stands in until the plan is whole.
  After a jump of the clock the scene is drawn for 0.7 s before it is held back or stopped.
- Closed: no frame, no timer; only the small picture is kept. Under a phone's full map `engine.drawing` is off; beside the live view on a
  wide window `engine.passingCap` holds the scene at 15 frames a second during a gesture, at 5 while the map opens, and under a phone's map at 12 without drawing (the adaptive resolution does not
  learn from those frames).
- Budgets (`maptest.mjs`, processor slowed 4 ×, 390 px at 3 device pixels and 1366 px): first picture 150 ms, complete
  400 ms; 8 ms of script a frame in a gesture; sharp again in 50 ms of drawing; names in 10 ms; pictures at most 1.55 ×
  the view; people at most four times a second (also those the service has in place but does not draw, being far off). These are times of a slowed processor, not of a phone.

## 5. Module registry (future features: narration, audio guide, tours…)

Owned by A (`src/ui/console/modules.js`), exposed as `ctx.ui.modules`. **All eight built-in sections register through
it**, so the API is exercised from day one.

```js
const off = ctx.ui.modules.register({
  id: 'narration',                                   // unique, /^[a-z][a-z0-9-]*$/
  title: { en: 'Narration', he: 'קריינות' },

  // A Menu section (a rail item on desktop, a tile on phones). Optional.
  section: {
    id: 'narration', label: { en: 'Narrate', he: 'קריינות' }, icon: 'voice' /* icons.js id, or an SVG string */,
    order: 55,                                       // built-ins: here 10, happening 20, map 30, time 40, learn 50,
                                                     // listen 60, settings 70, help 80. 9+ sections: phone grid 4×3
    key: null,                                       // optional world accelerator (KeyboardEvent.code); printed if set
    badge: (ctx) => '2 stops' | null,                // live micro-text, read ≤ 2 Hz while the Menu is open
    fullDetent: false,                               // phone: open at the full detent
    mount(el, api) { return { show(opts) {}, hide() {}, update() {}, dispose() {} }; },
  },

  // A block inside Listen (the default home for audio modules). Optional.
  listen: { order: 10, mount(el, api) { return { update() {}, dispose() {} }; } },

  // Card extensions: given the card data (§6.2 Card), return extra actions / sections. Optional.
  cardActions: (card, api) => [{ id: 'listen', label: { en: 'Listen' }, icon: 'play', run: () => api.ctx.narration.play(card.ref) }],
  cardSections: (card, api) => [{ id: 'script', title: { en: 'Narration' }, mount(el) {} }],

  // Search: documents (C's SearchDoc shape, §6.3) and commands. Optional.
  search: { kind: 'tour', label: { en: 'Tours' }, docs: (ctx) => SearchDoc[] },
  commands: [{ id: 'narration.stop', title: { en: 'Stop narration' }, keywords: ['quiet', 'stop'], run: (api) => {} }],

  // Settings (namespaced 'module.<id>.<key>' in localStorage; shown in their group). Optional.
  settings: [{ key: 'voice', group: 'listen', type: 'select', label: { en: 'Voice' },
               values: [['en', 'English'], ['he', 'עברית']], default: 'en' }],

  // Hooks. Optional.
  banner: (zoneId, api) => ({ action: { label: { en: 'Narrate' }, run() {} } }) | null,
  status: (ctx) => ({ label: { en: '▶ Narrating' }, action: { label: { en: 'Stop' }, run() {} } }) | null,  // one header chip
  on: { 'zone:change': (e, api) => {}, 'ui:card': (card, api) => {}, 'inspect:show': (e, api) => {}, 'travel:zone': (e, api) => {} },
});
// off() unregisters: removes the section, the actions, the docs and the settings UI (stored values are kept).
```

`api` (passed to every hook) is:

```js
{
  ctx,
  open(sectionId, opts),
  card(subjectRef),
  close(),
  caption(text, ms),
  notice(text, ms),
  settings: { get(key), set(key, v) },   // scoped to the module
  h,                                      // DOM helper
  t(obj),                                 // picks en/he
}
```

**Rules.**

- Modules load lazily, after `firstFrame`.
- A throwing hook is caught and logged once, and the module is disabled; it never breaks the Menu.
- Modules use only transform and opacity animations (the same perf rule).
- `ctx.settings.define(def)` (A, `settings.js`) is the API behind `settings:`.

---------------------------------------------------------------------------------------------------------------------

## 6. Contracts

### 6.0 Shared conventions

**Units.** Site positions are `[X, Y, Z]` in amot (site frame); world positions are `THREE.Vector3` in metres; times
are sim minutes `t ∈ [0, 1440)` of `date` ('YYYY-MM-DD'); headings are compass degrees. Language objects are
`{ en, he? }`.

**Subject references.** These are stable strings, shared by all three engineers:

| Ref | Meaning |
|---|---|
| `zone:<zoneId>` | A place. A floor pick also carries `at` |
| `el:<siteElementId>` | An object (a site element) |
| `fire:<fxId>` | An altar or hearth fire (should; §6.2) |
| `actor:<choreoId>:<poolName>:<slotIndex>` | A pooled figure (person or animal) |
| `crowd:<choreoId>:<crowdIndex>` | An instanced crowd |
| `event:<eventId>` | A schedule event. Dynamic ids keep their own form, e.g. `event:offering:…`, `event:set:…` |
| `offering:<OFFERING_TYPES id>` | An offering type |
| `term:<glossary key>` | A word |
| `role:<people role>` | A role |
| `learn:<sectionId>` | A Learn section |
| `help:<topicId>` | A Help topic |
| `setting:<key>` | A setting |
| `cmd:<id>` | A command |

`ref` objects are `{ kind, id }`, where `id` is the part after the colon.

**New bus events.** Names are exact.

| Event | Payload | Emitter | Rate |
|---|---|---|---|
| `travel:start` | `{ id, label:{en}, way, pace, mps, distance, eta, to:[X,Y,Z], zones:[{zone, s0, s1}] }` | C | Once |
| `travel:progress` | `{ id, s, total, remaining, eta, pace, effectivePace }` | C | ≤ 4 Hz |
| `travel:pace` | `{ id, pace, way }` | C | On change |
| `travel:zone` | `{ id, zone, prev, index, s, at:[X,Y,Z], final:boolean }` | C | Per zone crossed |
| `travel:end` | `{ id, ok, reason: 'arrived'\|'cancelled'\|'superseded'\|'failed'\|'skipped' }` | C | Once |
| `player:tap` | `{ x, y, pointerType }`: a tap or click on the canvas that did not lock, drag or look | C | — |
| `player:inspect` | `{ source: 'key'\|'click'\|'pad', x?, y? }`: E, a locked click (no x/y = centre) or pad X | C | — |
| `player:intent` | `{ kind: 'move'\|'look'\|'fly'\|'escape'\|'tap' }` | C | ≤ 4 Hz per kind |
| `inspect:show` | `{ id, phase, mode, progress?, label:{en} }` | B | Each phase; ≤ 4 Hz in a warp |
| `ui:card` | `{ ref, card }` | A | When a card opens |
| `ui:menu` | `{ open:boolean, section }` | A | — |

Existing events are unchanged: `zone:change`, `time:jump`, `time:date`, `player:arrived`, `settings:change`,
`caption`, `ui:goto` (still honoured by the player, without pace).

**Ownership for this round** (disjoint; each engineer edits only these):

| Engineer | Owns |
|---|---|
| **A, UI** | `src/ui/**` (incl. `settings.js`, `controls.js`, `styles.css`, the new `src/ui/console/**`, `src/ui/dev/**`), `README.md` (the controls section only), `docs/decisions/console-ui.md`, and the final merge of every section into `docs/API.md` |
| **B, Inspect** | `src/sim/inspect.js`, `src/sim/inspect-pick.js`, `src/sim/inspect-describe.js`, `src/sim/inspect-show.js`, `src/sim/index.js` (the install lines only), `src/sim/choreo/**` (adding the `describe`/`locate` exports and helpers only; no behaviour change), `src/sim/dev/tests/inspect*.js`, `src/people/pick.js`, `src/people/index.js` (one line exposing `ctx.people.pickShape`), `src/data/objects.js`, `src/data/people-info.js`, `docs/decisions/console-inspect.md` |
| **C, Travel & Search** | `src/player/**` (index, goto, input, controller as needed, a new `trip.js`), `src/search/**` (new), `docs/decisions/console-travel.md` |

Nobody edits `src/core/*`, `src/main.js`, `src/systems.js`, `index.html`, `tools/*`, the schedule data, the site data,
the zones content or the glossary. Every API below was designed so that none of those needs to change. **Each
engineer writes their API section in their decisions file under `## API`. A merges them into `docs/API.md` at
integration.** The orchestrator updates ARCHITECTURE §13/§14 from this file.

---

### 6.2 (B) Inspect core: pick, describe, see in action

**Install** (in `src/sim/index.js`, after the runtime exists):

```js
const { createInspect } = await import('./inspect.js');
ctx.inspect = createInspect(ctx, { schedule, runtime, zones });
```

Inspect is not created when `ctx.params.shot` is set; the UI does not exist then.

**API**

```js
ctx.inspect = {
  /** CPU pick at client px; null = nothing pickable (sky). opts: { tolerancePx = 8, maxDist = 150 } */
  pick(clientX, clientY, opts?) -> Hit | null,
  /** = pick at the free area's centre (reticle) */
  pickCenter(opts?) -> Hit | null,
  /** cheap cached hover (internally ≤ 10 Hz): { ref, label:{en}, kind } | null */
  hover(clientX, clientY) -> HoverInfo | null,
  /** card data for a Hit or a ref ({kind,id} or 'kind:id'), at sim time t (default ctx.time.t) */
  describe(subject, t?) -> Card,
  /** a live world point for the subject (feet or base centre) for the ring / framing; null when gone */
  anchorOf(ref) -> Vector3 | null,
  /** subjects within r metres, nearest first: [{ ref, kind, title:{en,he}, label:{en}, distance, bearing:{en}, heading }] */
  nearby(r = 15, { limit = 12 }?) -> NearbyItem[],
  /** site elements with content inside a zone (for "Things here"): [{ ref, title:{en,he}, kind }] */
  thingsIn(zoneId) -> ThingItem[],
  /** the console's free area so framing centres there (px from each edge) */
  setViewInset({ left, right, top, bottom }),
  /** turn the view to put the subject at the free area's centre (ease ms) */
  frame(subject, { ms = 400 }?) -> Promise<void>,
  /** keep turning toward the subject until look/move input (null = stop) */
  follow(subject | null),
  /** run a see-in-action action (from a Card) */
  seeInAction(action) -> ShowHandle,
  /** director steps (tours, narration later): [{ go:{target}|{subject} }, { time:{t,date?,mode?} }, { frame:subject },
   *  { say:{text,ms} }, { wait: ms | 'event-start' }, { follow: subject }] */
  run(steps, { label }) -> ShowHandle,
  get show() -> ShowHandle | null,
  back() -> Promise<boolean>,           // restore the last show's Return snapshot
  get canBack() -> boolean,
  get backLabel() -> { en } | null,     // "Back to 08:39 at Ezrat Nashim"
};
```

**Types**

```js
Hit = {
  ref: 'actor:tamid-morning:slaughterers:2' | 'el:altar.kiyor' | 'zone:azarah' | 'crowd:…' | 'fire:…',
  kind: 'person' | 'animal' | 'object' | 'place',
  crowd?: true,
  label: { en },                       // short: "Kohen · slaughtering", "The kiyor", "Ezrat Yisrael"
  distance,                            // m from the eye
  world: Vector3, at: [X, Y, Z],       // the hit point (a floor hit: the spot for "Walk here")
  zone,                                // zone id at the hit point
  screen: { x, y },
  alternatives?: Hit[],                // other candidates within tolerance (max 4, nearest first)
};

Card = {
  ref: { kind, id },
  kind: 'person' | 'animal' | 'object' | 'place' | 'event' | 'offering' | 'term' | 'role',
  title: { en, he? }, translit?, subtitle?: { en },
  now: { text: { en, he? }, eventId?, step?: { id, label: { en, he? }, t0, t1 }, progress?: 0..1, until?: t } | null,
  why:  { text: { en }, sources: string[] } | null,      // persons/animals/events: why this is done
  what: { text: { en }, sources: string[] } | null,      // objects: name's purpose; terms: definition
  who:  { text: { en }, sources: string[] } | null,      // persons: role & attire; events: participants
  holding?: [{ prop, title: { en, he? }, what?: { en } }],
  measures?: [{ label: { en }, amot, m, confidence }],
  sections?: [{ id, title: { en }, items?: …, text?: { en }, refs?: Ref[] }],   // type-specific (place: access, services…)
  related?: [{ ref, title: { en, he? }, kind }],
  sources: string[],
  confidence?: 'explicit' | 'ordering' | 'reconstruction', confidenceNote?: string,
  zone?, at?: [X, Y, Z],
  actions: Action[],
};

Action = {
  id, label: { en }, kind: 'see-in-action' | 'go' | 'learn' | 'follow' | 'map' | 'time',
  primary?: true,
  // see-in-action:
  t?, date?, mode?: 'now' | 'warp' | 'jump', focus?: Ref | { at: [X, Y, Z] }, view?: { at, heading }, eventId?, follow?: boolean,
  // go: the player target (as goTo accepts) + a label
  target?: { at: [X, Y, Z?], heading?, look?: [X, Y, Z] }, goLabel?: { en },
  // learn / map / time:
  ref?: Ref, zone?, tSet?,
};

ShowHandle = {
  id, action, mode, label: { en },
  phase: 'placing' | 'warping' | 'jumping' | 'framing' | 'showing' | 'done' | 'cancelled' | 'failed',
  from: { date, t }, target: { date, t },
  progress: 0..1 | null, etaReal: seconds | null,
  skip(), cancel(), done: Promise<boolean>,
};
```

**Picking** (`inspect-pick.js`; CPU only; never `readPixels` or GPU queries).

- **Ray:** from `ctx.camera` through NDC. **Occluder:** one `ctx.physics.raycast(eye, dir, 150)` → `hitDist`
  (∞ for sky).
- **Figures:**
  - Iterate `ctx.schedule.runtime.entries[*].pools[*].slots` where `slot.shown && slot.placed && slot.actor`.
  - Test a shape from `ctx.people.pickShape(kindOrRole, poseName, scale)` (people/pick.js), oriented by the slot's
    heading:
    - capsule `{r: 0.3, h}`, with h = 1.75 standing, 1.1 kneeling, 1.0 sitting;
    - lying, sleeping or prostrate: a box 1.9 × 0.6 × 0.5 along the heading;
    - animals by kind: lamb, ram or goat box 1.1 × 0.45 × 0.8; bull 2.4 × 0.8 × 1.5; birds a sphere 0.15.
  - The pose comes from `slot._pose`.
  - **Tolerance:** the radius is inflated by `distance × tolerancePx × 2·tan(fov/2) / viewportHeight`.
  - **Bucket grid:** 8 m cells, rebuilt at 4 Hz from `slot.pos`. Only cells the ray passes within 40 m are tested.
- **Crowds:** for `CrowdHandle`s with `shown`, test the region box at 1.8 m high (or point boxes, max 64). The result is
  `kind: 'person'` with `crowd: true`.
- **Visibility:** a candidate counts only if its entry distance ≤ `hitDist + 0.25 m`.
- **Objects:** build world AABBs once from `ctx.site.elements[*].box` (site amot → world); a new amah means a reload,
  so this is never stale. Pickable kinds and priority: fixture 0, curtain 1, opening 2, gate 3, stair 4, ramp 5,
  chamber 6, slab 7, wall 8. The kinds floor and zone are never objects. Candidates:
  - (a) boxes containing the occluder hit point, expanded 0.25 amah;
  - (b) fixture, curtain and opening boxes the ray enters before `hitDist + 0.3 m` that do not contain the eye.
  - Pick by priority, then the smallest volume.
  - Movables and fires map to elements or `fire:` refs through `objects.js` aliases (`door:<el>` → `el:<el>`,
    `heichal.menorah.lamp-N` → `el:heichal.menorah`, …).
- **Order:** a person or animal beats an object when its entry distance ≤ the object's entry distance + 0.5 m. With
  none of these, a floor or wall hit gives `kind:'place'` (the zone at the hit point via `ctx.zones.atSite`, plus `at`).
- **Cost** on low (HD 4600, Edge): **≤ 0.5 ms per pick** (one BVH ray, ≤ 60 capsules, ≤ 161 AABBs). `hover` is cached
  per 2 px / 100 ms. B measures this in `src/sim/dev/tests/inspect.js`.

**Describing people** (`inspect-describe.js` plus the choreo hooks).

- Lookup: `actor → { entry, pool, slot, index }` through a map built after `firstFrame` from runtime entries, rebuilt
  on a miss.
- **New optional choreo exports**, in every module under `src/sim/choreo/*.js` that owns pools. Coverage is required
  in §7:

```js
/** Who is this figure and what is it doing at t? Pure function of (t, date, seed) like update(). */
describe(ctx, state, who, t, sim) -> null | {
  doing:  { en, he? },                 // "Slaughtering the morning tamid"
  phrase?: { en },                     // "one of the kohanim at the slaughter (morning crew)"
  eventId?: string,                    // the schedule event (or dynamic id) this is part of
  step?: { id, label: { en, he? }, t0, t1, offering?: OFFERING_TYPES id },
  why?: { en, sources: string[] },     // sourced only
  subjectKey?: string,                 // stable across time jumps, e.g. 'tamid-morning:shochet' or 'offering:<inst>:owner'
  next?: { t, label: { en }, step? },  // the next moment worth showing for this figure (see-in-action)
};
// who = { kind: 'person'|'animal'|'crowd', poolName, index, slot, role?, animal?, crowd? }

/** Where is the figure with this subjectKey at t (after a jump)? */
locate(ctx, state, subjectKey, t, sim) -> { slot } | { at: [X, Y, Z] } | null;
```

- **Fallback** (no hook, or `null`): the choreo's events active at t, the nearest one to the slot → `doing` "Taking
  part in: <event title>", `why` = the event summary with its sources. With no active event: "Between duties"
  (persons) or "Waiting" (animals), and the role info only.
- **Role and attire** come from `src/data/people-info.js`:

  ```js
  ROLES_INFO[role]  = { title: { en, he }, who: { en, sources }, attire: { en, sources } }
  ANIMALS_INFO[kind] = { title: { en, he }, what: { en, sources } }
  PROPS_INFO[prop]   = { title: { en, he? }, what: { en, sources }, glossary? }
  ```

  Every role in `src/people/roles.js`, every animal kind and every prop the choreos use needs an entry. The text comes
  from the glossary and the report, and must be sourced. "Avnet set aside" is shown when `slot._avnet === false`.
- **Identity honesty:** never a personal name. The phrase is the role plus the pool's job.

**Describing objects.** `src/data/objects.js`:

```js
export const OBJECTS = {
  'altar.kiyor': {
    aka: ['laver', 'kiyor', 'כיור'],              // extra search terms (C indexes these)
    purpose: { en: '…', sources: ['Shemot 30:18–21', 'Tamid 1:4'] } | null,   // null = no sourced purpose: name+measures+sources only
    glossary: 'kiyor',                             // optional term key
    inAction: [                                    // optional: event ids in src/data/schedule.js (or dynamic kinds)
      { event: 'kiyor-raise', label: { en: 'The kiyor is raised from the well' } },
      { event: 'kiyor-sanctify', step: 'start', label: { en: 'Hands and feet sanctified' } },
    ],
    view: { at: [X, Y, Z?], heading },             // optional stand; else B computes one 3–6 m from the box, facing it
    aliases: ['altar.kiyor.wheel'],                // movable ids / child elements that map here
  },
  // 'fire:<fx id>' entries allowed (should)
};
```

**Coverage required:**

- **every** element of kind fixture, gate, chamber, curtain, stair, ramp and opening (≈ 96);
- ≥ 60 of them with a sourced `purpose`;
- every `inAction.event` exists in the schedule (or is a dynamic kind B resolves);
- every `aliases` id exists in `ctx.movables` or the site.

The node check `src/sim/dev/tests/objects-check.mjs` runs without a browser. Unsourced text is never written. The
validator rejects a `purpose` without `sources`.

**Describing places, events, offerings, terms and roles** (B, so that A has one card source):

| Kind | Source |
|---|---|
| place | `zones.content[id]`: name; sanctity (via the UI's ladder numbering rule, which A passes in, or a copy of `data.js` LADDER logic); `accessLead`; services; description; sources; stand; Happening here and Next here (`schedule.at`, `upcoming`); Things here; Also here storeys |
| event | The schedule event, plus `progress`, participants, timing, sources, `viewOf`. Dynamic groups list their instances |
| offering | `OFFERING_TYPES` |
| term | `GLOSSARY`, with "Seen in" built once by scanning zone content, event descriptions and `OBJECTS` for the term or its aka |
| role | `ROLES_INFO`, plus active events whose participants include the role |

**Choosing the moment** (`inspect-show.js`): the rules are the table in §4.1. For a figure:

- the step it is in now (from `describe().step`);
- `next` from `describe()`;
- the event's `[t0, t1]`.

For an object: its `inAction` entries through the event times for the current date. For a past moment, B offers
"tomorrow" only when the event's `dayTypes` include tomorrow's day type. Dynamic instances come from
`runtime.planOf('private-offerings').insts` and the G4 set plans, through their `byId` sources. B never creates
figures; it only reads.

**Director** (`inspect-show.js`):

- Steps are as §4.1. The snapshot is restored on `cancel()` and `back()`.
- Uses only public APIs: `ctx.time` (set, setDate, setSpeed, pause), `ctx.player` (teleport `{fade:false}`, setLook,
  cancel, mode), `ctx.ui.fade`, `ctx.audio.setMaster` (restored from `ctx.settings.get('volume')`),
  `ctx.schedule.viewOf`, and `runtime.plans.done`.
- Emits `inspect:show`.
- **Follow** runs in an `onUpdate` at `PRIORITY.player − 1` and stops on `player:intent` look or move.

**B's acceptance tests** (sim dev runner, `src/sim/dev/run.mjs --script src/sim/dev/tests/inspect.js "t=d3"`, and
`n2`, `friday`, `shabbat` variants):

- For 200 random screen points over a populated view: `pick` never throws; median ≤ 0.3 ms and p95 ≤ 0.5 ms on low.
- Every visible pooled figure in 6 sample views (morning tamid, rings, duchan, Nikanor, night watch, Shabbat
  showbread) picks to its own ref when clicked at its projected chest.
- **describe coverage:** across t ∈ {d0.5, d2, d3, d5, d8, n1, n3} on weekday, Friday and Shabbat, ≥ 90 % of visible
  pooled figures get a hook-provided `doing` (not the fallback). 100 % get a role title and either an `eventId` or
  "Between duties".
- `seeInAction` for 10 actions of each mode (now, warp, jump-later, rewind, tomorrow) reaches `showing` within its
  budget (now ≤ 0.6 s, warp ≤ 6 s, jump ≤ 3 s, tomorrow ≤ 10 s on low). The subject is within ±10° of the free area's
  centre after framing. `back()` restores date, t (±0.01), position (±0.1 m), heading (±1°), speed and paused.
- No console errors; no new warnings.

---

### 6.3 (C) Travel and Search core

#### 6.3.1 Player API additions (`src/player/**`)

```js
ctx.player.goTo(target, speedOrOpts = 'walk') -> Promise<boolean>
//   speedOrOpts: 'instant'|'slow'|'walk'|'fast'|'run'|number (unchanged meaning)
//              | { way: 'instant'|'walk'|'run'|number(m/s), pace: 0.5|1|2|5|10 (any 0.25..10), label?: string|{en} }
ctx.player.setPace(p) -> number          // mid-trip; clamped [0.25, 10]; emits travel:pace
ctx.player.setWay(way) -> void           // mid-trip 'walk' ↔ 'run'; emits travel:pace
ctx.player.finishTrip() -> Promise<boolean>   // veiled teleport to the trip's target; travel:end reason 'skipped'
ctx.player.trip -> null | { id, label, way, pace, effectivePace, mps, s, total, remaining, eta, to:[X,Y,Z], zones:[{zone,s0,s1}] }
ctx.player.teleport(target, { fade = true } = {})   // fade:false for callers who hold their own veil (the director)
ctx.player.setInputEnabled(v: boolean | { keys?, move?, look?, pointerLock?, pad?, touch? })
//   boolean keeps today's meaning (all on / all off + release lock). Object form: unspecified fields unchanged.
ctx.player.setLockFilter(fn | null)       // fn(pointerEvent) -> boolean; false = do not request pointer lock (emit player:tap)
ctx.player.setVertical(-1 | 0 | 1)        // fly up/down for touch buttons (held state; 0 releases)
```

**Pace by sub-stepping**, in `player/index.js`'s update while `auto.active`:

- `n = ceil(pace · dt · 60)` sub-steps, each `dt' = pace · dt / n`, calling `auto.update(dt')` then
  `ctrl.update(dt', cmd)`.
- `n` is capped at **12** per frame. When the cap binds, the effective pace is `12 / (dt·60)`, reported as
  `effectivePace`.
- The camera is applied once per frame.
- **Glides** (fly) scale their duration by `1/pace`. **Instant** ignores pace.
- **The sim clock is untouched.**
- At pace ≥ 5, head bob is off for the trip (C reads nothing else; the vignette is A's).

**Route zones** (`player/trip.js`, at plan time):

- Sample the planned path every 0.5 m. World → site (`w2m`) → `ctx.zones.atSite(X, Y, Z)` (fallback
  `zoneAtSite` from `site.js`).
- Merge runs shorter than 1.0 m into the neighbouring run, so there is no flicker at walls and gates.
- Emit `travel:start` with `zones`, and `travel:zone` when `s` crosses each `s0`. The last run gets `final: true` at
  arrival.
- A path re-plan (a climb leg, a re-route) recomputes the zones from the current `s` on, keeping the same `id`.

**Events:** `travel:start`, `travel:progress` (≤ 4 Hz), `travel:pace`, `travel:zone` and `travel:end`, as in §6.0. The
existing `player:arrived` is kept.

**Free look during a trip** (resolves audit 9):

- `onIntent` cancels the trip **only** for `move` (WASD, arrows with focus in the world, joystick, left stick), `fly`
  (F, Space, Q, C) and pad B while walking.
- `look` (mouse, trackpad, touch look, right stick), `escape`, `tap` and `inspect` **do not** cancel.
- **Look offset.** During auto, look deltas accumulate into `lookOff = { yaw, pitch }` on top of the walker's own
  view yaw and pitch. The steering direction is unaffected.
  - Starting 2.5 s after the last look input, `lookOff` eases to 0 with τ = 0.6 s.
  - Pitch offset is clamped to ±60°.
  - At arrival framing, if the user looked within the last 1.0 s, their view is kept: the arrival does not override it.
- `input.js` must tag intents precisely. Today joystick and look both send `'touch'`; they become `'move'` and
  `'look'`. `player:intent` is emitted on the bus, throttled to 4 Hz per kind.

**Input changes** (`input.js`):

- `KeyE` is removed from `MOVE_KEYS.up` (Space stays up).
- `KeyE` keydown (not typing, not repeat) → `player:inspect { source:'key', x, y }`, with the last known mouse client
  position when unlocked and no x/y when locked.
- **Locked left click** → `player:inspect { source:'click' }`. It does not also re-lock.
- **Unlocked click** on the canvas with movement < 5 px and duration < 300 ms:
  - if `lockFilter(e) === false`, or when `pointerLock:false` → `player:tap`;
  - otherwise lock, as today.
  - A drag (≥ 5 px) is drag-look, as today, when the lock is refused or disabled.
- **Touch:** a single pointer, < 10 px, < 300 ms, not part of a two-finger tap, in either zone → `player:tap`. The
  joystick only appears after 10 px of movement or 150 ms of hold, so a quick tap in the left zone neither flashes the
  joystick nor moves.
- **Keyboard focus rules:**
  - Arrows, Space, Enter, Home/End and PgUp/PgDn are ignored by the player when `document.activeElement` is inside
    `#ui-root` and is not `body` or the canvas.
  - W A S D, Shift, Q, C and F still move unless the target is a text input.
  - `+`, `-` and `=` are never consumed by the player.
- **Gamepad:**
  - X (2) → `player:inspect { source:'pad' }`.
  - During a trip, B (1) while not flying → cancel. A movement of the left stick → cancel (move intent).
  - The player does not read buttons 8, 9 or 12–15 (the UI does).
  - With `pad:false`, no pad input at all.
- **`lookMode`:** the player reads `ctx.settings.get('lookMode')`. With `'drag'`, it never requests a lock, and
  click-and-drag looks.

**C's travel tests** (`src/player/dev/`, existing runner style, or a new `src/player/dev/triptest.mjs`):

- Walk and run at paces ½, 1, 2, 5 and 10 over 6 routes (the Chel steps → the Mizbeach top; Chuldah → the Heichal
  roof stairs; the upper chamber; a tunnel route; a climb leg; the 15 steps): arrival true, no tunnelling (the feet
  never pass through a collider; physics `insideAt` stays false), and arrival time ≈ length / (mps · pace) ±15 % for
  paces ≤ 5.
- `travel:zone` sequence equals the offline sample of the path. No zone is emitted twice in a row. Every crossing of a
  zone ≥ 1 m long is emitted, including at 10×.
- Looking during a trip (synthetic mouse deltas) never cancels. WASD cancels. The view returns to the look-ahead within
  3.5 s.
- E no longer rises; Space still does.
- Frame cost at 10× (12 sub-steps): player update ≤ 1.5 ms on low.

#### 6.3.2 Search engine (`src/search/**`)

**Files:**

```
src/search/index.js       createSearch(ctx) -> Search
src/search/normalize.js   normHe, normLatin, skeleton, variants
src/search/layout.js      SI-1452 ↔ QWERTY maps
src/search/sources.js     built-in document sources (zones, elements+objects, events, dynamic, offerings, roles, glossary)
src/search/dev/queries.js ≥ 80 fixture queries with expected top results
src/search/dev/searchtest.mjs   node runner (no browser): builds docs from the data modules + fixture schedule, runs queries
```

**API**

```js
import { createSearch } from '../search/index.js';
const search = createSearch(ctx);       // cheap; docs are built lazily in idle slices (≤ 8 ms per slice)
search.ready -> Promise<void>           // built-in sources indexed
search.add(source) -> () => void        // source: { kind, label:{en}, docs: Doc[] | (ctx) => Doc[], live?: boolean }
                                        //   live sources are called at query time (dynamic instances, module docs)
search.query(q, { scope?: kind | kind[], limit = 40, boost?: { kinds?: {kind: factor}, near?: [X,Y], zone? } })
  -> Result[]                           // sorted; synchronous; ≤ 3 ms for 1 500 docs on low
search.rebuild()                        // after time:date (index.js does this itself on the bus)
search.normalize(q) -> { he: string, latin: string, skeleton: string, layoutSwapped: string|null }

Doc = {
  id: 'zone:azarah',                   // the subject ref (§6.0)
  kind: 'place'|'thing'|'rite'|'offering'|'role'|'word'|'learn'|'help'|'setting'|'command'|string(module kinds),
  title: { en, he? }, translit?: string, aka?: string[], keywords?: string[],
  subtitle?: { en },                   // shown under the title (parent area, current value, definition…)
  when?: { t0, t1, active: boolean },  // rites
  at?: [X, Y, Z],                      // for proximity boost
  weight?: number,                     // default 1
}
Result = { doc, score, field: 'title.en'|'title.he'|'translit'|'aka'|'keywords', ranges: [[start, end]], tier }
```

**Built-in sources** (C):

| Kind | Source | Approx. docs |
|---|---|---|
| place | `ZONE_CONTENT` (name en, he, translit), parent area from `site.zones` | ≈ 60 |
| thing | `SITE.elements` of pickable kinds (§6.2) + `OBJECTS[id].aka` (via `import.meta.glob('../data/objects.js')`; absent → names only) | ≈ 96 |
| rite | `ctx.schedule.events` for the date (title en, he; zone name and choreo id as keywords). `dayTypes:['occasional']` flagged | ≈ 120 |
| rite (live) | `ctx.schedule.dynamic(t)` plus dynamic `upcoming` → `event:<id>`, title "<typeName> · <step>" | 0–40 |
| offering | `OFFERING_TYPES` names (en, he, translit) | ≈ 30 |
| role | `ROLES_INFO` (glob of `people-info.js`; absent → people roles with glossary names) | ≈ 25 |
| word | `GLOSSARY` (key, he, translit, aka, the first 12 words of en as keywords) | 347 |

A adds learn, help, setting and command docs, and module docs, through `search.add`.

**Normalisation** (exact rules, `normalize.js`):

- **Hebrew** (`normHe`):
  - NFC;
  - remove U+0591–U+05AF (cantillation) and U+05B0–U+05BD, U+05BF, U+05C1–U+05C2, U+05C4–U+05C5, U+05C7 (niqqud);
  - maqaf U+05BE → space; geresh U+05F3, gershayim U+05F4, `'` and `"` removed;
  - finals ך→כ ם→מ ן→נ ף→פ ץ→צ;
  - whitespace collapsed.
  - Variant tokens: each token with a leading ה, ו, ב, ל, מ or ש removed when the token has ≥ 3 letters, scored
    ×0.9.
  - **Matres skeleton:** each token with medial י and ו removed, as a lower tier (×0.7), so ניקנור ~ נקנור.
- **Latin** (`normLatin`):
  - NFKD and strip combining marks; lower case;
  - remove `' ’ ‘ ` - .`;
  - `sh → §` (protected); `tz|ts → z`; `ch|kh → h`; `ph → f`; `th → t`; `ck|q|c → k`; `w → v`; `x → ks`;
  - `ei|ai|ay|ey → ai`; `ee → i`; `oo → u`;
  - doubled letters → single;
  - a leading `the ` or `ha` (when the rest is ≥ 3 letters) as a variant (×0.95).
  - **Ashkenazi variant:** `s` (not from `sh`) → `t` at word end or between vowels, as an alternative token (×0.9).
  - **Skeleton** (×0.7): remove the vowels a, e, i, o, u, y after the folds, keeping a leading vowel, so kodashim ~
    kodoshim and mizbeach ~ mizbe'ach.
- **English** doc titles go through `normLatin` too. Stop words (`the of a an and`) are dropped from multi-token
  matching.
- **Layout map** (`layout.js`): a query of only Latin letters and punctuation is also mapped QWERTY → Hebrew (SI-1452),
  and a query of only Hebrew letters is mapped back; each scored ×0.85. The map:
  `q/ w' eק rר tא yט uו iן oם pפ aש sד dג fכ gע hי jח kל lך ;ף zז xס cב vה bנ nמ mצ ,ת .ץ`.
  For example `nzcj` → מזבח, and `שךאש` → `altar`.

**Matching and ranking.** Per field, the best tier wins:

| Tier | Score |
|---|---|
| exact (whole field) | 1.00 |
| prefix of the field | 0.90 |
| every query token is a prefix of a field token, in any order | 0.80 |
| substring | 0.65 |
| skeleton or matres match | × 0.7 |
| Damerau-Levenshtein 1 on tokens ≥ 4 chars (2 on tokens ≥ 8) | 0.50 |

- Field weights: `title.en` 1, `title.he` 1, `translit` 0.95, `aka` 0.9, `keywords` 0.6.
- Final score = tier × field weight × doc weight × kind boost × proximity boost (`near` within 60 m ×1.2; same zone
  ×1.2) × active-rite boost ×1.3.
- Ties: shorter title first.
- Empty or 1-character Latin queries return `[]`. A 1-letter Hebrew query is allowed (prefix only).

**C's search acceptance** (`searchtest.mjs`; ≥ 80 queries; each must place the expected doc in the **top 3**, and the
first 40 in the **top 1**). The set includes at least:

- `mizbeach`, `mizbe'ach`, `mizbeah`, `altar`, `מזבח`, `מִזְבֵּחַ`, `המזבח`, `nzcj`;
- `nikanor`, `nicanor`, `ניקנור`, `נקנור`;
- `ezrat nashim`, `ezras noshim`, `women's court`, `עזרת הנשים`;
- `kodesh hakodashim`, `kodesh kodoshim`, `holy of holies`, `קודש הקדשים`, `קדש הקדשים`;
- `heichal`, `hekhal`, `היכל`;
- `lishkat hagazit`, `gazit`, `chamber of hewn stone`;
- `kiyor`, `laver`, `כיור`;
- `tamid`, `תמיד`, `morning tamid`;
- `olah`, `ola`, `burnt offering`, `עולה`;
- `chatat`, `chatas`, `sin offering`;
- `semichah`, `smicha`, `leaning`;
- `shofar`, `levites`, `levi'im`, `duchan`;
- `subtitles`, `captions`, `volume`, `mouse`, `pause`;
- `kohen gadol`, `high priest`;
- `beit hamoked`, `beis hamoked`;
- `shushan`, `chuldah`, `huldah`;
- `parochet`, `paroches`, `curtain`;
- `menorah`, `מנורה`, `shulchan`, `showbread`, `lechem hapanim`.

Performance: the index builds in ≤ 60 ms in total across idle slices; a query takes ≤ 3 ms p95 on low.

---
