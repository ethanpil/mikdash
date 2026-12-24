# Mikdash

Mikdash is a first-person 3D walk through Har HaBayit and the Second Temple in its final, Herodian form, running in the
browser with three.js. The building follows the measurements of Mishnah Middot and the daily service follows Mishnah
Tamid and the Rambam, hour by hour. You arrive a little before dawn at the steps of the Chel, east of the Temple, and
can walk anywhere on or near the Mount. Set the clock to any hour (told in seasonal hours, sha'ot zmaniyot), see what is
happening now and be walked to it, open the map to go to any place, and read who could enter each place, what was done
there and the sources for it. On weekdays, individuals' offerings fill the hours between the two daily tamid offerings,
and on ordinary nights the day's limbs and fats burn on the altar while the watch keeps its posts.

Live site: <https://mikdash.net/>

It needs a browser with WebGL 2. Most of it (stone, gold, cloth, people, animals, sky and the service's sounds) is generated
in the browser from code. The bounced light, the clouds, some stone and skin surfaces and the background sounds are
prepared ahead and load as they are needed. It runs on phones and integrated graphics and adds detail on stronger GPUs.

## Running it locally

Use Node.js 24, the version the deploy workflow builds with. Vite 8 itself needs Node 20.19+ or 22.12+.

```sh
npm ci            # install the exact versions in package-lock.json
npm run dev       # dev server at http://127.0.0.1:5173/
npm run build     # production bundle in dist/
npm run preview   # serve dist/ at http://127.0.0.1:4173/
```

The deploy workflow runs `node tools/validate-schedule.mjs` before every build. Other checks:
`node tools/coverage.mjs` (no gap in watchable activity on any day type), `node src/sim/dev/run.mjs` (simulation
tests) and `node tools/shot.mjs "<query>"` (headless screenshots). See [ARCHITECTURE.md](ARCHITECTURE.md) section 15.

## Controls

The circle with the logo, in the corner, is the menu: press it and a strip of five buttons comes out beside it; it folds
away by itself when it has not been used for a minute and a half. **Explore**: the place you are in, places to go, people
and things near you. **Tours**: all the guided tours, watched standing there or from a drone. **Now**: what is happening and what comes next, each with "Take me there", and every moment of
every tour to jump to. **Map**: tap a place to walk there or be there at once, or look down from above. **More**: search, a dictionary, sound,
settings, help and credits. The strip at the top names the place and the time of day;
beside it is the speed: time as it is, or 1.5, 2, 4 or 8 times as fast.

**Tap or click the ground to walk there. Drag to look round. Tap a person or a thing to learn about it.**

The interface is in English and in Hebrew, with light and dark colours, four text sizes and a high-contrast option. The
reading level is Simple (plain words) or Scholar (the Hebrew terms, measures, sources and how certain each point is).

| Keyboard and mouse | |
|---|---|
| Click the ground | walk there (any movement key stops the walk) |
| Drag | look round (Settings has a captured mouse instead) |
| `W` `A` `S` `D`, or `Up`/`Down` | walk (`Left`/`Right` turn) |
| `Shift` | hold to run; with `Left`/`Right` (or `A`/`D`) it steps sideways at a walk |
| `F` | bird's-eye view, and back to walking; up there `Space` rises, `C` sinks |
| `Esc` | back one level, then close; opens the panel when it is closed |
| `I` · `N` · `M` · `G` | Explore · Now · Map · Settings |
| `/` or `Ctrl` `K` | search places, services, people, things and words in English, Hebrew or transliteration |
| `T` · `P` · `<` `>` | exact time · stop the clock or let it run · slower, faster (your own steps keep up with the clock) |
| Click, or `E` | learn about a person, an animal or a thing |
| `+` `−` | faster / slower during a walk |
| On the map | drag, wheel or pinch; a double click or `+` `−` zooms, `0` shows all; the nearer, the more it shows |
| `?` | help |
| `Space` · `N` · `B` · `M` · `V` · `H` | on a tour: pause · next · back · keep its map in view · drone view · its words folded or not |
| Drag the tour's card by its head | put it where it is not in the way; a double click brings it back |
| **Drone view**, on a tour's card | the view follows the action from the air; the wheel or two fingers bring it nearer |

**Touch:** the left thumb walks, and runs when pushed further (the stick is there by itself on a touch screen; Settings can turn
it off; a tap with two fingers runs faster still), the right thumb looks round, or tap the ground to walk there. A tour's words fold into one line once they are read; tap the line to have them back. Drag the card wherever it is not in the way; pushed over the lower edge it folds. **Gamepad:** sticks walk and look, LT
runs, Y is the bird's-eye view, Start opens the panel, View the map, X tells about what you face; in the panel the D-pad
moves, A chooses, B goes back, LB/RB change the button.

The site can be installed as an app; after a first visit it opens without a connection.

## Links to a time and place

Add these parameters to the address to share a moment. All are optional.

| Parameter | Meaning | Examples |
|---|---|---|
| `t=` | Time of day, Israel Standard Time. A clock time, a zman with an offset in minutes, or a seasonal hour (`d` day, `n` night). Default: 6 minutes before dawn (alot hashachar). | `t=05:30`, `t=sunrise+10`, `t=alot-6`, `t=d8.5`, `t=n11` |
| `date=` | Civil date, which sets the sun, moon and day type. Default 2026-11-02, an ordinary Monday (22 Cheshvan 5787). | `date=2026-11-07` (Shabbat), `date=2026-11-11` (Rosh Chodesh) |
| `at=` | Where you stand, in site amot: X east, Y north, measured from the south-west corner of the Mount's 500 x 500 amot. The floor is found for you; an optional third number picks the level on stacked floors. | `at=217.8,344.2`, `at=140,333,22` |
| `look=` | Compass heading and pitch in degrees (0 north, 90 east; positive pitch looks up). | `look=270,5` |
| `q=` | Graphics quality. Default `auto`. | `q=low`, `q=medium`, `q=high`, `q=ultra` |
| `lang=` | Language of the interface; it is remembered. Default: the browser's, English or Hebrew. | `lang=he`, `lang=en` |

Also: `amah=naeh|feinstein|chazonish` picks the length of the amah (default R' Chaim Naeh, 48 cm), `fly=1` starts
flying, `fov=` sets the field of view (40 to 95). The full list, including debug switches, is in
[src/core/params.js](src/core/params.js).

Example, the slaughter of the afternoon tamid at eight and a half hours (Pesachim 5:1):
<https://mikdash.net/?t=d8.5&at=217.8,344.2&look=40,0>

## The research behind it, and its limits

Only traditional Jewish sources are treated as authorities: Tanakh, the Mishnah (Middot, Tamid, Yoma, Shekalim, Kelim,
Zevachim, Menachot and others), the Talmud, the Rambam's Mishneh Torah, the classic commentators, and Ezrat Kohanim
for placing the courts on the Mount. No non-traditional or Christian reconstruction is used, and no modern drawing is
taken as evidence. Every place and event in the app lists its sources, linked to the texts on Sefaria where Sefaria
has them.

The project was built from a research report of about 35,000 words and the Hebrew texts of the main tractates. Those
live in the author's workspace beside this repository (`../report/parts/` and `../sources/`) and are **not included in
this repository**. ARCHITECTURE.md, CLAUDE.md and docs/report-errata.md refer to them by those paths.
[docs/report-errata.md](docs/report-errata.md) lists the places where the report contradicted itself or its citation
and what the model does instead.

Limits you should know about:

- Where the authorities disagree (the shape of the Heichal, the side of the Azarah's six chambers, the single or double
  curtain, and others) the model shows one reading. With the Scholar reading level, More → Learn → "Where the sources differ" names
  the reading shown and the one not shown, with sources for both.
- Every element of the site model is labelled `explicit` (a number stated in a source), `derived` (arithmetic from
  stated numbers), `locked` (a recorded choice between sources) or `reconstruction` (not fixed by the sources). An
  element takes the label of its weakest defining number, so many whose plan is in Middot are still `reconstruction`
  because a height or footprint is not given. Details are in [docs/site-model.md](docs/site-model.md).
- The sources give the order of the service, and seldom its minutes. At the Scholar level each event carries a badge: "Time
  sourced", "Order sourced · minutes reconstructed" or "Time reconstructed". Clock times are shown with ≈ because the
  Mishnah counts hours. Seasonal hours follow the Vilna Gaon (sunrise to sunset is twelve hours); dawn is the sun 16.1°
  below the horizon and nightfall 8.5°.
- The calendar knows weekdays, Fridays, Shabbat and Rosh Chodesh (the first of a month, with its musaf; the Time
  section has "Next Rosh Chodesh"). The festivals, Yom Kippur and Pesach are not simulated: a festival date shows an
  ordinary day of that weekday.
- Faces, clothing detail beyond what the sources describe, the melodies of the Levites' song, the fill of the city
  around the Mount and similar details are modest reconstructions. They are logged with their reasons in
  [docs/decisions/](docs/decisions/README.md).
- English renderings of verses and quotations are the project's own, kept close to the Hebrew. They are not taken from
  a published translation.
- The default amah is R' Avraham Chaim Naeh's 48 cm; R' Moshe Feinstein's (about 54 cm) and the Chazon Ish's (about
  57.6 cm) can be chosen in Settings. The Mount's surroundings stay at their real size in metres.

## Project documents

- [ARCHITECTURE.md](ARCHITECTURE.md): contracts between the parts, frames and units, ownership, verification tools.
- [docs/API.md](docs/API.md): the runtime API as built.
- [docs/site-model.md](docs/site-model.md): every element of the site model, how its numbers were derived, and its checks.
- [docs/decisions/README.md](docs/decisions/README.md): the decision logs, one per task, with the alternative not taken.
- [docs/report-errata.md](docs/report-errata.md): errors found in the research report and how they were resolved.
- [CLAUDE.md](CLAUDE.md): standing requirements and lessons for developers and coding agents.

## Credits and licences

Bundled code: [three.js](https://threejs.org/) (MIT), [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh)
(MIT), [postprocessing](https://github.com/pmndrs/postprocessing) (Zlib) and [N8AO](https://github.com/N8python/n8ao)
(ISC in its package metadata; the LICENSE file it ships is CC0 1.0). The build writes their full licence texts to
`third-party-licenses.md` next to the page, so the live site serves them at
<https://mikdash.net/third-party-licenses.md>.

Typeface: [Assistant](https://github.com/hafontia/Assistant), Hebrew and Latin, under the SIL Open Font License 1.1. It
is served with the page ([licence](public/fonts/Assistant-OFL.txt)); no font service is contacted.

The Hebrew of the psalms and songs is from the Westminster Leningrad Codex (public domain). Source links open on
[Sefaria](https://www.sefaria.org/); no Sefaria text is bundled.

Prepared files were made by the scripts in `tools/bake/`, some of them from public-domain (CC0) scans by ambientCG and
Poly Haven; [docs/ASSETS.md](docs/ASSETS.md) lists each with its source and licence. The faces, hands
and feet are shaped from [MakeHuman](https://github.com/makehumancommunity/makehuman)'s base mesh (CC0 1.0).
The background sounds are public-domain field recordings, among them birds of Jerusalem (Radio Aporee, the USC archive and others; same list).

This repository has no licence for its own code and content yet, so all rights are reserved by the author until one is
added.

## Deploying to GitHub Pages

[.github/workflows/deploy.yml](.github/workflows/deploy.yml) builds and deploys on every push to `main`, and can be run
by hand from the Actions tab. It runs `npm ci`, validates the schedule, builds with the site's address from
`actions/configure-pages` (used for the share cards, so a custom domain needs no code change), and deploys `dist/`.

One-time setup: in the repository, open **Settings > Pages** and set **Build and deployment > Source** to
**GitHub Actions**. The workflow runs `configure-pages` without `enablement: true`, so it will not switch Pages on by
itself; until the source is set, the first run fails at that step.
