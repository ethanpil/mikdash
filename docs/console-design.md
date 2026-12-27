# The interface

What a visitor sees and presses, and the rules it keeps. It replaced the dark "console" (a Menu beacon, a rail of
sections, 31 to 96 controls on screen, letters of 9 to 11 px). The cores under it did not change: picking, "take me to
see it", travel, search and the module registry are specified in [interface-core.md](interface-core.md). Code that cites
"console-design §4.1 to §4.4, §5 or §6" means that file; the numbers are the same.

## The idea

A newcomer of any age, on a phone or a computer, should understand it at once.

- One circle with the logo, always in the same corner. Pressed, a strip comes out of it with five buttons, each with a word:
  **Explore, Tours, Now, Map, More**. It is out when the visitor arrives (so that it is seen), folds away after 90 seconds
  unused, and never while the mouse or the keyboard's focus is on it or a panel is open.
- At the top, only where you are and what time of day it is, in words, and beside it how fast time runs (1, 1.5, 2, 4, 8 ×).
- Nothing else on screen in play. What a moment needs (a walk's bar, a tour's card, a caption) comes and goes by itself.
- A panel's first level shows about seven things. Detail is one press further.
- One main button for each thing: "Take me there". Buttons say what will happen.
- Tap the ground to walk there. Drag to look round.

## Layouts (`shell/shell.js`, `console/layout.js`)

| Layout | When | The bar | The panel |
|---|---|---|---|
| `dock` | at least 960 × 560 | bottom corner, at the start side | above the bar, 26 rem wide, never more than 46 % of the width; the map 60 % of the width and the full height |
| `sheet-portrait` | narrower, taller than wide | the bottom edge, inside the safe area | a sheet above the bar, at 60 % or full height; the handle drags it, down closes it |
| `sheet-landscape` | otherwise | bottom corner, at the start side, in one line | above the bar; the map takes the whole height |

The start side is the left in English and the right in Hebrew. The bar stays pressable while a panel is open. The free
part of the view is published as `--mk-free-l/r/t/b` and to `ctx.inspect.setViewInset`, so that what you are taken to
see is framed beside the panel. Heights use `100dvh`; edges add `env(safe-area-inset-*)`.

The panel is a stack: a tab (one of the five), pages over it, cards, the search. Back goes one level up, and so does
the browser's Back; Close, Esc at the first level, or the lit button puts it away; the logo puts away the panel and the strip together. On phones it closes by itself when a
walk or a "Take me there" starts.

## What is where (`pages/`)

- **Explore**: this place as a card (picture, two or three plain sentences, "Read more"), what is happening in it;
  guided tours; places to go; people and things near you.
- **Now**: up to three things happening now and the next two, each with "Take me there"; "Pick a moment" (nine moments;
  the exact clock and the date are behind "Choose exact time"); today's order.
- **Map**: a plan one can come nearer to, as on any map site. See "The map" below.
- **More**: Search, Learn, Sound, Settings, Help, About and credits, then the sections modules add.

`ctx.ui.open(section)` takes `explore now map more tours places nearby order moments time listen learn settings help
about`; the console's names still work (`here`, `info`, `happening`, `sound`, `menu`: `LEGACY` in `app.js`).

## Moving

- A press on the ground walks there by the route finder; a ring marks the target; any movement key, stick or a new press
  takes over. Settings choose walk or run.
- Drag looks round on every device. A captured mouse and a thumb stick are options in Settings.
- `W A S D`, arrows, the gamepad, `E` and `F` work as before (`controls.js` is the list; README mirrors it).
- Arriving at a place turns the view gently to its best sight, when it has one (`look` in `src/data/plain.js`, a point of
  a `site.js` element); any look or movement meanwhile wins.
- Bird's-eye is the fly camera, set 230 amot from the space between the altar and the Ulam and 165 above it, on the side
  you stood on. "Back to walking" returns to the spot you left.

## The first screen (`shell/welcome.js`)

Over the live scene: one sentence, three doors (Take a tour, Walk freely, Pick a moment), the language, the sound. It
opens on every visit except a reload that resumes. Walking freely starts where the scene stands: before dawn at the
outer steps. A tour or a moment may be in daylight.

## Guided tours (`src/tours/`)

`index.js` lists the tours; `data/<id>.js` holds the stops, loaded when a tour starts:

```js
// index.js: group 'day' | 'special' | 'topic' (its heading on the Tours page), day: the kind of day it is shown on
{ id, group, day: 'shabbat', minutes, stops, cover, title: { en, he }, lead: { en, he }, load }
// a stop:
{ event: 'ketoret-morning',      // stand and look as the schedule's event does …
  at: [X, Y, Z], look: [X, Y, Z] | { el, f: [0..1, 0..1, 0..1] },   // … or here
  t: 'sunrise+65',               // the hour (ctx.time.resolve)
  when: { en, he },              // the hour's name, when the one worked out from t will not do
  day: 'erev-pesach',            // another day than the tour's
  walk: true,                    // walk from the stop before, instead of a fade
  stay: 34,                      // at least so many seconds here
  title: { en, he }, text: { en, he }, sources: ['Tamid 6:3'] }
```

A stop is one to three short sentences and names a primary source; nothing may be said that the project's own data does
not support. It moves on after the time it takes to read it (2.3 words a second) and four seconds to look. Looking round
or walking holds the tour; "Go on" returns to the stop's view.

The card is a caption, not a panel, because the view is what the visitor came for (it once took half of an upright phone):
dark glass over the view in every look, the title, the hour ("Sunrise (6:35am today)"), the text, and one row of pictures: Back,
Pause, Walk there, Drone view, More, Next with its countdown. Once there was time to read (`mayFold`, the reading time of the
stop), the words fold into one line (title, stop, countdown, Pause, Next) until the next stop; a press on the line brings
them back for that stop. It does not fold under a mouse, while "More" is open, or when Settings say so (`tourFold`).
"More" opens the rest: the tour's name with "Stop 3 of 15" (press: all stops, to go to any of them), the sources (Scholar always
shows them), the switch "Go on by itself" (`tourAuto`), Speed, Map, Sound, End tour in words. The small map (the place and what is round it by name; on a walk
it goes with the visitor) stands in the upper corner, comes on the way and on arriving, and goes after five seconds (`tourMapShow`:
brief, stay, off). A phone held sideways has the caption along the bottom beside the thumb stick's corner, and the map over the stick.
A faster speed runs the service and shortens the stay by as much, the time to read by no more than half. Pause stops the
clock too. By hand (`cardmoves.js`): the arrow keeps it one line at every stop (`tourMini`); it is dragged by its head, by the one line,
or with a finger by its words, on every screen, and stays there; near its own place it goes back into it; on a phone a push over
the lower edge folds it. The map and the thumb stick keep out of its way (`updateFree`). On the way to a stop: where to and how far, Stop here,
Faster, Go straight there. It replaces the menu while the tour runs. Keys: Space, `N`, `B`,
`M` (the map), `V` (drone view), `H` (one line, or the words), `<` `>` (speed), Esc.
How the hour, the day, the map and the walk work: `docs/decisions/tours-2.md`.

The Tours page lists every tour with its picture, asks once how to see it (standing there or by drone, `tourDrone`), and
opens any tour's stops to begin there. "Pick a moment" has nine favourites and then every stop of every tour: the same
engine, staying at that stop until Next.

## Words

- **Simple** (the default): plain English, a Hebrew word only with its meaning, no abbreviations, no confidence badges.
  Names and short texts are in `src/data/plain.js`; what is not there shows its own text.
- **Scholar**: the full titles, terms, sources, measures, confidence badges, and the dial of the seasonal hours.
- The switch is in Settings. It mounts the interface again in place, with the same page open.

### Languages (`i18n/`)

English and Hebrew. The English string is the key: `t('Walk there')`, `tn(n, 'one', 'many')`, `N('…')` for tables. The
Hebrew is in `i18n/he.js`, loaded only when chosen; `node src/ui/dev/i18ntest.mjs` fails when a string has none. Data
carries `{ en, he }` and is read with `L()`. What exists only in English is shown in English and marked `lang="en"`
(the full texts of the cards, most of the glossary). Layout uses logical properties, so Hebrew mirrors by itself; the
map, the dial and numbers do not mirror. The Hebrew is modern and plain, buttons in the infinitive, address in the
plural.

## Look (`styles/`)

| | Light | Dark |
|---|---|---|
| Panel, second ground | `#FFFDF8`, `#F6F0E4` | `#1D1A15`, `#29251E` |
| Ink, second ink | `#211C14`, `#5A5043` | `#F7F1E4`, `#CFC4AF` |
| Techelet: what can be pressed | `#1F5FAE` | `#9CC4F5` (fill `#1F5FAE`) |
| Gold: only what is live now | `#8A5F00`, fill `#E3B341` | `#F0C766` |

One typeface, Assistant (Hebrew and Latin, variable), self-hosted in `public/fonts`. 1 rem = 17 px × the text size
(100, 115, 130, 150 %); nothing under 14 px. Panels are solid. The dark theme is a setting (Light, Dark, Automatic with
the scene's hour); there is also a high-contrast one. Only `transform` and `opacity` are animated.

## Accessibility

- Every control has a name, a visible focus ring and at least 44 px on touch, 36 px with a mouse.
- Contrast is at least 4.5 : 1 for all text, in both themes.
- Tab order: the place, the speed, the logo, its buttons, the panel, what the moment brought, the marks in the world.
- A change of place, a walk's start and end, a tour's stop and a search's count are announced.
- Reduced motion (the system's or the setting) shortens fades, stops ambient motion and turns the view at once.
- Captions can be shown for every call and song, and read again in Sound.

## Offline (`src/pwa/`)

The built site is installable (`public/manifest.webmanifest`, icons made by `tools/bake/icons.mjs` from
`public/icons/mark.svg`). The service worker is registered after the first view has settled. The page
itself always comes from the network when there is one; hashed files come from the cache; files of `public/` come from
the network first. The dev server has no worker.

## Checks

- `node src/ui/dev/consoletest.mjs`: behaviour on a desktop and a phone, and an audit of every view at six window sizes
  × two languages × two themes × 100 / 150 % text: contrast, sizes, names, overflow, covered controls. `--only audit`,
  `--sizes 390x844`, `--quick`, `--out dir --shots`.
- `node src/ui/dev/maptest.mjs`: the map's spacing (four widths × two languages × two text sizes × two hours × every step)
  and its speed with the processor slowed four times. `--only space`, `--only perf`.
- `node src/ui/dev/i18ntest.mjs`: every string has its Hebrew.
- `node src/ui/dev/sourcestest.mjs`: citations and credits.

## The map

One plan, five steps; each kind of detail fades in as one comes nearer (px an amah: `map/plan.js`, `map/things.js`).

| Step | Shows | Names |
|---|---|---|
| 1 the whole Mount | walls, gates, streets and houses round it, the courts, Sanctuary and altar (one plain block only under half a px an amah) | Temple Mount, the courts, Sanctuary, altar, the gates where they fit |
| 2 the courts | courts, Sanctuary, altar, stairs as plain blocks (the Sanctuary's own rooms begin with step 3), rooms as outlines | the courts, Sanctuary, altar; a room only when its name fits in it |
| 3 rooms | doorways, steps, columns, the parts of the Sanctuary, the large furniture | those parts, then rooms |
| 4 inside | horns, ledges, red line, fires, rings, tables, pillars, channel, vessels, curtains, the Hearth House | those things |
| 5 closest | the people and animals who are there, as marks from above | what is going on, beside its badge |

- **All / Courts / Sanctuary** glide to their view and follow the zoom by themselves. Under the plan, in one row: Walk /
  Bird's-eye, List of places, farther, closer, where I am. Nothing else covers the drawing.
- **Always something to read** (`map/near.js`): it opens where the visitor is. Among the courts: all the courts. Out on the
  Mount: them, leaning toward the Temple so that its courts are in sight with their names, or the nearest wall and gates.
  It cannot be drawn back to a bare square.
- **With the visitor**: while they walk with the map open it comes near and goes with them (`keepUp`), moved on before they reach
  its edge. A hand on it stops that for seven seconds.
- **On a phone the sheet closes when a walk begins**, so there the tours' small map goes along (`src/ui/shell/walkmap.js`): it comes
  with a way of more than 12 m or after four metres by the thumbs, stands in the upper corner under the place strip and clear
  of the walk's bar, and goes five seconds after they stand still. It is away while a sheet, a tour, a Show me or the bird's-eye
  has the view. A tap opens the map. Settings can do without it (`walkMap`).
- **Names**: one line, in the interface's language, wholly on their own place or (a small room, a gate, a thing) right
  beside it, or a little way off with a thin line to it (a few at most). Never across a wall, a room's outline, a ring or
  a table's edge (`plan.js obstacles`); 12 px clear of every other name and badge; the names of what stands in a room take
  a fifth of it at most. No room: no name; it comes nearer in, when the place is chosen, and in the list of places. What goes on is never written under a name.
- **Badges**: what is going on. Those nearer than a finger's width join into one with a count; step 1 has at most one an
  area. A tap on a count comes nearer until they part, or lists them. A ring only round the chosen one.
- **Gestures**: drag with a light fling, wheel and pinch about the pointer, a double tap (Shift: back; two fingers: back),
  + − arrows 0. Farthest: a little of the city; closest: about 2 m across a hand. The Mount cannot be lost.
- **Accuracy**: only what `src/data/site.js` or the built scene has (streets and houses: `ctx.landMap`, a reconstruction
  like the city itself). Paving joints are not drawn: no plan of them exists outside the textures.
- **Speed is a condition**: budgets and how they are kept are in `docs/interface-core.md` "The map"; where detail does not
  fit them, the detail goes. `node src/ui/dev/maptest.mjs` checks the spacing at every step and the budgets.

## Not to break

- Nothing of the interface runs before `firstFrame`; the map's raster, the search index and the texts load after the
  boot's compiles have drained.
- `ctx.ui` stays the same object across a change of language (a proxy over the current mount).
- The place with the hour, the speed, and the logo with its strip are the only fixed pieces. On a touch screen the thumb
  stick waits in the lower left (`joystick`, on by itself where the pointer is coarse or at the first touch). A new feature is a page, a card section or a
  module, not another button on the view.
