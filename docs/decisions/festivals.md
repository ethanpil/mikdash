# festivals — the contract for the festival scenes

What each festival day of the Mikdash holds, when, where, who takes part, and from which sources; what the model follows
where the sages differ; what is reconstruction; and how a scene is added. The scenes (`src/sim/choreo/g8` Pesach, omer,
Shavuot; `g9` Rosh Hashana, Yom Kippur; `g10` Sukkot) and the tours are written against this file.
⚙ = staging (reconstruction).

Files: `src/time/zmanim.js` (`occasionsOf`), `src/time/index.js` (`nextOccasion`), `src/data/schedule-festivals.js`
(events, `DAY_CHANGES`, `FESTIVAL_ACTIONS`, `musafOf`, plain texts), `src/data/schedule.js` (`eventsFor`),
`tools/validate-schedule.mjs`, `tools/coverage.mjs`, `tools/festival-days.mjs`.

## The calendar

- `ctx.time.occasions` lists the tags of the date's DAYTIME, the day's own name first and helper tags after it.
  `occasionsAt(t)` follows the evening. `dayType` (weekday, friday, shabbat) stays separate.
- Names: `erev-pesach` (14 Nisan), `pesach` (15), `omer` (16), `chol-hamoed-pesach` (16–20), `pesach-last` (21), `shavuot`
  (6 Sivan), `rosh-hashana` (1 Tishrei), `erev-yom-kippur`, `yom-kippur`, `sukkot` (15 Tishrei), `chol-hamoed-sukkot`
  (16–20), `simchat-beit-hashoeva` (a weekday of chol hamoed Sukkot), `hoshana-rabba` (21), `shemini-atzeret` (22).
- Helper tags: `yom-tov`, `chol-hamoed`, `regel` (the days of the three pilgrim festivals), `eve-of-holy-day`,
  `erev-pesach-friday`, `sbh-evening` (this date's evening is a night of the water-drawing rejoicing), `sbh-night` (its
  small hours are the end of one).
- One day of each festival, as in the Mikdash: there is no second day of the diaspora, and Rosh Hashana is one day.
- 1 Tishrei is `rosh-hashana` and not `rosh-chodesh` (`ctx.time.roshChodesh` stays false), but the new moon's musaf is
  offered on it first (the `rc-musaf-*` events run on it; the song does not).
- `ctx.time.nextOccasion(id, from?, { notShabbat: true })` skips a festival that falls on Shabbat. **Tours should ask for
  it:** in 2027 Rosh Hashana, Sukkot and Shemini Atzeret all fall on Shabbat, when the shofar order, the willow, the water
  and the blasts have special forms.

## Rules the data follows

- An evening belongs to the date before it. The omer is reaped and prepared on the evening of `pesach` (15 Nisan after
  nightfall); the water-drawing rejoicing of the night of 16 Tishrei is the evening of `sukkot`.
- An event is one window on one civil date, so what runs past midnight is two events (`sbh-dancing` and
  `sbh-dancing-late`, `yk-vigil` and `yk-vigil-late`).
- **The visible action.** `FESTIVAL_ACTIONS` gives, for every festival event, the minutes after its start at which the
  thing to see begins, and how long it lasts. The tables below print them as clock times. This is a promise in both
  directions: a scene must begin its action at that minute, and a tour arrives a few seconds before it. Change the number
  there and run `node tools/festival-days.mjs --doc`. `actionTimes(ctx.time, ev)` gives them at run time.
- Minutes are reconstruction unless the confidence says `explicit`; the order is the sources'.

## What is followed where the sources differ

| Question | Followed | The other view |
|---|---|---|
| When are the ashes lifted? | Festivals from the first watch, Yom Kippur from midnight (Yoma 1:8). The Rambam has the middle third of the night on festivals (TuM 2:11). The model begins just after midnight on both, which fits all of them. | — |
| Pesach eve, the afternoon tamid | Slaughtered at 7½ hours and offered at 8½; one hour earlier when the eve is a Friday (Pesachim 5:1) | — |
| Where do the three groups stand? | In the court with the gates shut (Pesachim 5:5). The kohanim in rows, gold in one row and silver in the other. | — |
| Washing the court when Pesach eve is Shabbat | The kohanim washed it as on a weekday, "not with the approval of the sages" (Pesachim 5:8); the Rambam permits it (KP 1:16) | — |
| Where is the musaf's meat laid? | The ramp's lower half, east side (Rambam TuM 6:3) | Our text of Shekalim 8:8 gives the west |
| Order of the musaf | Bulls, rams, lambs; on Sukkot also the goat last, as written (Rambam TuM 9:7) | — |
| Which musaf first on Rosh Hashana? | The new moon's, then the day's (Rambam TuM 9:2) | — |
| The song of Rosh Hashana | Psalm 81 at the musaf; Psalm 29 in the afternoon (Rosh Hashana 30b; Rambam TuM 6:9) | — |
| The shofar in the Mikdash | The bent horn of a ram (Rabbi Yehudah, Rosh Hashana 3:5; Rambam Shofar 1:1), its mouth covered with gold, between two trumpets: the shofar long, the trumpets short (3:3) | The first view in 3:3: a straight horn of an ibex. The text gives both |
| When are the bull and the lambs of Yom Kippur's musaf offered? | The bull and the seven lambs right after the morning tamid, the goat with the rams (Rambam AYK 4:1–2) | Yoma 7:3: Rabbi Eliezer, the lambs with the rams; Rabbi Akiva, the lambs in the morning and the bull and goat in the afternoon |
| How many rams on Yom Kippur? | Two: his and the people's (Rabbi, Yoma 70b; Rambam AYK 1:1) | Rabbi Elazar son of Rabbi Shimon: three |
| When is the pan brought out? | After the afternoon tamid (Yoma 7:4; Rambam AYK 4:2) | — |
| The water pouring | Every day of the seven, with the morning tamid (Sukkah 4:9; Rambam TuM 10:6–8), water and wine from two bowls, the western for water | Rabbi Yehuda: eight days, one log |
| The willow round the altar | Kohanim circle once a day, seven times on the seventh (Sukkah 4:5; Rambam Lulav 7:20–23) | Who circles, and with what, is disputed (Sukkah 43b) |
| The nights of rejoicing | From the night after the first day, not on Shabbat or a festival (Sukkah 5:1) | — |

## What is reconstruction (also said in each event's text or timing note)

- All minutes, unless `explicit`. How long the afternoon of Yom Kippur took is not recorded.
- Which psalm was sung at the musaf of Pesach, Shavuot and Shemini Atzeret is not recorded, and the songs of chol hamoed
  Sukkot (Sukkah 55a) are not all in the audio: Psalm 81 stands in, and the text says so.
- On Sukkot the model does not show all 13 (…7) bulls being offered from start to finish: see "The musaf" below.
- Where the ramp of the goat ran; how the lampstands and the galleries looked beyond their recorded measures; where in the
  court the omer flour was waved; the crowd's numbers.
- Four golden lampstands ⚙: the Mishnah gives four bowls, four ladders and four young kohanim to EACH lampstand (Sukkah
  5:2) and not how many lampstands there were. Say so wherever they are counted.
- Hakhel is not staged; the text mentions it.

## New props and clips, with the owner

"g8" and so on is the scene helper who makes it. A new prop needs a `PROPS_INFO` entry in `src/people/props.js`
(`node src/sim/dev/tests/objects-check.mjs`); a structure is built with `datedSet` (below) and needs no entry.

| Needed for | What | Kind | Owner |
|---|---|---|---|
| Pesach eve | silver and gold bowls passed along the rows (`mizrak_gold` exists; a silver one), lambs carried on shoulders, the hide of a lamb on a man's back | prop, pose | g8 |
| Pesach eve | water over the court's floor, ankle-deep at most | set (plane with an existing water material) | g8 |
| Pesach eve | the two loaves on the roof of the portico | prop (`challah`-size loaf exists as showbread; make a round one) | g8 |
| Omer | reaping baskets, reeds, the pierced pan over fire, the hand mill, the sieve, the vessel with the flour | props; `basket`, `solet` exist | g8 |
| Shavuot | the two loaves (7 × 4 handbreadths with horns of 4 fingers), waved over two living lambs | prop, clip `tenufah` (exists for shelamim) | g8 |
| Shavuot | first-fruit baskets (of peeled willow, silver, gold) with doves hung on their sides; the ox with gilded horns and an olive crown | props, dressing of the ox | g8 |
| Rosh Hashana | the bent shofar with gold at the mouth, not where the lips touch (`shofar` exists: check its form) | prop | g9 |
| Yom Kippur | the lottery box with two golden lots (`lot` exists); the red wool; the golden pan with the long handle (`machtah` "yk") and `kaf` exist; two golden stands for the blood | props | g9 |
| Yom Kippur | the linen sheet spread before the bath on the Parvah's roof: **the bathing itself is never seen** | set | g9 |
| Yom Kippur | the ramp of the goat, over the court and east across the Mount | set | g9 |
| Yom Kippur | poles for carrying the bull and the goat out; the cloth waved in signal | props | g9 |
| Yom Kippur | smoke filling the Holy of Holies | fx (`fx.smokeVeil` is the Heichal's) | g9 |
| Sukkot | the golden flask of three log (`flask` exists: check it is gold), the two silver bowls with spouts at the south-west horn | prop; the bowls are in the altar's build: check | g10 |
| Sukkot | willow branches 11 amot high round the altar, their tops bent one amah over it | set | g10 |
| Rejoicing | golden lampstands with four bowls each and ladders; the timber balconies of the women are already built (`en.gallery`) | set | g10 |
| Feasts | the golden table carried out and shown (`fest-table-shown` in `choreo/festival/common.js`): built: a second table and a copy of the bread; the Kodesh's own table is part of the building's batches, so it stays in its place meanwhile and must not be in the same view | set, moved | g8 |
| Rejoicing | clips: dance with torches, juggling torches, the leap of joy | clips | g10 |

The shofar of Rosh Hashana sounds with its two trumpets in one cue, `shofar-set` (docs/decisions/sound-recordings.md "The
shofar"). Sounds that do not exist yet: the words of the Hallel (the flute
plays, the choir stands silent), the songs of ascents, a dancing crowd. Whoever stages the scene says in its caption
nothing that is not heard.

## The musaf

`choreo/festival-musaf.js` stages every festival's own musaf with Rosh Chodesh's staging: the plan is `g7/plan.js`
`buildMusaf(ctx, sim, spec)`, the figures `g7/stage.js` `createMusafStage`, the rounds of a day `g7/rounds.js`, from the
numbers of `musafOf(occasions, hebrew)`. Nothing of it needs a scene helper. Yom Kippur's musaf is the High Priest's own
(`yk-musaf`) and is not in it; a scene there may use `buildMusaf` and the stage with crews of its own.

- One round holds two bulls, a ram, seven or eight lambs and the goat, about 45 minutes from the first cut to the last limb.
- Sukkot has three rounds (Hoshana Rabba two): six (four) bulls from start to finish, both rams, all fourteen lambs, the
  goat last. The other bulls are not shown, and the event's text says so ⚙.
- The limbs are laid on the lower half of the ramp on its east side (Rambam TuM 6:3) and taken up to the fire by the same
  men ⚙ (Rosh Chodesh's are laid between the horns).
- One song follows, at the last round's wine: Psalm 81 (a stand-in except on Rosh Hashana). On Shabbat the musaf of Shabbat
  comes first and its wine is poured without a song ⚙, as on a Shabbat of Rosh Chodesh.
- `node tools/musaf-rounds.mjs -v` builds the rounds for every festival date and checks them against FESTIVAL_ACTIONS.

## The ordinary day's modules on a festival

- They stage what the day's schedule has: an event hidden by `DAY_CHANGES` is not staged. `src/sim/dev/tests/festival-idle.js`
  lists any module with figures out while none of its events is near.
- Private offerings (`data/offerings.js offeringWindows`, `g5/plan.js`): none on Yom Kippur and Rosh Hashana; only burnt
  offerings and peace offerings on the pilgrims' festival days, 1.6 times as many as on an ordinary day ⚙; everything on
  the middle days; no thanksgiving offering on the eve of Pesach.
- Gates (`gates.js`): `OPEN_ALL_NIGHT` (data) keeps the gates of the way in open on the nights of rejoicing, and
  `COURT_SHUT` shuts the court's gates on each group of the Pesach. A scene only stages the men; it does not drive the gates.
- Yom Kippur: `tamid-morning` brings, waters and leads the lamb, and stops at the moment it is bound (its plan's
  `M.t.bind`, just before sunrise). From then the lamb, the men and the carcass are `yk-tamid`'s. The vessels stay on the tables.

## Building a scene

1. **The registrar**, one file in `src/sim/choreo/` for each `choreo` id in the tables:
   `export default { id: 'yom-kippur', load: () => import('./g9/yom-kippur.js') };`
   The code is fetched and the figures made on the first date that has one of its events. An ordinary day carries
   nothing. Tests and screenshots wait for `await ctx.schedule.runtime.loads` after `ctx.time.setDate`.
   Ids still without a registrar: `yom-kippur` (g9), `sukkot` (g10).
2. **The module**, in `g8/`, `g9/` or `g10/`: `festivalModule({ importance, bounds, parts })` from `festival/kit.js`, with one
   part per event: `init(k)` makes the pools, crowds and sets; `plan(k, ev)` once a date; `update(k, m, S, ev)` with m the
   minutes since the event began, the same minutes as in FESTIVAL_ACTIONS. Everything is a pure function of the clock.
   `k.say(key, minute, place, text, { sound })` gives a caption and a sound once.
3. **Figures**: `k.sim.pool(...)` as in every choreo; long ways with `Script` and `runScripts` (`g2/lib.js`), places from
   `g2/places.js`, `g3/places.js`, `g6/common.js`. Hooks for the visitor's questions ("who is this?"): `describeWith`
   (`describe/index.js`), given to the module as `describe` and `locate`.
4. **Crowds**: `new CourtCrowd(sim, 'israelSouth', { count: 40 })`, shown by calling `show(pose, phase)` in the update. `count`
   is for the highest tier: low draws 0.35 of it, medium 0.6, and all figures together stay within `quality.maxFigures` × 4.
   Several crowds of 20–40 thin better with distance than one of 200. The northern strip of Israel's court is also the
   ma'amad's: `CourtCrowd` steps aside for it.
5. **Things that stand only on that date**: `datedSet(ctx, 'sbh.lampstands', (b) => { b.box(min, max, 'gold_vessel'); b.geo(geometry,
   'cedar'); })`, shown by `set.show(true)`. It is not a collider and on low it casts no shadow. Name it with the scene's
   prefix (`ep. om. sh. rh. yk. suk. sbh.`): the test checks that none is left on an ordinary day. Something that stands
   there all day belongs in the module's own `init` / `update` with `always: true`, as the lampstands do.
   Fires: `datedFires(ctx, [...])` in the same way, lit with `sim.fireWant(id, level)`.
6. **Check**: `node src/sim/dev/run.mjs --q low --timeout 900 --script src/sim/dev/tests/festivals.js "date=…"` (dates and shots can
   be given with `--init`), then the data tools.

Three working examples, each with the rest of its events still to be staged: `g8/pesach-eve.js` (an object that changes at
a set minute), `g9/rosh-hashana.js` (figures, a crowd, blasts), `g10/simchat-beit-hashoeva.js` (structures, fires, all day).
`festival/common.js` has the crowd filling the court and the Hallel with the flute.

## The days

Times are Jerusalem standard clock times (no summer time) as the app shows them for that date. "Begins" is the minute the
thing to see starts.

<!-- tables: node tools/festival-days.mjs --doc -->

### `erev-pesach` — 14 Nisan 5787, shown on 2027-04-21 (weekday)

Tags: `erev-pesach`, `eve-of-holy-day`. Checked also on 2029-03-30 (friday).

| Time | Event | Where | Who | Visible action: begins (minutes after the start), lasts | Confidence | Sources | choreo |
|---|---|---|---|---|---|---|---|
| 09:24–10:39<br>dayhour 3.95 … dayhour 5.1 | `ep-two-loaves`<br>Two loaves on the roof of the stoa | `stoa` | 1 levi, 20 israelite | **09:27** (+3.3) the first loaf is taken down, 1 min<br>**10:32** (+68.9) the second loaf is taken down, 1 min | ordering | Pesachim 1:4–5; Pesachim 13b; Rambam Chametz uMatzah 1:9–10 | `pesach-eve` |
| 14:35–15:15<br>dayhour 8.7 … dayhour 9.3 | `ep-group-1`<br>The first group comes in with its Pesach offerings | `ezrat-kohanim` | 60 israelite, 24 kohen, 12 levi, 2 kohen | **14:37** (+1.5) the gates swing shut, 0.5 min<br>**14:38** (+2.2) the three blasts, 0.3 min<br>**14:38** (+3) the slaughter, and the bowls passed along the rows, 24 min<br>**15:05** (+30) the gates open and they go out, 5 min | ordering | Pesachim 5:5–9; Shemot 12:6; Pesachim 64a–b; Rambam KP 1:9–14 | `pesach-eve` |
| 15:15–18:02<br>dayhour 9.3 … sunset−10 | `ep-going-out`<br>Families carry their Pesach home | `ezrat-nashim` | 24 israelite, 8 woman, 4 child | **15:16** (+1) the first families come down the fifteen steps with the hide on their backs, 60 min | ordering | Pesachim 5:10; Pesachim 65b; Pesachim 7:1; Rambam KP 1:17 | `pesach-eve` |
| 15:18–15:54<br>dayhour 9.35 … dayhour 9.9 | `ep-group-2`<br>The second group: the court fills again | `ezrat-kohanim` | 60 israelite, 24 kohen, 12 levi, 2 kohen | **15:19** (+1.5) the gates swing shut, 0.5 min<br>**15:20** (+2.2) the three blasts, 0.3 min<br>**15:21** (+3) the slaughter, and the bowls passed along the rows, 22 min<br>**15:46** (+28) the gates open and they go out, 5 min | ordering | Pesachim 5:7; Pesachim 64b; Rambam KP 1:11–12 | `pesach-eve` |
| 15:57–16:24<br>dayhour 9.95 … dayhour 10.35 | `ep-group-3`<br>The third group, called the lazy ones | `ezrat-kohanim` | 24 israelite, 24 kohen, 12 levi, 2 kohen | **15:59** (+1.5) the gates swing shut, 0.5 min<br>**16:00** (+2.2) the three blasts, 0.3 min<br>**16:00** (+3) the slaughter, and the bowls passed along the rows, 14 min<br>**16:16** (+19) the gates open and they go out, 5 min | ordering | Pesachim 5:7; Pesachim 65a; Rambam KP 1:11 | `pesach-eve` |
| 16:27–16:53<br>dayhour 10.4 … dayhour 10.8 | `ep-washing`<br>The floor of the court is washed | `azarah` | 6 kohen | **16:28** (+1) the outlet of the channel is stopped, 1 min<br>**16:29** (+2) the water spreads over the floor, 8 min<br>**16:41** (+14) it is opened and runs off, 4 min | ordering | Pesachim 5:8; Pesachim 64a; Pesachim 65b; Rambam KP 1:15–16 | `pesach-eve` |

Ordinary events that do not run: `evening-altar`, `scouring`, `late-turning`, `kayitz-hamizbeach`.

Brought in: `friday-last-fats` 16:56.

Ordinary events with another time or text: `sanhedrin` 06:50–12:37, `private-offerings` 06:50–11:58, `altar-blood` 06:51–12:01, `seals-sale` 06:52–11:58, `private-flaying` 06:54–12:31, `bird-offerings` 06:54–12:31, `meal-offerings` 06:59–12:31, `nikanor-purifications` 06:59–11:58, `altar-limbs` 07:04–12:31, `tenufah` 07:09–12:31, `kodashim-meal` 08:21–13:00, `afternoon-call` 12:40–12:47, `afternoon-lottery` 12:57–13:10, `maamad-afternoon` 13:10–14:34, `tamid-afternoon` 13:17–13:26, `afternoon-flaying` 13:26–13:49, `ketoret-afternoon` 13:49–13:59, `menorah-lighting` 13:59–14:09, `afternoon-limbs` 14:09–14:17, `afternoon-song` 14:17–14:34, `seals` 16:27–16:53, `kodashim-meal-night` 17:00–23:38.

### `pesach` — 15 Nisan 5787, shown on 2027-04-22 (weekday)

Tags: `pesach`, `yom-tov`, `regel`. Checked also on 2029-03-31 (shabbat).

| Time | Event | Where | Who | Visible action: begins (minutes after the start), lasts | Confidence | Sources | choreo |
|---|---|---|---|---|---|---|---|
| 01:33–03:37<br>01:33 … alot−10 | `fest-court-fills`<br>The court fills with people before the cock crows | `ezrat-yisrael` | 60 israelite, 20 woman | **01:33** (+0.3) the first people come through the Nikanor gate; the stream goes on until the court is full, 60 min | ordering | Yoma 1:8; Yoma 20b; Yoma 21a; Avot 5:5; Rambam TuM 2:11 | `festival-common` |
| 06:49–06:59<br>sunrise+106 … sunrise+116 | `fest-hallel`<br>Hallel, with the flute before the altar | `ezrat-kohanim` | 12 levi, 2 levi, 60 israelite | **06:50** (+0.5) the flute begins and the choir stands to sing, 9 min | reconstruction | Arachin 2:3; Arachin 2:6; Rosh Hashana 4:7; Sukkah 3:9; Rambam KhM 3:6 | `festival-common` |
| 07:01–07:19<br>sunrise+118 … sunrise+136 | `fest-musaf-slaughter`<br>The festival's musaf: the animals are slaughtered in the north | `slaughter-zone` | 3 kohen, 3 kohen, 11 kohen | **07:03** (+1.6) the first bull is slaughtered at the ring, then one animal after another, 13 min<br>**07:04** (+3) the blood is thrown at the corners, 11 min | ordering | Bamidbar 28:16–25; Rambam TuM 7:1–3; Zevachim 5:4; Sukkah 5:7; Rambam KhM 4:4 | `festival-musaf` |
| 07:03–07:45<br>sunrise+120 … sunrise+162 | `fest-musaf-flaying`<br>The festival's offerings are flayed and cut | `slaughter-zone` | 14 kohen | **07:07** (+4) the hides come off, on the ground and at the hooks, 20 min | reconstruction | Middot 3:5; Tamid 3:5; Sukkah 5:7; Rambam KhM 4:4 | `festival-musaf` |
| 07:13–07:51<br>sunrise+130 … sunrise+168 | `fest-musaf-limbs`<br>The festival's limbs on the ramp and on the fire | `kevesh` | 48 kohen, 11 kohen, 56 kohen | **07:15** (+2.2) the first file lays the limbs of a lamb on the ramp, then takes them up; the others follow, the bulls last, 28 min | reconstruction | Yoma 2:5–7; Shekalim 8:8; Rambam TuM 6:3; Rambam TuM 7:2 | `festival-musaf` |
| 07:14–07:24<br>sunrise+131 … sunrise+141 | `fest-musaf-goat`<br>The festival's goat: its blood on the four horns | `mizbeach` | 3 kohen | **07:17** (+2.8) the kohen on the ledge puts the blood on the four horns, 3 min | reconstruction | Zevachim 5:3; Rambam MK 5:7; Rambam TuM 7:2–3 | `festival-musaf` |
| 07:51–08:03<br>sunrise+168 … sunrise+180 | `fest-musaf-song`<br>The song of the musaf, with nine more blasts | `ezrat-kohanim` | 12 levi, 4 levi_boy, 3 kohen, 60 israelite | **07:52** (+0.5) the first three blasts, then the song, 11 min | ordering | Sukkah 5:5; Tamid 7:3; Arachin 2:6; Rambam TuM 6:5–9 | `libation-song` |
| 10:32–10:58<br>dayhour 5 … dayhour 5.4 | `fest-table-shown`<br>The golden table is shown to the pilgrims | `ulam` | 4 kohen, 40 israelite | **10:33** (+1) the table is carried out to the opening of the Ulam and lifted, 4 min<br>**10:37** (+5) it is held up before the people, then carried back, 8 min | reconstruction | Chagigah 26b; Chagigah 3:7–8; I Shmuel 21:7 | `festival-common` |
| 20:05–20:20<br>tzeit+75 … tzeit+90 | `omer-brought`<br>The barley of the omer is brought in, in the night | `ezrat-kohanim` | 3 israelite, 4 kohen, 10 israelite | **20:06** (+1) three men with baskets come in through the Nikanor gate, 4 min<br>**20:11** (+6) the barley is poured out before the kohanim, 3 min | ordering | Menachot 10:1–4; Rambam TuM 7:6–11 | `omer` |
| 20:20–21:20<br>tzeit+90 … tzeit+150 | `omer-prepared`<br>Parched, ground, and sifted through thirteen sieves | `ezrat-kohanim` | 6 kohen | **20:21** (+1) the beating with reeds, 10 min<br>**20:32** (+12) the parching over fire, 12 min<br>**20:45** (+25) spread out in the wind, 10 min<br>**20:56** (+36) grinding and sifting, 22 min | ordering | Menachot 10:4; Menachot 66a–b; Rambam TuM 7:12 | `omer` |

Ordinary events that do not run: `night-turning`, `sanhedrin`, `kayitz-hamizbeach`, `wood-chamber`, `nazirites`, `metzora`, `parvah`, `bird-offerings`, `meal-offerings`, `nikanor-purifications`, `notar-burning`, `seals-sale`, `seals`.

Brought in: `court-in-chel` 06:53.

Ordinary events with another time or text: `dawn-immersion` 00:03–00:26, `memuneh-knock` 00:28–00:30, `first-lottery` 00:30–00:35, `torch-inspection` 00:35–00:48, `muchni` 00:48–00:51, `terumat-hadeshen` 00:51–00:59, `clearing-altar` 00:59–01:04, `tapuach` 01:04–01:12, `great-pile` 01:12–01:19, `second-pile` 01:19–01:28, `gates-opened` 01:30–01:33, `gates-blasts` 01:31–01:33, `private-offerings` 08:07–14:09, `altar-blood` 08:08–14:12, `private-flaying` 08:11–14:16, `altar-limbs` 08:21–14:16, `tenufah` 08:26–14:16, `fats-burning` 18:13–00:59, `moked-night` 18:55–00:28.

### `omer` — 16 Nisan 5788, shown on 2028-04-12 (weekday)

Tags: `omer`, `chol-hamoed-pesach`, `chol-hamoed`, `regel`. Checked also on 2027-04-23 (friday).

| Time | Event | Where | Who | Visible action: begins (minutes after the start), lasts | Confidence | Sources | choreo |
|---|---|---|---|---|---|---|---|
| 01:33–03:49<br>01:33 … alot−10 | `fest-court-fills`<br>The court fills with people before the cock crows | `ezrat-yisrael` | 60 israelite, 20 woman | **01:33** (+0.3) the first people come through the Nikanor gate; the stream goes on until the court is full, 60 min | ordering | Yoma 1:8; Yoma 20b; Yoma 21a; Avot 5:5; Rambam TuM 2:11 | `festival-common` |
| 07:01–07:19<br>sunrise+107 … sunrise+125 | `fest-musaf-slaughter`<br>The festival's musaf: the animals are slaughtered in the north | `slaughter-zone` | 3 kohen, 3 kohen, 11 kohen | **07:02** (+1.6) the first bull is slaughtered at the ring, then one animal after another, 13 min<br>**07:04** (+3) the blood is thrown at the corners, 11 min | ordering | Bamidbar 28:16–25; Rambam TuM 7:1–3; Zevachim 5:4; Sukkah 5:7; Rambam KhM 4:4 | `festival-musaf` |
| 07:03–07:45<br>sunrise+109 … sunrise+151 | `fest-musaf-flaying`<br>The festival's offerings are flayed and cut | `slaughter-zone` | 14 kohen | **07:07** (+4) the hides come off, on the ground and at the hooks, 20 min | reconstruction | Middot 3:5; Tamid 3:5; Sukkah 5:7; Rambam KhM 4:4 | `festival-musaf` |
| 07:13–07:51<br>sunrise+119 … sunrise+157 | `fest-musaf-limbs`<br>The festival's limbs on the ramp and on the fire | `kevesh` | 48 kohen, 11 kohen, 56 kohen | **07:15** (+2.2) the first file lays the limbs of a lamb on the ramp, then takes them up; the others follow, the bulls last, 28 min | reconstruction | Yoma 2:5–7; Shekalim 8:8; Rambam TuM 6:3; Rambam TuM 7:2 | `festival-musaf` |
| 07:14–07:24<br>sunrise+120 … sunrise+130 | `fest-musaf-goat`<br>The festival's goat: its blood on the four horns | `mizbeach` | 3 kohen | **07:16** (+2.8) the kohen on the ledge puts the blood on the four horns, 3 min | reconstruction | Zevachim 5:3; Rambam MK 5:7; Rambam TuM 7:2–3 | `festival-musaf` |
| 07:51–08:03<br>sunrise+157 … sunrise+169 | `fest-musaf-song`<br>The song of the musaf, with nine more blasts | `ezrat-kohanim` | 12 levi, 4 levi_boy, 3 kohen, 60 israelite | **07:51** (+0.5) the first three blasts, then the song, 11 min | ordering | Sukkah 5:5; Tamid 7:3; Arachin 2:6; Rambam TuM 6:5–9 | `libation-song` |
| 08:05–08:19<br>sunrise+171 … sunrise+185 | `omer-waving`<br>The omer is waved before God | `ezrat-kohanim` | 1 kohen, 3 kohen, 30 israelite | **08:06** (+1) oil and frankincense are put on the flour, 5 min<br>**08:12** (+7) the waving: out and back, up and down, 2 min | ordering | Vayikra 23:9–14; Menachot 10:4; Menachot 62a; Rambam TuM 7:3–4; Rambam TuM 7:12 | `omer` |
| 08:19–08:37<br>sunrise+185 … sunrise+203 | `omer-handful`<br>The handful on the fire, and the new grain is permitted | `mizbeach` | 2 kohen, 10 kohen | **08:20** (+1) he goes to the south-west corner and takes the handful, 3 min<br>**08:24** (+5) the handful on the fire, 1 min<br>**08:27** (+8) the kohanim eat what is left, 9 min | ordering | Menachot 10:4–5; Rambam TuM 7:12 | `omer` |

Ordinary events that do not run: none.

Ordinary events with another time or text: `night-turning` 00:00–00:59, `dawn-immersion` 00:03–00:26, `memuneh-knock` 00:28–00:30, `first-lottery` 00:30–00:35, `torch-inspection` 00:35–00:48, `muchni` 00:48–00:51, `terumat-hadeshen` 00:51–00:59, `clearing-altar` 00:59–01:04, `tapuach` 01:04–01:12, `great-pile` 01:12–01:19, `second-pile` 01:19–01:28, `gates-opened` 01:30–01:33, `gates-blasts` 01:31–01:33, `seals-sale` 08:18–14:08, `private-offerings` 08:23–14:08, `notar-burning` 08:23–08:53, `altar-blood` 08:24–14:11, `private-flaying` 08:27–14:14, `bird-offerings` 08:27–14:14, `meal-offerings` 08:32–14:14, `nikanor-purifications` 08:32–14:08, `altar-limbs` 08:37–14:14, `tenufah` 08:42–14:14, `fats-burning` 18:06–00:59, `moked-night` 18:48–00:28.

### `chol-hamoed-pesach` — 18 Nisan 5787, shown on 2027-04-25 (weekday)

Tags: `chol-hamoed-pesach`, `chol-hamoed`, `regel`. Checked also on 2027-04-24 (shabbat), 2028-04-14 (friday).

| Time | Event | Where | Who | Visible action: begins (minutes after the start), lasts | Confidence | Sources | choreo |
|---|---|---|---|---|---|---|---|
| 01:33–03:33<br>01:33 … alot−10 | `fest-court-fills`<br>The court fills with people before the cock crows | `ezrat-yisrael` | 60 israelite, 20 woman | **01:33** (+0.3) the first people come through the Nikanor gate; the stream goes on until the court is full, 60 min | ordering | Yoma 1:8; Yoma 20b; Yoma 21a; Avot 5:5; Rambam TuM 2:11 | `festival-common` |
| 06:47–07:05<br>sunrise+107 … sunrise+125 | `fest-musaf-slaughter`<br>The festival's musaf: the animals are slaughtered in the north | `slaughter-zone` | 3 kohen, 3 kohen, 11 kohen | **06:49** (+1.6) the first bull is slaughtered at the ring, then one animal after another, 13 min<br>**06:50** (+3) the blood is thrown at the corners, 11 min | ordering | Bamidbar 28:16–25; Rambam TuM 7:1–3; Zevachim 5:4; Sukkah 5:7; Rambam KhM 4:4 | `festival-musaf` |
| 06:49–07:31<br>sunrise+109 … sunrise+151 | `fest-musaf-flaying`<br>The festival's offerings are flayed and cut | `slaughter-zone` | 14 kohen | **06:53** (+4) the hides come off, on the ground and at the hooks, 20 min | reconstruction | Middot 3:5; Tamid 3:5; Sukkah 5:7; Rambam KhM 4:4 | `festival-musaf` |
| 06:59–07:37<br>sunrise+119 … sunrise+157 | `fest-musaf-limbs`<br>The festival's limbs on the ramp and on the fire | `kevesh` | 48 kohen, 11 kohen, 56 kohen | **07:01** (+2.2) the first file lays the limbs of a lamb on the ramp, then takes them up; the others follow, the bulls last, 28 min | reconstruction | Yoma 2:5–7; Shekalim 8:8; Rambam TuM 6:3; Rambam TuM 7:2 | `festival-musaf` |
| 07:00–07:10<br>sunrise+120 … sunrise+130 | `fest-musaf-goat`<br>The festival's goat: its blood on the four horns | `mizbeach` | 3 kohen | **07:03** (+2.8) the kohen on the ledge puts the blood on the four horns, 3 min | reconstruction | Zevachim 5:3; Rambam MK 5:7; Rambam TuM 7:2–3 | `festival-musaf` |
| 07:37–07:49<br>sunrise+157 … sunrise+169 | `fest-musaf-song`<br>The song of the musaf, with nine more blasts | `ezrat-kohanim` | 12 levi, 4 levi_boy, 3 kohen, 60 israelite | **07:37** (+0.5) the first three blasts, then the song, 11 min | ordering | Sukkah 5:5; Tamid 7:3; Arachin 2:6; Rambam TuM 6:5–9 | `libation-song` |

Ordinary events that do not run: none.

Ordinary events with another time or text: `night-turning` 00:00–00:59, `dawn-immersion` 00:03–00:26, `memuneh-knock` 00:28–00:30, `first-lottery` 00:30–00:35, `torch-inspection` 00:35–00:48, `muchni` 00:48–00:51, `terumat-hadeshen` 00:51–00:59, `clearing-altar` 00:59–01:04, `tapuach` 01:04–01:12, `great-pile` 01:12–01:19, `second-pile` 01:19–01:28, `gates-opened` 01:30–01:33, `gates-blasts` 01:31–01:33, `private-offerings` 07:53–14:10, `notar-burning` 07:53–08:23, `altar-blood` 07:54–14:13, `private-flaying` 07:57–14:16, `bird-offerings` 07:57–14:16, `meal-offerings` 08:02–14:16, `nikanor-purifications` 08:02–14:10, `seals-sale` 08:04–14:10, `altar-limbs` 08:07–14:16, `tenufah` 08:12–14:16, `fats-burning` 18:15–00:59, `moked-night` 18:58–00:28.

### `pesach-last` — 21 Nisan 5787, shown on 2027-04-28 (weekday)

Tags: `pesach-last`, `yom-tov`, `regel`. Checked also on 2029-04-06 (friday).

| Time | Event | Where | Who | Visible action: begins (minutes after the start), lasts | Confidence | Sources | choreo |
|---|---|---|---|---|---|---|---|
| 01:33–03:29<br>01:33 … alot−10 | `fest-court-fills`<br>The court fills with people before the cock crows | `ezrat-yisrael` | 60 israelite, 20 woman | **01:33** (+0.3) the first people come through the Nikanor gate; the stream goes on until the court is full, 60 min | ordering | Yoma 1:8; Yoma 20b; Yoma 21a; Avot 5:5; Rambam TuM 2:11 | `festival-common` |
| 06:44–07:02<br>sunrise+107 … sunrise+125 | `fest-musaf-slaughter`<br>The festival's musaf: the animals are slaughtered in the north | `slaughter-zone` | 3 kohen, 3 kohen, 11 kohen | **06:45** (+1.6) the first bull is slaughtered at the ring, then one animal after another, 13 min<br>**06:47** (+3) the blood is thrown at the corners, 11 min | ordering | Bamidbar 28:16–25; Rambam TuM 7:1–3; Zevachim 5:4; Sukkah 5:7; Rambam KhM 4:4 | `festival-musaf` |
| 06:46–07:28<br>sunrise+109 … sunrise+151 | `fest-musaf-flaying`<br>The festival's offerings are flayed and cut | `slaughter-zone` | 14 kohen | **06:50** (+4) the hides come off, on the ground and at the hooks, 20 min | reconstruction | Middot 3:5; Tamid 3:5; Sukkah 5:7; Rambam KhM 4:4 | `festival-musaf` |
| 06:56–07:34<br>sunrise+119 … sunrise+157 | `fest-musaf-limbs`<br>The festival's limbs on the ramp and on the fire | `kevesh` | 48 kohen, 11 kohen, 56 kohen | **06:58** (+2.2) the first file lays the limbs of a lamb on the ramp, then takes them up; the others follow, the bulls last, 28 min | reconstruction | Yoma 2:5–7; Shekalim 8:8; Rambam TuM 6:3; Rambam TuM 7:2 | `festival-musaf` |
| 06:57–07:07<br>sunrise+120 … sunrise+130 | `fest-musaf-goat`<br>The festival's goat: its blood on the four horns | `mizbeach` | 3 kohen | **07:00** (+2.8) the kohen on the ledge puts the blood on the four horns, 3 min | reconstruction | Zevachim 5:3; Rambam MK 5:7; Rambam TuM 7:2–3 | `festival-musaf` |
| 07:34–07:46<br>sunrise+157 … sunrise+169 | `fest-musaf-song`<br>The song of the musaf, with nine more blasts | `ezrat-kohanim` | 12 levi, 4 levi_boy, 3 kohen, 60 israelite | **07:34** (+0.5) the first three blasts, then the song, 11 min | ordering | Sukkah 5:5; Tamid 7:3; Arachin 2:6; Rambam TuM 6:5–9 | `libation-song` |
| 10:30–10:57<br>dayhour 5 … dayhour 5.4 | `fest-table-shown`<br>The golden table is shown to the pilgrims | `ulam` | 4 kohen, 40 israelite | **10:31** (+1) the table is carried out to the opening of the Ulam and lifted, 4 min<br>**10:35** (+5) it is held up before the people, then carried back, 8 min | reconstruction | Chagigah 26b; Chagigah 3:7–8; I Shmuel 21:7 | `festival-common` |

Ordinary events that do not run: `night-turning`, `sanhedrin`, `kayitz-hamizbeach`, `wood-chamber`, `nazirites`, `metzora`, `parvah`, `bird-offerings`, `meal-offerings`, `nikanor-purifications`, `notar-burning`, `seals-sale`, `seals`.

Brought in: `court-in-chel` 06:47.

Ordinary events with another time or text: `dawn-immersion` 00:03–00:26, `memuneh-knock` 00:28–00:30, `first-lottery` 00:30–00:35, `torch-inspection` 00:35–00:48, `muchni` 00:48–00:51, `terumat-hadeshen` 00:51–00:59, `clearing-altar` 00:59–01:04, `tapuach` 01:04–01:12, `great-pile` 01:12–01:19, `second-pile` 01:19–01:28, `gates-opened` 01:30–01:33, `gates-blasts` 01:31–01:33, `private-offerings` 07:50–14:10, `altar-blood` 07:51–14:13, `private-flaying` 07:54–14:17, `altar-limbs` 08:04–14:17, `tenufah` 08:09–14:17, `fats-burning` 18:17–00:59, `moked-night` 19:00–00:28.

### `shavuot` — 6 Sivan 5788, shown on 2028-05-31 (weekday)

Tags: `shavuot`, `yom-tov`, `regel`. Checked also on 2027-06-11 (friday).

| Time | Event | Where | Who | Visible action: begins (minutes after the start), lasts | Confidence | Sources | choreo |
|---|---|---|---|---|---|---|---|
| 01:33–02:59<br>01:33 … alot−10 | `fest-court-fills`<br>The court fills with people before the cock crows | `ezrat-yisrael` | 60 israelite, 20 woman | **01:33** (+0.3) the first people come through the Nikanor gate; the stream goes on until the court is full, 60 min | ordering | Yoma 1:8; Yoma 20b; Yoma 21a; Avot 5:5; Rambam TuM 2:11 | `festival-common` |
| 06:21–06:31<br>sunrise+106 … sunrise+116 | `fest-hallel`<br>Hallel, with the flute before the altar | `ezrat-kohanim` | 12 levi, 2 levi, 60 israelite | **06:21** (+0.5) the flute begins and the choir stands to sing, 9 min | reconstruction | Arachin 2:3; Arachin 2:6; Rosh Hashana 4:7; Sukkah 3:9; Rambam KhM 3:6 | `festival-common` |
| 06:33–06:51<br>sunrise+118 … sunrise+136 | `fest-musaf-slaughter`<br>The festival's musaf: the animals are slaughtered in the north | `slaughter-zone` | 3 kohen, 3 kohen, 11 kohen | **06:34** (+1.6) the first bull is slaughtered at the ring, then one animal after another, 13 min<br>**06:36** (+3) the blood is thrown at the corners, 11 min | ordering | Bamidbar 28:26–31; Rambam TuM 8:1; Zevachim 5:4; Sukkah 5:7; Rambam KhM 4:4 | `festival-musaf` |
| 06:35–07:17<br>sunrise+120 … sunrise+162 | `fest-musaf-flaying`<br>The festival's offerings are flayed and cut | `slaughter-zone` | 14 kohen | **06:39** (+4) the hides come off, on the ground and at the hooks, 20 min | reconstruction | Middot 3:5; Tamid 3:5; Sukkah 5:7; Rambam KhM 4:4 | `festival-musaf` |
| 06:45–07:23<br>sunrise+130 … sunrise+168 | `fest-musaf-limbs`<br>The festival's limbs on the ramp and on the fire | `kevesh` | 48 kohen, 11 kohen, 56 kohen | **06:47** (+2.2) the first file lays the limbs of a lamb on the ramp, then takes them up; the others follow, the bulls last, 28 min | reconstruction | Yoma 2:5–7; Shekalim 8:8; Rambam TuM 6:3; Rambam TuM 7:2 | `festival-musaf` |
| 06:46–06:56<br>sunrise+131 … sunrise+141 | `fest-musaf-goat`<br>The festival's goat: its blood on the four horns | `mizbeach` | 3 kohen | **06:48** (+2.8) the kohen on the ledge puts the blood on the four horns, 3 min | reconstruction | Zevachim 5:3; Rambam MK 5:7; Rambam TuM 7:2–3 | `festival-musaf` |
| 07:23–07:35<br>sunrise+168 … sunrise+180 | `fest-musaf-song`<br>The song of the musaf, with nine more blasts | `ezrat-kohanim` | 12 levi, 4 levi_boy, 3 kohen, 60 israelite | **07:23** (+0.5) the first three blasts, then the song, 11 min | ordering | Sukkah 5:5; Tamid 7:3; Arachin 2:6; Rambam TuM 6:5–9 | `libation-song` |
| 07:37–07:51<br>sunrise+182 … sunrise+196 | `shavuot-loaves`<br>The two loaves are waved with the two living lambs | `ezrat-kohanim` | 1 kohen, 3 kohen, 40 israelite | **07:38** (+1) the loaves and the two living lambs are brought, 3 min<br>**07:42** (+5) the waving with the living lambs, 2 min<br>**07:48** (+11) the second waving, with the breast and the thigh, 2 min | ordering | Vayikra 23:15–21; Menachot 5:6; Menachot 11:4; Menachot 11:9; Rambam TuM 8:1–11 | `shavuot` |
| 07:51–08:31<br>sunrise+196 … sunrise+236 | `shavuot-bread-animals`<br>The offerings that come with the bread | `slaughter-zone` | 9 kohen, 12 kohen | **07:52** (+1) the bull and the rams, then the lambs, 30 min | ordering | Vayikra 23:18–20; Zevachim 5:5; Rambam TuM 8:1–2 | `shavuot` |
| 08:35–08:51<br>sunrise+240 … sunrise+256 | `shavuot-loaves-divided`<br>The two loaves are shared out | `ezrat-kohanim` | 1 kohen_gadol, 20 kohen | **08:36** (+1) the High Priest takes his loaf, 2 min<br>**08:38** (+3) the second is broken and shared, 10 min | ordering | Rambam TuM 8:11; Sukkah 5:7 | `shavuot` |
| 10:27–10:55<br>dayhour 5 … dayhour 5.4 | `fest-table-shown`<br>The golden table is shown to the pilgrims | `ulam` | 4 kohen, 40 israelite | **10:28** (+1) the table is carried out to the opening of the Ulam and lifted, 4 min<br>**10:32** (+5) it is held up before the people, then carried back, 8 min | reconstruction | Chagigah 26b; Chagigah 3:7–8; I Shmuel 21:7 | `festival-common` |
| 11:02–11:44<br>dayhour 5.5 … dayhour 6.1 | `shavuot-bikkurim`<br>The first fruits come up, with a flute and an ox with gilded horns | `har-habayit` | 18 israelite, 6 woman, 3 child, 1 levi, 3 kohen | **11:03** (+1) the ox and the flute come across the Mount, 12 min<br>**11:16** (+14) the officers greet them, 2 min<br>**11:19** (+17) the baskets are lifted to the shoulders, and they go in, 10 min | reconstruction | Bikkurim 1:3; Bikkurim 3:2–4; Bikkurim 3:8; Rambam Bikkurim 4:16–17; Shemot 23:16 | `shavuot` |
| 11:44–12:26<br>dayhour 6.1 … dayhour 6.7 | `shavuot-bikkurim-court`<br>"My father was a wandering Aramean": the first fruits by the altar | `azarah` | 8 israelite, 3 kohen, 12 levi | **11:45** (+1) they come in and the Levites sing, 3 min<br>**11:49** (+5) the reading and the waving, one after another, 15 min<br>**12:06** (+22) the baskets set beside the altar, and they bow, 6 min | ordering | Bikkurim 3:4–7; Devarim 26:1–11; Rambam Bikkurim 3:10–12 | `shavuot` |

Ordinary events that do not run: `night-turning`, `sanhedrin`, `kayitz-hamizbeach`, `wood-chamber`, `nazirites`, `metzora`, `parvah`, `bird-offerings`, `meal-offerings`, `nikanor-purifications`, `notar-burning`, `seals-sale`, `seals`.

Brought in: `court-in-chel` 06:25.

Ordinary events with another time or text: `dawn-immersion` 00:03–00:26, `memuneh-knock` 00:28–00:30, `first-lottery` 00:30–00:35, `torch-inspection` 00:35–00:48, `muchni` 00:48–00:51, `terumat-hadeshen` 00:51–00:59, `clearing-altar` 00:59–01:04, `tapuach` 01:04–01:12, `great-pile` 01:12–01:19, `second-pile` 01:19–01:28, `gates-opened` 01:30–01:33, `gates-blasts` 01:31–01:33, `private-offerings` 08:53–14:19, `altar-blood` 08:54–14:22, `private-flaying` 08:57–14:26, `altar-limbs` 09:07–14:26, `tenufah` 09:12–14:26, `fats-burning` 18:39–00:59, `moked-night` 19:26–00:28.

### `rosh-hashana` — 1 Tishri 5789, shown on 2028-09-21 (weekday)

Tags: `rosh-hashana`, `yom-tov`. Checked also on 2027-10-02 (shabbat).

| Time | Event | Where | Who | Visible action: begins (minutes after the start), lasts | Confidence | Sources | choreo |
|---|---|---|---|---|---|---|---|
| 06:17–07:07<br>sunrise+50 … sunrise+100 | `rh-new-moon`<br>"It is sanctified!": the court proclaims the new month | `chel` | 71 sanhedrin, 2 israelite, 20 israelite | **06:18** (+1) the witnesses are questioned, 20 min<br>**06:57** (+40) "Sanctified!", and the people answer twice, 1 min | ordering | Rosh Hashana 2:5–7; Rosh Hashana 4:4; Sanhedrin 88b; Rambam Kiddush HaChodesh 2:8 | `rosh-hashana` |
| 08:05–08:21<br>sunrise+158 … sunrise+174 | `fest-musaf-slaughter`<br>The musaf of Rosh Hashana: a bull, a ram and seven lambs | `slaughter-zone` | 3 kohen, 3 kohen, 11 kohen | **08:06** (+1.6) the first bull is slaughtered at the ring, then one animal after another, 13 min<br>**08:08** (+3) the blood is thrown at the corners, 11 min | ordering | Bamidbar 29:1–6; Zevachim 10:1; Rambam TuM 9:1–2 | `festival-musaf` |
| 08:07–08:47<br>sunrise+160 … sunrise+200 | `fest-musaf-flaying`<br>The festival's offerings are flayed and cut | `slaughter-zone` | 14 kohen | **08:11** (+4) the hides come off, on the ground and at the hooks, 20 min | reconstruction | Middot 3:5; Tamid 3:5; Sukkah 5:7; Rambam KhM 4:4 | `festival-musaf` |
| 08:17–08:27<br>sunrise+170 … sunrise+180 | `fest-musaf-goat`<br>The festival's goat: its blood on the four horns | `mizbeach` | 3 kohen | **08:20** (+2.8) the kohen on the ledge puts the blood on the four horns, 3 min | reconstruction | Zevachim 5:3; Rambam MK 5:7; Rambam TuM 7:2–3 | `festival-musaf` |
| 08:17–08:53<br>sunrise+170 … sunrise+206 | `fest-musaf-limbs`<br>The festival's limbs on the ramp and on the fire | `kevesh` | 48 kohen, 11 kohen, 56 kohen | **08:19** (+2.2) the first file lays the limbs of a lamb on the ramp, then takes them up; the others follow, the bulls last, 28 min | reconstruction | Yoma 2:5–7; Shekalim 8:8; Rambam TuM 6:3; Rambam TuM 7:2 | `festival-musaf` |
| 08:55–09:07<br>sunrise+208 … sunrise+220 | `fest-musaf-song`<br>The song of Rosh Hashana: "Blow the shofar at the new moon" | `ezrat-kohanim` | 12 levi, 4 levi_boy, 3 kohen, 60 israelite | **08:55** (+0.5) the first three blasts, then the song, 11 min | ordering | Rosh Hashana 30b; Sukkah 5:5; Sukkah 55a; Rambam TuM 6:9; Tehillim 81:4 | `libation-song` |
| 09:09–09:23<br>sunrise+222 … sunrise+236 | `rh-shofar`<br>The shofar, between two silver trumpets | `fifteen-steps` | 1 kohen, 2 kohen, 50 israelite, 20 woman | **09:10** (+0.7) the first blasts of the shofar between the trumpets, 0.25 min<br>**09:13** (+4) the second, 0.25 min<br>**09:16** (+7.5) the third, 0.25 min | reconstruction | Rosh Hashana 3:3–5; Rosh Hashana 4:1; Rosh Hashana 27a; Tehillim 98:6; Rosh Hashana 4:9; Rambam Shofar 1:1–2 | `rosh-hashana` |

Ordinary events that do not run: `night-turning`, `sanhedrin`, `private-offerings`, `kayitz-hamizbeach`, `wood-chamber`, `nazirites`, `metzora`, `parvah`, `private-flaying`, `altar-blood`, `altar-limbs`, `bird-offerings`, `meal-offerings`, `tenufah`, `nikanor-purifications`, `notar-burning`, `seals-sale`, `seals`.

Brought in: `rc-musaf-slaughter` 07:13, `rc-musaf-flaying` 07:15, `court-in-chel` 07:17, `rc-musaf-limbs` 07:25, `rc-goat-chatat` 07:26, `shabbat-altar-day` 09:08.

Ordinary events with another time or text: `kodashim-meal` 09:08–13:52, `afternoon-song` 15:14–15:32.

### `erev-yom-kippur` — 9 Tishri 5788, shown on 2027-10-10 (weekday)

Tags: `erev-yom-kippur`, `eve-of-holy-day`. Checked also on 2028-09-29 (friday).

| Time | Event | Where | Who | Visible action: begins (minutes after the start), lasts | Confidence | Sources | choreo |
|---|---|---|---|---|---|---|---|
| 07:34–08:32<br>dayhour 2 … dayhour 3 | `yk-animals-pass`<br>Bulls, rams and lambs pass before the High Priest | `har-habayit` | 1 kohen_gadol, 2 elder, 6 kohen | **07:35** (+1) the bulls, the rams and the lambs are led past him, 53 min | ordering | Yoma 1:1–3; Yoma 18a; Rambam AYK 1:3–5 | `yom-kippur` |
| 15:58–16:13<br>sunset−75 … sunset−60 | `yk-oath`<br>The oath in the upper room: he weeps and they weep | `beit-avtinas` | 1 kohen_gadol, 5 elder | **15:59** (+1) the elders speak and he swears, 6 min<br>**16:06** (+8) he turns aside and weeps, and they too, 4 min | ordering | Yoma 1:5; Yoma 19b; Rambam AYK 1:7 | `yom-kippur` |
| 17:13–00:00<br>sunset … 23:59:59 | `yk-vigil`<br>The High Priest does not sleep this night | `etz-parhedrin` | 1 kohen_gadol_white, 3 elder, 4 kohen | **17:53** (+40) the reading before him, 60 min | ordering | Yoma 1:1; Yoma 1:4; Yoma 1:6–7; Yoma 19b; Tehillim 127:1; Rambam AYK 1:8 | `yom-kippur` |

Ordinary events that do not run: `evening-altar`, `kodashim-meal-night`, `scouring`, `late-turning`.

Brought in: `friday-last-fats` 15:15.

### `yom-kippur` — 10 Tishri 5788, shown on 2027-10-11 (weekday)

Tags: `yom-kippur`. Checked also on 2028-09-30 (shabbat).

| Time | Event | Where | Who | Visible action: begins (minutes after the start), lasts | Confidence | Sources | choreo |
|---|---|---|---|---|---|---|---|
| 00:00–04:31<br>00:00 … alot+4 | `yk-vigil-late`<br>Young kohanim snap their fingers to keep him awake | `etz-parhedrin` | 1 kohen_gadol_white, 3 elder, 4 kohen | **00:04** (+4) the snapping of fingers, and he stands on the cold floor (again every half hour), 1 min | ordering | Yoma 1:1; Yoma 1:4; Yoma 1:6–7; Yoma 19b; Tehillim 127:1; Rambam AYK 1:8 | `yom-kippur` |
| 01:33–04:17<br>01:33 … alot−10 | `fest-court-fills`<br>The court fills with people before the cock crows | `ezrat-yisrael` | 60 israelite, 20 woman | **01:33** (+0.3) the first people come through the Nikanor gate; the stream goes on until the court is full, 60 min | ordering | Yoma 1:8; Yoma 20b; Yoma 21a; Avot 5:5; Rambam TuM 2:11 | `festival-common` |
| 04:41–04:53<br>alot+14 … alot+26 | `yk-immersion-1`<br>The first immersion, behind a sheet of fine linen | `beit-avtinas` | 1 kohen_gadol, 4 kohen | **04:42** (+1) the sheet is spread, 1 min<br>**04:43** (+1.8) he goes up behind it, down into the water and comes up, 4.8 min<br>**04:48** (+6.6) he comes out in the golden garments and washes his hands and feet, 2 min | ordering | Yoma 3:2–4; Yoma 4:5; Yoma 31a; Rambam AYK 2:2–3 | `yom-kippur` |
| 05:38–05:47<br>sunrise−1 … sunrise+8 | `yk-tamid`<br>The High Priest himself offers the morning lamb | `slaughter-zone` | 1 kohen_gadol, 1 segan, 3 kohen | **05:42** (+3.6) the first cut, 0.3 min<br>**05:43** (+4.5) the blood thrown at the two corners, 1.2 min | ordering | Yoma 3:4; Yoma 7:5; Rambam AYK 1:2; Rambam AYK 4:1 | `yom-kippur` |
| 05:39–17:08<br>sunrise … sunset−4 | `yk-people`<br>All day the people stand in the court | `ezrat-yisrael` | 60 israelite, 20 kohen | **05:40** (+1) the people standing in the court, 60 min | ordering | Yoma 1:8; Yoma 5:1; Yoma 6:2; Yoma 21a; Yoma 39b; Avot 5:5; Rambam AYK 4:2 | `yom-kippur` |
| 05:47–05:59<br>sunrise+8 … sunrise+20 | `yk-incense-morning`<br>He goes in to burn the morning incense and tend the lamps | `heichal` | 1 kohen_gadol | **05:48** (+0.6) he goes in and clears the ashes of the golden altar, 1.8 min<br>**05:50** (+2.4) he tends the lamps, 1.9 min<br>**05:53** (+5.8) the coals, 0.6 min<br>**05:55** (+8) the incense on the golden altar, 2 min | ordering | Yoma 3:4; Shemot 28:35; Rambam AYK 4:1 | `yom-kippur` |
| 06:07–06:23<br>sunrise+28 … sunrise+44 | `yk-tamid-altar`<br>The limbs and the flour cakes on the altar | `kevesh` | 1 kohen_gadol, 1 segan, 4 kohen | **06:12** (+5) he goes up the middle of the ramp, 1.5 min<br>**06:16** (+8.6) he throws the parts on the fire one after another, 6 min | ordering | Yoma 3:4; Yoma 4:5–6; Rambam AYK 2:5; Rambam AYK 4:1 | `yom-kippur` |
| 06:43–07:29<br>sunrise+63.5 … sunrise+110 | `yk-musaf`<br>The bull and the seven lambs of the day's musaf | `slaughter-zone` | 1 kohen_gadol, 6 kohen | **06:44** (+1.2) the bull, 2 min<br>**06:46** (+3.6) the seven lambs, one after another, 15.5 min<br>**07:03** (+20) the parts thrown on the fire, and the wine, 25 min | ordering | Bamidbar 29:7–11; Yoma 7:3; Rambam AYK 1:1; Rambam AYK 4:1–2 | `yom-kippur` |
| 07:29–07:39<br>sunrise+110 … sunrise+120 | `yk-immersion-2`<br>From gold to white: the second immersion | `parvah` | 1 kohen_gadol_white, 4 kohen | **07:30** (+1) the sheet is spread on the roof, 1.5 min<br>**07:36** (+7) he comes out in white, 2 min | ordering | Yoma 3:3; Yoma 3:6–7; Rosh Hashana 26a; Rambam AYK 2:3 | `yom-kippur` |
| 07:41–07:47<br>sunrise+122 … sunrise+128 | `yk-confession-1`<br>He lays his hands on his bull and confesses | `bein-haulam-lamizbeach` | 1 kohen_gadol_white, 1 segan, 3 kohen, 50 israelite | **07:42** (+1) his hands on the bull and the confession, 3 min<br>**07:44** (+2.5) the people fall on their faces, 1 min | ordering | Yoma 3:8; Yoma 6:2; Yoma 39b; Rambam AYK 2:6–7; Rambam AYK 4:1 | `yom-kippur` |
| 07:48–07:57<br>sunrise+129 … sunrise+138 | `yk-lots`<br>Two lots, two goats | `ezrat-kohanim` | 1 kohen_gadol_white, 1 segan, 1 kohen, 2 kohen, 40 israelite | **07:49** (+1) he shakes the box and lifts both lots, 1 min<br>**07:50** (+2) he sets them on the two goats, 1 min<br>**07:52** (+3.6) the red wool is tied, 1.2 min | ordering | Vayikra 16:7–8; Yoma 3:9; Yoma 4:1–2; Yoma 39a; Rambam AYK 3:1–4 | `yom-kippur` |
| 07:58–08:05<br>sunrise+139 … sunrise+146 | `yk-confession-2`<br>The second confession, for all the sons of Aharon | `bein-haulam-lamizbeach` | 1 kohen_gadol_white, 1 segan, 3 kohen, 50 israelite | **07:59** (+1) the second confession, 3 min<br>**08:01** (+2.5) the people fall on their faces, 1 min<br>**08:03** (+5) the bull is slaughtered, 1 min | ordering | Yoma 4:2–3; Rambam AYK 4:1 | `yom-kippur` |
| 08:05–08:10<br>sunrise+146 … sunrise+151 | `yk-coals`<br>A golden pan of coals from the altar | `mizbeach` | 1 kohen_gadol_white, 2 kohen | **08:06** (+0.3) he takes coals from the altar with the golden pan, 0.4 min<br>**08:08** (+2.5) the two handfuls of incense, at the top of the steps, 1 min | ordering | Vayikra 16:12; Yoma 4:3–5; Yoma 5:1; Yoma 47b; Rambam AYK 2:5; Rambam AYK 4:1 | `yom-kippur` |
| 08:10–08:19<br>sunrise+151 … sunrise+160 | `yk-incense-inside`<br>Into the Holy of Holies with the incense | `kodesh-hakodashim` | 1 kohen_gadol_white | **08:11** (+0.5) he comes in between the curtains, 1 min<br>**08:12** (+2) the incense is heaped on the coals, 0.5 min<br>**08:13** (+2.3) the room fills with smoke, 3.3 min<br>**08:16** (+5.6) he goes out backwards, 0.4 min | ordering | Vayikra 16:12–17; Yoma 5:1–3; Yoma 53a–b; Rambam AYK 4:1 | `yom-kippur` |
| 08:19–08:23<br>sunrise+160 … sunrise+164 | `yk-bull-blood`<br>"One, one and one, one and two": the bull's blood | `kodesh-hakodashim` | 1 kohen_gadol_white | **08:20** (+0.9) one, and seven, 0.5 min | ordering | Vayikra 16:14; Yoma 5:3; Rambam AYK 3:5; Rambam AYK 4:1 | `yom-kippur` |
| 08:23–08:26<br>sunrise+164 … sunrise+167 | `yk-goat-slaughter`<br>The goat for the Lord | `slaughter-zone` | 1 kohen_gadol_white, 2 kohen | **08:24** (+1) the goat is slaughtered, 1 min | ordering | Vayikra 16:15; Yoma 5:4; Shevuot 1:2; Rambam AYK 4:1 | `yom-kippur` |
| 08:26–08:38<br>sunrise+167 … sunrise+179 | `yk-blood-inside`<br>The curtain and the golden altar | `heichal` | 1 kohen_gadol_white | **08:29** (+3) toward the curtain, 2.5 min<br>**08:33** (+6.4) the four horns and the seven on the golden altar, 1.6 min<br>**08:35** (+9.2) what is left, on the western base, 0.6 min | ordering | Vayikra 16:16–19; Yoma 5:4–6; Rambam AYK 3:5; Rambam AYK 4:1 | `yom-kippur` |
| 08:39–08:46<br>sunrise+180 … sunrise+187 | `yk-scapegoat`<br>The confession over the goat, and all fall on their faces | `ezrat-kohanim` | 1 kohen_gadol_white, 1 segan, 1 kohen, 60 israelite | **08:40** (+1) his hands on the goat and the confession, 4 min<br>**08:42** (+3) the whole court falls on its face, 2 min<br>**08:46** (+6.5) the goat is handed over, 0.5 min | ordering | Vayikra 16:20–22; Yoma 6:2–3; Avot 5:5; Rambam AYK 3:7; Rambam AYK 4:2 | `yom-kippur` |
| 08:46–08:53<br>sunrise+187 … sunrise+194 | `yk-goat-way`<br>The goat is led away to the wilderness | `har-habayit` | 1 kohen, 6 elder, 30 israelite | **08:47** (+0.7) down the fifteen steps, 1 min<br>**08:48** (+2) over its ramp, above the crowd, and out to the east, 1.2 min | ordering | Yoma 6:3–6; Yoma 66b–67a; Rambam AYK 3:7 | `yom-kippur` |
| 08:50–09:02<br>sunrise+191 … sunrise+203 | `yk-emurim`<br>The parts for the altar are set aside in a dish | `bein-haulam-lamizbeach` | 1 kohen_gadol_white, 3 kohen | **08:51** (+1) the parts are laid in the dish, 8 min | ordering | Vayikra 16:25; Yoma 6:7; Rambam AYK 3:7; Rambam AYK 4:2 | `yom-kippur` |
| 09:03–09:07<br>sunrise+204 … sunrise+208 | `yk-bodies-out`<br>Four men carry the bull and the goat out on poles | `bein-haulam-lamizbeach` | 4 kohen | **09:04** (+0.4) they lift the poles and go out by the north, 1.6 min | ordering | Vayikra 16:27; Yoma 6:7; Zevachim 12:5–6; Zevachim 106a; Rambam AYK 3:7 | `yom-kippur` |
| 09:17–09:55<br>sunrise+218 … sunrise+256 | `yk-signal`<br>Waiting for the signal from the desert | `har-habayit` | 2 levi, 24 israelite | **09:18** (+1) they watch the east, 34 min<br>**09:53** (+36) the cloth is waved, 1 min | ordering | Yoma 6:8; Yoma 39b; Yoma 67a; Yeshayahu 1:18; Rambam AYK 3:7 | `yom-kippur` |
| 09:59–10:27<br>sunrise+260 … sunrise+288 | `yk-reading`<br>The High Priest reads to the people | `ezrat-nashim` | 1 kohen_gadol_white, 1 segan, 2 elder, 50 israelite, 20 woman | **10:00** (+1) the scroll passes from hand to hand, 1 min<br>**10:02** (+2.5) he reads, 15 min<br>**10:17** (+18) he holds the scroll to his heart, 2 min<br>**10:20** (+20.4) the eight blessings, 6 min | ordering | Yoma 7:1–2; Yoma 68b–70a; Rambam AYK 3:8–11 | `yom-kippur` |
| 10:29–10:39<br>sunrise+290 … sunrise+300 | `yk-immersion-3`<br>Back to the golden garments | `parvah` | 1 kohen_gadol, 4 kohen | **10:30** (+1) the sheet is spread on the roof, 1.5 min<br>**10:36** (+7) he comes out in gold, 2 min | ordering | Yoma 7:3; Rambam AYK 2:2–3; Rambam AYK 4:2 | `yom-kippur` |
| 10:41–11:13<br>sunrise+302 … sunrise+334 | `yk-rams`<br>His ram and the people's ram | `slaughter-zone` | 1 kohen_gadol, 5 kohen | **10:43** (+1.4) the goat of the musaf, 5 min<br>**10:50** (+9) his ram, 2 min<br>**10:57** (+16) the ram of the people, 2 min | ordering | Vayikra 16:24; Yoma 7:3; Yoma 70b; Rambam AYK 1:1; Rambam AYK 4:2 | `yom-kippur` |
| 11:14–11:37<br>dayhour 5.8 … dayhour 6.2 | `yk-rams-altar`<br>The rams and the inner parts go up to the fire | `kevesh` | 1 kohen_gadol, 1 segan, 6 kohen | **11:16** (+2) he throws the parts on the fire, 9 min<br>**11:25** (+10.7) the inner parts of the bull and the goat, 0.5 min | ordering | Yoma 7:3; Rambam AYK 4:2 | `yom-kippur` |
| 13:50–14:22<br>dayhour 8.5 … dayhour 9.05 | `yk-tamid-afternoon`<br>The afternoon lamb, by the High Priest | `slaughter-zone` | 1 kohen_gadol, 1 segan, 3 kohen | **13:52** (+2.4) the first cut, 0.3 min<br>**13:53** (+3.2) the blood thrown at the two corners, 1.2 min<br>**14:15** (+25) he throws the parts on the fire, 6 min | ordering | Yoma 7:3–4; Tamid 4:1; Rambam AYK 4:2 | `yom-kippur` |
| 14:23–14:30<br>dayhour 9.08 … dayhour 9.2 | `yk-immersion-4`<br>Into white once more | `parvah` | 1 kohen_gadol_white, 4 kohen | **14:24** (+1) the sheet is spread on the roof, 1.5 min<br>**14:28** (+5) he comes out in white, 1.5 min | ordering | Yoma 7:4; Rambam AYK 2:2; Rambam AYK 4:2 | `yom-kippur` |
| 14:32–14:37<br>dayhour 9.22 … dayhour 9.32 | `yk-pan-out`<br>He brings out the ladle and the pan | `kodesh-hakodashim` | 1 kohen_gadol_white | **14:32** (+0.2) he goes in and takes up the ladle and the pan, 1.2 min<br>**14:34** (+2) he comes out with them, 1 min | ordering | Yoma 7:4; Kelim 1:9; Rambam Biat HaMikdash 2:3; Rambam AYK 4:2 | `yom-kippur` |
| 14:39–14:45<br>dayhour 9.35 … dayhour 9.45 | `yk-immersion-5`<br>The fifth immersion | `parvah` | 1 kohen_gadol, 4 kohen | **14:40** (+1) the sheet is spread on the roof, 1.5 min<br>**14:44** (+4.5) he comes out in gold, 1 min | ordering | Vayikra 16:23; Yoma 7:4; Yoma 12b; Rambam AYK 2:2 | `yom-kippur` |
| 14:47–14:58<br>dayhour 9.48 … dayhour 9.68 | `yk-incense-afternoon`<br>The afternoon incense and the lamps | `heichal` | 1 kohen_gadol | **14:48** (+1) the coals, 0.6 min<br>**14:49** (+2.4) he goes in, 0.8 min<br>**14:51** (+4.6) the incense, 1 min<br>**14:52** (+5.8) the seven lamps are lit, 1.2 min | ordering | Yoma 7:4; Rambam AYK 4:2 | `yom-kippur` |
| 17:00–17:26<br>sunset−12 … sunset+14 | `yk-going-home`<br>The people walk him home | `har-habayit` | 1 elder, 30 israelite, 10 woman | **17:01** (+1) he comes out in his own clothes and all walk with him, 3 min | ordering | Yoma 7:4; Yoma 71b; Rambam AYK 4:2 | `yom-kippur` |

Ordinary events that do not run: `night-turning`, `second-lottery`, `tamid-slaughter`, `inner-clearing`, `tamid-blood`, `flaying`, `limbs-to-ramp`, `ramp-salt`, `gazit-shema`, `third-fourth-lottery`, `coal-pan`, `magrefah`, `impure-east-gate`, `into-heichal`, `ketoret-morning`, `birkat-kohanim`, `limbs-up`, `sanhedrin`, `private-offerings`, `kayitz-hamizbeach`, `wood-chamber`, `nazirites`, `metzora`, `golah-wheel`, `parvah`, `kodashim-meal`, `private-flaying`, `altar-blood`, `altar-limbs`, `bird-offerings`, `meal-offerings`, `tenufah`, `nikanor-purifications`, `notar-burning`, `afternoon-call`, `afternoon-lottery`, `tamid-afternoon`, `afternoon-flaying`, `ketoret-afternoon`, `menorah-lighting`, `afternoon-limbs`, `maamad-afternoon`, `seals-sale`, `seals`.

Ordinary events with another time or text: `dawn-immersion` 00:03–00:26, `memuneh-knock` 00:28–00:30, `first-lottery` 00:30–00:35, `torch-inspection` 00:35–00:48, `muchni` 00:48–00:51, `terumat-hadeshen` 00:51–00:59, `clearing-altar` 00:59–01:04, `tapuach` 01:04–01:12, `great-pile` 01:12–01:19, `second-pile` 01:19–01:28, `gates-opened` 01:30–01:33, `gates-blasts` 01:31–01:33, `chavitin-bakers` 03:37–06:05, `barkai` 04:32–04:39, `maamad-morning` 05:31–06:41, `libation` 06:23–06:27, `song-weekday` 06:27–06:41, `afternoon-song` 15:00–15:18, `fats-burning` 17:12–00:59, `moked-night` 17:53–00:28, `evening-altar` 17:54–23:26, `kodashim-meal-night` 17:56–23:26.

### `sukkot` — 15 Tishri 5789, shown on 2028-10-05 (weekday)

Tags: `sukkot`, `yom-tov`, `regel`, `sbh-evening`. Checked also on 2027-10-16 (shabbat).

| Time | Event | Where | Who | Visible action: begins (minutes after the start), lasts | Confidence | Sources | choreo |
|---|---|---|---|---|---|---|---|
| 01:33–04:14<br>01:33 … alot−10 | `fest-court-fills`<br>The court fills with people before the cock crows | `ezrat-yisrael` | 60 israelite, 20 woman | **01:33** (+0.3) the first people come through the Nikanor gate; the stream goes on until the court is full, 60 min | ordering | Yoma 1:8; Yoma 20b; Yoma 21a; Avot 5:5; Rambam TuM 2:11 | `festival-common` |
| 06:56–07:02<br>sunrise+80 … sunrise+86.5 | `sukkot-water-gate`<br>The golden flask comes in through the Water Gate | `azarah` | 1 kohen, 2 kohen, 10 israelite | **06:56** (+0.5) the flask is carried up the steps of the Water Gate, the people behind it, 0.5 min<br>**06:57** (+1) the three blasts as it reaches the gate, 0.2 min | ordering | Sukkah 4:9–10; Shekalim 6:3; Middot 2:6; Rambam TuM 10:7–9 | `sukkot` |
| 07:03–07:08<br>sunrise+87 … sunrise+92 | `sukkot-water-pouring`<br>The pouring of the water: "Raise your hand!" | `mizbeach` | 2 kohen, 50 israelite | **07:04** (+1) up the ramp with the golden flask and to the left, 0.6 min<br>**07:06** (+3.5) "Raise your hand!": the water is poured with the wine of the morning tamid (its moment follows the libation), 0.2 min | ordering | Sukkah 4:9; Sukkah 48a–b; Rosh Hashana 16a; Rambam TuM 10:6–8 | `sukkot` |
| 07:22–07:32<br>sunrise+106 … sunrise+116 | `fest-hallel`<br>Hallel, with the flute before the altar | `ezrat-kohanim` | 12 levi, 2 levi, 60 israelite | **07:22** (+0.5) the flute begins and the choir stands to sing, 9 min | reconstruction | Arachin 2:3; Arachin 2:6; Rosh Hashana 4:7; Sukkah 3:9; Rambam KhM 3:6 | `festival-common` |
| 07:34–09:18<br>sunrise+118 … sunrise+222 | `fest-musaf-slaughter`<br>Thirteen bulls, two rams, fourteen lambs and a goat | `slaughter-zone` | 3 kohen, 3 kohen, 11 kohen | **07:35** (+1.6) the first bull is slaughtered at the ring, then one animal after another, 13 min<br>**07:37** (+3) the blood is thrown at the corners, 11 min | ordering | Bamidbar 29:12–34; Sukkah 5:6; Sukkah 55b; Rambam TuM 9:7; Rambam TuM 10:3–5 | `festival-musaf` |
| 07:36–09:41<br>sunrise+120 … sunrise+245 | `fest-musaf-flaying`<br>The festival's offerings are flayed and cut | `slaughter-zone` | 14 kohen | **07:40** (+4) the hides come off, on the ground and at the hooks, 20 min | reconstruction | Middot 3:5; Tamid 3:5; Sukkah 5:7; Rambam KhM 4:4 | `festival-musaf` |
| 07:46–09:46<br>sunrise+130 … sunrise+250 | `fest-musaf-limbs`<br>The festival's limbs on the ramp and on the fire | `kevesh` | 48 kohen, 11 kohen, 56 kohen | **07:48** (+2.2) the first file lays the limbs of a lamb on the ramp, then takes them up; the others follow, the bulls last, 28 min | reconstruction | Yoma 2:5–7; Shekalim 8:8; Rambam TuM 6:3; Rambam TuM 7:2 | `festival-musaf` |
| 09:03–09:14<br>sunrise+207.8 … sunrise+218 | `fest-musaf-goat`<br>The festival's goat: its blood on the four horns | `mizbeach` | 3 kohen | **09:06** (+2.8) the kohen on the ledge puts the blood on the four horns, 3 min | reconstruction | Zevachim 5:3; Rambam MK 5:7; Rambam TuM 7:2–3 | `festival-musaf` |
| 09:46–09:58<br>sunrise+250 … sunrise+262 | `fest-musaf-song`<br>The song of the musaf, with nine more blasts | `ezrat-kohanim` | 12 levi, 4 levi_boy, 3 kohen, 60 israelite | **09:46** (+0.5) the first three blasts, then the song, 11 min | ordering | Sukkah 5:5; Sukkah 55a; Rambam TuM 6:5–9; Rambam TuM 10:11 | `libation-song` |
| 10:00–10:12<br>sunrise+264 … sunrise+276 | `sukkot-aravah`<br>Willow branches bend over the altar | `ezrat-kohanim` | 22 kohen, 2 kohen, 40 israelite | **10:01** (+0.9) the branches are stood against the altar one after another, 1.6 min<br>**10:05** (+5.2) the three blasts, 0.3 min<br>**10:06** (+6) once round the altar, 2 min | reconstruction | Sukkah 4:5; Sukkah 44a; Sukkah 45a; Rambam Lulav 7:20–23 | `sukkot` |
| 11:27–11:51<br>dayhour 6 … dayhour 6.4 | `fest-table-shown`<br>The golden table is shown to the pilgrims | `ulam` | 4 kohen, 40 israelite | **11:28** (+1) the table is carried out to the opening of the Ulam and lifted, 4 min<br>**11:32** (+5) it is held up before the people, then carried back, 8 min | reconstruction | Chagigah 26b; Chagigah 3:7–8; I Shmuel 21:7 | `festival-common` |
| 18:03–18:19<br>tzeit+8 … tzeit+24 | `sbh-lighting`<br>Four golden lampstands, tall as towers | `ezrat-nashim` | 16 kohen, 4 kohen, 40 israelite, 20 woman | **18:04** (+1) the young kohanim climb the ladders and pour the oil, 6 min<br>**18:11** (+8) the lamps are lit one after another, 6 min | ordering | Sukkah 5:2–3; Sukkah 51b–53a; Rambam Lulav 8:12; Rambam BhB 5:9 | `simchat-beit-hashoeva` |
| 18:19–00:00<br>tzeit+24 … 23:59:59 | `sbh-dancing`<br>"Whoever has not seen this joy has never seen joy" | `ezrat-nashim` | 14 elder, 16 levi, 60 israelite, 24 woman, 6 child | **18:19** (+0.5) the dance with the torches; the eight torches are thrown for a minute, 1 minute in and every 3 minutes after that, 120 min | ordering | Sukkah 5:1; Sukkah 5:4; Sukkah 51b; Sukkah 53a; Rambam Lulav 8:12–15 | `simchat-beit-hashoeva` |

Ordinary events that do not run: `gates-shut`, `night-turning`, `sanhedrin`, `kayitz-hamizbeach`, `wood-chamber`, `nazirites`, `metzora`, `parvah`, `bird-offerings`, `meal-offerings`, `nikanor-purifications`, `notar-burning`, `seals-sale`, `seals`.

Brought in: `court-in-chel` 07:26.

Ordinary events with another time or text: `dawn-immersion` 00:03–00:26, `memuneh-knock` 00:28–00:30, `first-lottery` 00:30–00:35, `torch-inspection` 00:35–00:48, `muchni` 00:48–00:51, `terumat-hadeshen` 00:51–00:59, `clearing-altar` 00:59–01:04, `tapuach` 01:04–01:12, `great-pile` 01:12–01:19, `second-pile` 01:19–01:28, `gates-opened` 01:30–01:33, `gates-blasts` 01:31–01:33, `private-offerings` 10:14–13:42, `altar-blood` 10:15–13:45, `private-flaying` 10:18–13:48, `altar-limbs` 10:28–13:48, `tenufah` 10:33–13:48, `fats-burning` 17:19–00:59, `locking-up` 17:40–18:00, `moked-night` 18:00–00:28.

### `simchat-beit-hashoeva` — 16 Tishri 5788, shown on 2027-10-17 (weekday)

Tags: `simchat-beit-hashoeva`, `chol-hamoed-sukkot`, `chol-hamoed`, `regel`, `sbh-evening`, `sbh-night`. 

| Time | Event | Where | Who | Visible action: begins (minutes after the start), lasts | Confidence | Sources | choreo |
|---|---|---|---|---|---|---|---|
| 00:00–03:18<br>00:00 … alot−73 | `sbh-dancing-late`<br>The dancing goes on through the night | `ezrat-nashim` | 14 elder, 16 levi, 60 israelite, 24 woman, 6 child | **00:01** (+0.5) the dance goes on; the eight torches 1 minute in and every 3 minutes after that, 120 min | ordering | Sukkah 5:1; Sukkah 5:4; Sukkah 51b; Sukkah 53a; Rambam Lulav 8:12–15 | `simchat-beit-hashoeva` |
| 01:33–04:21<br>01:33 … alot−10 | `fest-court-fills`<br>The court fills with people before the cock crows | `ezrat-yisrael` | 60 israelite, 20 woman | **01:33** (+0.3) the first people come through the Nikanor gate; the stream goes on until the court is full, 60 min | ordering | Yoma 1:8; Yoma 20b; Yoma 21a; Avot 5:5; Rambam TuM 2:11 | `festival-common` |
| 03:19–03:33<br>alot−72 … alot−58 | `sbh-cockcrow`<br>At cockcrow two trumpets lead the people out | `fifteen-steps` | 2 kohen, 40 israelite | **03:20** (+0.6) the three blasts at the upper gate, 0.3 min<br>**03:21** (+1.4) the three blasts on the tenth step, 0.3 min<br>**03:21** (+2.2) the three blasts in the court, 0.3 min<br>**03:22** (+3) they walk on, stopping twice to blow, 1 min<br>**03:24** (+4.8) they turn round at the eastern gate and face west, 4 min | explicit | Sukkah 5:4; Yechezkel 8:16; Rambam Lulav 8:12 | `simchat-beit-hashoeva` |
| 07:03–07:10<br>sunrise+80 … sunrise+86.5 | `sukkot-water-gate`<br>The golden flask comes in through the Water Gate | `azarah` | 1 kohen, 2 kohen, 10 israelite | **07:04** (+0.5) the flask is carried up the steps of the Water Gate, the people behind it, 0.5 min<br>**07:04** (+1) the three blasts as it reaches the gate, 0.2 min | ordering | Sukkah 4:9–10; Shekalim 6:3; Middot 2:6; Rambam TuM 10:7–9 | `sukkot` |
| 07:10–07:15<br>sunrise+87 … sunrise+92 | `sukkot-water-pouring`<br>The pouring of the water: "Raise your hand!" | `mizbeach` | 2 kohen, 50 israelite | **07:11** (+1) up the ramp with the golden flask and to the left, 0.6 min<br>**07:14** (+3.5) "Raise your hand!": the water is poured with the wine of the morning tamid (its moment follows the libation), 0.2 min | ordering | Sukkah 4:9; Sukkah 48a–b; Rosh Hashana 16a; Rambam TuM 10:6–8 | `sukkot` |
| 07:29–07:39<br>sunrise+106 … sunrise+116 | `fest-hallel`<br>Hallel, with the flute before the altar | `ezrat-kohanim` | 12 levi, 2 levi, 60 israelite | **07:30** (+0.5) the flute begins and the choir stands to sing, 9 min | reconstruction | Arachin 2:3; Arachin 2:6; Rosh Hashana 4:7; Sukkah 3:9; Rambam KhM 3:6 | `festival-common` |
| 07:41–09:25<br>sunrise+118 … sunrise+222 | `fest-musaf-slaughter`<br>The bulls of Sukkot, one fewer each day | `slaughter-zone` | 3 kohen, 3 kohen, 11 kohen | **07:43** (+1.6) the first bull is slaughtered at the ring, then one animal after another, 13 min<br>**07:44** (+3) the blood is thrown at the corners, 11 min | ordering | Bamidbar 29:12–34; Sukkah 5:6; Sukkah 55b; Rambam TuM 9:7; Rambam TuM 10:3–5 | `festival-musaf` |
| 07:43–09:48<br>sunrise+120 … sunrise+245 | `fest-musaf-flaying`<br>The festival's offerings are flayed and cut | `slaughter-zone` | 14 kohen | **07:47** (+4) the hides come off, on the ground and at the hooks, 20 min | reconstruction | Middot 3:5; Tamid 3:5; Sukkah 5:7; Rambam KhM 4:4 | `festival-musaf` |
| 07:53–09:53<br>sunrise+130 … sunrise+250 | `fest-musaf-limbs`<br>The festival's limbs on the ramp and on the fire | `kevesh` | 48 kohen, 11 kohen, 56 kohen | **07:56** (+2.2) the first file lays the limbs of a lamb on the ramp, then takes them up; the others follow, the bulls last, 28 min | reconstruction | Yoma 2:5–7; Shekalim 8:8; Rambam TuM 6:3; Rambam TuM 7:2 | `festival-musaf` |
| 09:11–09:21<br>sunrise+207.8 … sunrise+218 | `fest-musaf-goat`<br>The festival's goat: its blood on the four horns | `mizbeach` | 3 kohen | **09:14** (+2.8) the kohen on the ledge puts the blood on the four horns, 3 min | reconstruction | Zevachim 5:3; Rambam MK 5:7; Rambam TuM 7:2–3 | `festival-musaf` |
| 09:53–10:05<br>sunrise+250 … sunrise+262 | `fest-musaf-song`<br>The song of the musaf, with nine more blasts | `ezrat-kohanim` | 12 levi, 4 levi_boy, 3 kohen, 60 israelite | **09:54** (+0.5) the first three blasts, then the song, 11 min | ordering | Sukkah 5:5; Sukkah 55a; Rambam TuM 6:5–9; Rambam TuM 10:11 | `libation-song` |
| 10:07–10:19<br>sunrise+264 … sunrise+276 | `sukkot-aravah`<br>Willow branches bend over the altar | `ezrat-kohanim` | 22 kohen, 2 kohen, 40 israelite | **10:08** (+0.9) the branches are stood against the altar one after another, 1.6 min<br>**10:13** (+5.2) the three blasts, 0.3 min<br>**10:13** (+6) once round the altar, 2 min | reconstruction | Sukkah 4:5; Sukkah 44a; Sukkah 45a; Rambam Lulav 7:20–23 | `sukkot` |
| 17:49–18:05<br>tzeit+8 … tzeit+24 | `sbh-lighting`<br>Four golden lampstands, tall as towers | `ezrat-nashim` | 16 kohen, 4 kohen, 40 israelite, 20 woman | **17:50** (+1) the young kohanim climb the ladders and pour the oil, 6 min<br>**17:57** (+8) the lamps are lit one after another, 6 min | ordering | Sukkah 5:2–3; Sukkah 51b–53a; Rambam Lulav 8:12; Rambam BhB 5:9 | `simchat-beit-hashoeva` |
| 18:05–00:00<br>tzeit+24 … 23:59:59 | `sbh-dancing`<br>"Whoever has not seen this joy has never seen joy" | `ezrat-nashim` | 14 elder, 16 levi, 60 israelite, 24 woman, 6 child | **18:06** (+0.5) the dance with the torches; the eight torches are thrown for a minute, 1 minute in and every 3 minutes after that, 120 min | ordering | Sukkah 5:1; Sukkah 5:4; Sukkah 51b; Sukkah 53a; Rambam Lulav 8:12–15 | `simchat-beit-hashoeva` |

Ordinary events that do not run: `gates-shut`.

Ordinary events with another time or text: `night-turning` 00:00–00:59, `dawn-immersion` 00:03–00:26, `memuneh-knock` 00:28–00:30, `first-lottery` 00:30–00:35, `torch-inspection` 00:35–00:48, `muchni` 00:48–00:51, `terumat-hadeshen` 00:51–00:59, `clearing-altar` 00:59–01:04, `tapuach` 01:04–01:12, `great-pile` 01:12–01:19, `second-pile` 01:19–01:28, `gates-opened` 01:30–01:33, `gates-blasts` 01:31–01:33, `seals-sale` 08:47–13:35, `private-offerings` 10:21–13:35, `notar-burning` 10:21–10:51, `altar-blood` 10:22–13:38, `private-flaying` 10:25–13:41, `bird-offerings` 10:25–13:41, `meal-offerings` 10:30–13:41, `nikanor-purifications` 10:30–13:35, `altar-limbs` 10:35–13:41, `tenufah` 10:40–13:41, `fats-burning` 17:05–00:59, `locking-up` 17:26–17:46, `moked-night` 17:46–00:28.

### `chol-hamoed-sukkot` — 17 Tishri 5789, shown on 2028-10-07 (shabbat)

Tags: `chol-hamoed-sukkot`, `chol-hamoed`, `regel`, `sbh-evening`. Checked also on 2028-10-06 (friday).

| Time | Event | Where | Who | Visible action: begins (minutes after the start), lasts | Confidence | Sources | choreo |
|---|---|---|---|---|---|---|---|
| 01:33–04:15<br>01:33 … alot−10 | `fest-court-fills`<br>The court fills with people before the cock crows | `ezrat-yisrael` | 60 israelite, 20 woman | **01:33** (+0.3) the first people come through the Nikanor gate; the stream goes on until the court is full, 60 min | ordering | Yoma 1:8; Yoma 20b; Yoma 21a; Avot 5:5; Rambam TuM 2:11 | `festival-common` |
| 07:04–07:09<br>sunrise+87 … sunrise+92 | `sukkot-water-pouring`<br>The pouring of the water: "Raise your hand!" | `mizbeach` | 2 kohen, 50 israelite | **07:05** (+1) up the ramp with the golden flask and to the left, 0.6 min<br>**07:08** (+3.5) "Raise your hand!": the water is poured with the wine of the morning tamid (its moment follows the libation), 0.2 min | ordering | Sukkah 4:9; Sukkah 48a–b; Rosh Hashana 16a; Rambam TuM 10:6–8 | `sukkot` |
| 08:07–08:17<br>sunrise+150 … sunrise+160 | `fest-hallel`<br>Hallel, with the flute before the altar | `ezrat-kohanim` | 12 levi, 2 levi, 60 israelite | **08:08** (+0.5) the flute begins and the choir stands to sing, 9 min | reconstruction | Arachin 2:3; Arachin 2:6; Rosh Hashana 4:7; Sukkah 3:9; Rambam KhM 3:6 | `festival-common` |
| 08:19–10:03<br>sunrise+162 … sunrise+266 | `fest-musaf-slaughter`<br>The bulls of Sukkot, one fewer each day | `slaughter-zone` | 3 kohen, 3 kohen, 11 kohen | **08:21** (+1.6) the first bull is slaughtered at the ring, then one animal after another, 13 min<br>**08:22** (+3) the blood is thrown at the corners, 11 min | ordering | Bamidbar 29:12–34; Sukkah 5:6; Sukkah 55b; Rambam TuM 9:7; Rambam TuM 10:3–5 | `festival-musaf` |
| 08:21–10:26<br>sunrise+164 … sunrise+289 | `fest-musaf-flaying`<br>The festival's offerings are flayed and cut | `slaughter-zone` | 14 kohen | **08:25** (+4) the hides come off, on the ground and at the hooks, 20 min | reconstruction | Middot 3:5; Tamid 3:5; Sukkah 5:7; Rambam KhM 4:4 | `festival-musaf` |
| 08:31–10:31<br>sunrise+174 … sunrise+294 | `fest-musaf-limbs`<br>The festival's limbs on the ramp and on the fire | `kevesh` | 48 kohen, 11 kohen, 56 kohen | **08:33** (+2.2) the first file lays the limbs of a lamb on the ramp, then takes them up; the others follow, the bulls last, 28 min | reconstruction | Yoma 2:5–7; Shekalim 8:8; Rambam TuM 6:3; Rambam TuM 7:2 | `festival-musaf` |
| 09:49–09:59<br>sunrise+251.8 … sunrise+262 | `fest-musaf-goat`<br>The festival's goat: its blood on the four horns | `mizbeach` | 3 kohen | **09:52** (+2.8) the kohen on the ledge puts the blood on the four horns, 3 min | reconstruction | Zevachim 5:3; Rambam MK 5:7; Rambam TuM 7:2–3 | `festival-musaf` |
| 10:31–10:43<br>sunrise+294 … sunrise+306 | `fest-musaf-song`<br>The song of the musaf, with nine more blasts | `ezrat-kohanim` | 12 levi, 4 levi_boy, 3 kohen, 60 israelite | **10:32** (+0.5) the first three blasts, then the song, 11 min | ordering | Sukkah 5:5; Sukkah 55a; Rambam TuM 6:5–9; Rambam TuM 10:11 | `libation-song` |
| 18:00–18:16<br>tzeit+8 … tzeit+24 | `sbh-lighting`<br>Four golden lampstands, tall as towers | `ezrat-nashim` | 16 kohen, 4 kohen, 40 israelite, 20 woman | **18:01** (+1) the young kohanim climb the ladders and pour the oil, 6 min<br>**18:08** (+8) the lamps are lit one after another, 6 min | ordering | Sukkah 5:2–3; Sukkah 51b–53a; Rambam Lulav 8:12; Rambam BhB 5:9 | `simchat-beit-hashoeva` |
| 18:16–00:00<br>tzeit+24 … 23:59:59 | `sbh-dancing`<br>"Whoever has not seen this joy has never seen joy" | `ezrat-nashim` | 14 elder, 16 levi, 60 israelite, 24 woman, 6 child | **18:17** (+0.5) the dance with the torches; the eight torches are thrown for a minute, 1 minute in and every 3 minutes after that, 120 min | ordering | Sukkah 5:1; Sukkah 5:4; Sukkah 51b; Sukkah 53a; Rambam Lulav 8:12–15 | `simchat-beit-hashoeva` |

Ordinary events that do not run: `gates-shut`.

Ordinary events with another time or text: `dawn-immersion` 00:03–00:26, `memuneh-knock` 00:28–00:30, `first-lottery` 00:30–00:35, `lamp-inspection-shabbat` 00:35–00:48, `muchni` 00:48–00:51, `terumat-hadeshen` 00:51–00:59, `clearing-altar` 00:59–01:04, `tapuach` 01:04–01:12, `great-pile` 01:12–01:19, `second-pile` 01:19–01:28, `gates-opened` 01:30–01:33, `gates-blasts` 01:31–01:33, `showbread-swap` 10:45–10:55, `bread-warm` 10:52–10:57, `bazichin` 10:55–11:01, `showbread-divided` 11:01–11:25, `shabbat-altar-day` 11:01–13:41, `showbread-eaten` 11:25–13:29, `fats-burning` 17:16–00:59, `locking-up` 17:37–17:57, `moked-night` 17:57–00:28.

### `hoshana-rabba` — 21 Tishri 5789, shown on 2028-10-11 (weekday)

Tags: `hoshana-rabba`, `chol-hamoed`, `regel`, `sbh-night`, `eve-of-holy-day`. Checked also on 2027-10-22 (friday).

| Time | Event | Where | Who | Visible action: begins (minutes after the start), lasts | Confidence | Sources | choreo |
|---|---|---|---|---|---|---|---|
| 00:00–03:15<br>00:00 … alot−73 | `sbh-dancing-late`<br>The dancing goes on through the night | `ezrat-nashim` | 14 elder, 16 levi, 60 israelite, 24 woman, 6 child | **00:01** (+0.5) the dance goes on; the eight torches 1 minute in and every 3 minutes after that, 120 min | ordering | Sukkah 5:1; Sukkah 5:4; Sukkah 51b; Sukkah 53a; Rambam Lulav 8:12–15 | `simchat-beit-hashoeva` |
| 01:33–04:18<br>01:33 … alot−10 | `fest-court-fills`<br>The court fills with people before the cock crows | `ezrat-yisrael` | 60 israelite, 20 woman | **01:33** (+0.3) the first people come through the Nikanor gate; the stream goes on until the court is full, 60 min | ordering | Yoma 1:8; Yoma 20b; Yoma 21a; Avot 5:5; Rambam TuM 2:11 | `festival-common` |
| 03:16–03:30<br>alot−72 … alot−58 | `sbh-cockcrow`<br>At cockcrow two trumpets lead the people out | `fifteen-steps` | 2 kohen, 40 israelite | **03:16** (+0.6) the three blasts at the upper gate, 0.3 min<br>**03:17** (+1.4) the three blasts on the tenth step, 0.3 min<br>**03:18** (+2.2) the three blasts in the court, 0.3 min<br>**03:19** (+3) they walk on, stopping twice to blow, 1 min<br>**03:21** (+4.8) they turn round at the eastern gate and face west, 4 min | explicit | Sukkah 5:4; Yechezkel 8:16; Rambam Lulav 8:12 | `simchat-beit-hashoeva` |
| 07:00–07:06<br>sunrise+80 … sunrise+86.5 | `sukkot-water-gate`<br>The golden flask comes in through the Water Gate | `azarah` | 1 kohen, 2 kohen, 10 israelite | **07:00** (+0.5) the flask is carried up the steps of the Water Gate, the people behind it, 0.5 min<br>**07:01** (+1) the three blasts as it reaches the gate, 0.2 min | ordering | Sukkah 4:9–10; Shekalim 6:3; Middot 2:6; Rambam TuM 10:7–9 | `sukkot` |
| 07:07–07:12<br>sunrise+87 … sunrise+92 | `sukkot-water-pouring`<br>The pouring of the water: "Raise your hand!" | `mizbeach` | 2 kohen, 50 israelite | **07:08** (+1) up the ramp with the golden flask and to the left, 0.6 min<br>**07:10** (+3.5) "Raise your hand!": the water is poured with the wine of the morning tamid (its moment follows the libation), 0.2 min | ordering | Sukkah 4:9; Sukkah 48a–b; Rosh Hashana 16a; Rambam TuM 10:6–8 | `sukkot` |
| 07:26–07:36<br>sunrise+106 … sunrise+116 | `fest-hallel`<br>Hallel, with the flute before the altar | `ezrat-kohanim` | 12 levi, 2 levi, 60 israelite | **07:26** (+0.5) the flute begins and the choir stands to sing, 9 min | reconstruction | Arachin 2:3; Arachin 2:6; Rosh Hashana 4:7; Sukkah 3:9; Rambam KhM 3:6 | `festival-common` |
| 07:38–08:42<br>sunrise+118 … sunrise+182 | `fest-musaf-slaughter`<br>Seven bulls on the seventh day | `slaughter-zone` | 3 kohen, 3 kohen, 11 kohen | **07:39** (+1.6) the first bull is slaughtered at the ring, then one animal after another, 13 min<br>**07:41** (+3) the blood is thrown at the corners, 11 min | ordering | Bamidbar 29:12–34; Sukkah 5:6; Sukkah 55b; Rambam TuM 9:7; Rambam TuM 10:3–5 | `festival-musaf` |
| 07:40–09:05<br>sunrise+120 … sunrise+205 | `fest-musaf-flaying`<br>The festival's offerings are flayed and cut | `slaughter-zone` | 14 kohen | **07:44** (+4) the hides come off, on the ground and at the hooks, 20 min | reconstruction | Middot 3:5; Tamid 3:5; Sukkah 5:7; Rambam KhM 4:4 | `festival-musaf` |
| 07:50–09:10<br>sunrise+130 … sunrise+210 | `fest-musaf-limbs`<br>The festival's limbs on the ramp and on the fire | `kevesh` | 48 kohen, 11 kohen, 56 kohen | **07:52** (+2.2) the first file lays the limbs of a lamb on the ramp, then takes them up; the others follow, the bulls last, 28 min | reconstruction | Yoma 2:5–7; Shekalim 8:8; Rambam TuM 6:3; Rambam TuM 7:2 | `festival-musaf` |
| 08:29–08:40<br>sunrise+169.5 … sunrise+180 | `fest-musaf-goat`<br>The festival's goat: its blood on the four horns | `mizbeach` | 3 kohen | **08:32** (+2.8) the kohen on the ledge puts the blood on the four horns, 3 min | reconstruction | Zevachim 5:3; Rambam MK 5:7; Rambam TuM 7:2–3 | `festival-musaf` |
| 09:10–09:22<br>sunrise+210 … sunrise+222 | `fest-musaf-song`<br>The song of the musaf, with nine more blasts | `ezrat-kohanim` | 12 levi, 4 levi_boy, 3 kohen, 60 israelite | **09:10** (+0.5) the first three blasts, then the song, 11 min | ordering | Sukkah 5:5; Sukkah 55a; Rambam TuM 6:5–9; Rambam TuM 10:11 | `libation-song` |
| 09:38–10:02<br>sunrise+238 … sunrise+262 | `hoshana-circuits`<br>Seven times round the altar | `ezrat-kohanim` | 10 kohen, 2 kohen, 50 israelite, 6 child | **09:39** (+0.9) the branches are stood against the altar one after another, 1.6 min<br>**09:42** (+4.2) the three blasts, 0.3 min<br>**09:43** (+5) seven times round the altar, 14 min<br>**09:57** (+19.3) "Beauty to you, altar!", 0.5 min<br>**09:58** (+20) the children lay down their lulavim and eat their etrogim, 3 min | reconstruction | Sukkah 4:5–7; Yerushalmi Sukkah 4:3; Rambam Lulav 7:22–23 | `sukkot` |

Ordinary events that do not run: `evening-altar`, `scouring`, `late-turning`.

Brought in: `friday-last-fats` 15:13.

Ordinary events with another time or text: `night-turning` 00:00–00:59, `dawn-immersion` 00:03–00:26, `memuneh-knock` 00:28–00:30, `first-lottery` 00:30–00:35, `torch-inspection` 00:35–00:48, `muchni` 00:48–00:51, `terumat-hadeshen` 00:51–00:59, `clearing-altar` 00:59–01:04, `tapuach` 01:04–01:12, `great-pile` 01:12–01:19, `second-pile` 01:19–01:28, `gates-opened` 01:30–01:33, `gates-blasts` 01:31–01:33, `seals-sale` 08:44–13:38, `private-offerings` 10:04–13:38, `notar-burning` 10:04–10:34, `altar-blood` 10:05–13:41, `private-flaying` 10:08–13:44, `bird-offerings` 10:08–13:44, `meal-offerings` 10:13–13:44, `nikanor-purifications` 10:13–13:38, `altar-limbs` 10:18–13:44, `tenufah` 10:23–13:44, `fats-burning` 17:11–00:59, `moked-night` 17:52–00:28.

### `shemini-atzeret` — 22 Tishri 5789, shown on 2028-10-12 (weekday)

Tags: `shemini-atzeret`, `yom-tov`, `regel`. Checked also on 2027-10-23 (shabbat).

| Time | Event | Where | Who | Visible action: begins (minutes after the start), lasts | Confidence | Sources | choreo |
|---|---|---|---|---|---|---|---|
| 01:33–04:18<br>01:33 … alot−10 | `fest-court-fills`<br>The court fills with people before the cock crows | `ezrat-yisrael` | 60 israelite, 20 woman | **01:33** (+0.3) the first people come through the Nikanor gate; the stream goes on until the court is full, 60 min | ordering | Yoma 1:8; Yoma 20b; Yoma 21a; Avot 5:5; Rambam TuM 2:11 | `festival-common` |
| 07:26–07:36<br>sunrise+106 … sunrise+116 | `fest-hallel`<br>Hallel, with the flute before the altar | `ezrat-kohanim` | 12 levi, 2 levi, 60 israelite | **07:27** (+0.5) the flute begins and the choir stands to sing, 9 min | reconstruction | Arachin 2:3; Arachin 2:6; Rosh Hashana 4:7; Sukkah 3:9; Rambam KhM 3:6 | `festival-common` |
| 07:38–07:56<br>sunrise+118 … sunrise+136 | `fest-musaf-slaughter`<br>One bull, one ram: the festival of the eighth day | `slaughter-zone` | 3 kohen, 3 kohen, 11 kohen | **07:40** (+1.6) the first bull is slaughtered at the ring, then one animal after another, 13 min<br>**07:41** (+3) the blood is thrown at the corners, 11 min | ordering | Bamidbar 29:35–38; Sukkah 5:6; Sukkah 55b; Rambam TuM 10:5 | `festival-musaf` |
| 07:40–08:22<br>sunrise+120 … sunrise+162 | `fest-musaf-flaying`<br>The festival's offerings are flayed and cut | `slaughter-zone` | 14 kohen | **07:44** (+4) the hides come off, on the ground and at the hooks, 20 min | reconstruction | Middot 3:5; Tamid 3:5; Sukkah 5:7; Rambam KhM 4:4 | `festival-musaf` |
| 07:50–08:28<br>sunrise+130 … sunrise+168 | `fest-musaf-limbs`<br>The festival's limbs on the ramp and on the fire | `kevesh` | 48 kohen, 11 kohen, 56 kohen | **07:53** (+2.2) the first file lays the limbs of a lamb on the ramp, then takes them up; the others follow, the bulls last, 28 min | reconstruction | Yoma 2:5–7; Shekalim 8:8; Rambam TuM 6:3; Rambam TuM 7:2 | `festival-musaf` |
| 07:51–08:01<br>sunrise+131 … sunrise+141 | `fest-musaf-goat`<br>The festival's goat: its blood on the four horns | `mizbeach` | 3 kohen | **07:54** (+2.8) the kohen on the ledge puts the blood on the four horns, 3 min | reconstruction | Zevachim 5:3; Rambam MK 5:7; Rambam TuM 7:2–3 | `festival-musaf` |
| 08:28–08:40<br>sunrise+168 … sunrise+180 | `fest-musaf-song`<br>The song of the musaf, with nine more blasts | `ezrat-kohanim` | 12 levi, 4 levi_boy, 3 kohen, 60 israelite | **08:29** (+0.5) the first three blasts, then the song, 11 min | ordering | Sukkah 5:5; Tamid 7:3; Arachin 2:6; Rambam TuM 6:5–9 | `libation-song` |
| 10:28–10:51<br>dayhour 5 … dayhour 5.4 | `fest-table-shown`<br>The golden table is shown to the pilgrims | `ulam` | 4 kohen, 40 israelite | **10:29** (+1) the table is carried out to the opening of the Ulam and lifted, 4 min<br>**10:33** (+5) it is held up before the people, then carried back, 8 min | reconstruction | Chagigah 26b; Chagigah 3:7–8; I Shmuel 21:7 | `festival-common` |

Ordinary events that do not run: `night-turning`, `sanhedrin`, `kayitz-hamizbeach`, `wood-chamber`, `nazirites`, `metzora`, `parvah`, `bird-offerings`, `meal-offerings`, `nikanor-purifications`, `notar-burning`, `seals-sale`, `seals`.

Brought in: `court-in-chel` 07:30.

Ordinary events with another time or text: `dawn-immersion` 00:03–00:26, `memuneh-knock` 00:28–00:30, `first-lottery` 00:30–00:35, `torch-inspection` 00:35–00:48, `muchni` 00:48–00:51, `terumat-hadeshen` 00:51–00:59, `clearing-altar` 00:59–01:04, `tapuach` 01:04–01:12, `great-pile` 01:12–01:19, `second-pile` 01:19–01:28, `gates-opened` 01:30–01:33, `gates-blasts` 01:31–01:33, `private-offerings` 08:44–13:37, `altar-blood` 08:45–13:40, `private-flaying` 08:48–13:43, `altar-limbs` 08:58–13:43, `tenufah` 09:03–13:43, `fats-burning` 17:10–00:59, `moked-night` 17:51–00:28.

<!-- /tables -->

## Pesach, the omer, Shavuot: what is built (g8)

Files: `src/sim/choreo/g8/` (`pesach-eve.js`, `rows.js` the rows of bowls, `omer.js`, `shavuot.js`, `held.js` things that
move with the man who holds them), `choreo/festival/common.js` (`fest-table-shown`), `src/people/festival-clips.js`,
`festival-props.js` and `festival.js`. `addFestivalPeople(ctx)` adds the poses and things to the people system the first
time such a scene loads (`AnimAtlas.extend`): an ordinary day bakes and builds none of them. Tours: `erev-pesach`, `pesach`,
`omer`, `shavuot` in `src/tours/data/`.

| Scene | What is seen | From the sources | Reconstruction |
|---|---|---|---|
| `ep-group-1..3` | People stream in with lambs; the gates shut (gates.js) and three blasts sound. Four places of slaughter at the rings: the owner slaughters, a kohen receives with a bowl of silver or gold, runs it to the head of his row; eight men pass it on by hand, a full one for an empty one, and the last casts it once toward the base at the north. Hallel and the flute; hooks, and two men with a staff on their shoulders; the fats on trays to the marble tables, up the ramp and into the fire. The gates open and they go out. | Pesachim 5:5–10, 64a–65b; KP 1:9–16; Arachin 2:3 | Four places and eight men to a row, a wave every 24 s or so; the rows N–S, silver at x 217, gold at 225; which hook; a flaying told in two minutes; the trumpeters' place; the same twenty figures come again as other families |
| `ep-washing` | The channel is stopped, a sheet of water rises over the south of the court, and runs off when it is opened. | Pesachim 5:8, 64a; KP 1:15 | The part of the floor shown; the depth |
| `ep-going-out` | Families go down the fifteen steps, each with the Pesach in its hide on his back. | Pesachim 65b, 5:10 | — |
| `fest-table-shown` | Four kohanim bring the table with its loaves to the opening of the Ulam, on poles on their shoulders, and hold it up. | Chagigah 26b; poles: Shemot 25:27–28 | The hour, the day, the number of men, that poles were used, how far it was brought |
| `omer-brought`, `omer-prepared` | Three men with three baskets, the ears poured out, three beat them with reeds; the pierced pipe turned over a fire, the grain spread in the wind, the hand mill, the sifting; torches. | Menachot 10:1–4, 66a–b; TuM 7:11–12 | The place, between the altar and the platform; the number of workers; thirteen sieves are thirteen fillings of the mill with ten sieves waiting beside the sifters |
| `omer-waving`, `omer-handful` | Oil and frankincense on the flour, the waving with both hands under the vessel, near the SW corner, the handful, salt on the altar's top (Menachot 21b), the fire; ten kohanim eat what is left. | Menachot 10:4, 61a–62a; TuM 7:12 | What is left is eaten as small loaves, at once |
| `shavuot-loaves` | The two loaves, then two living lambs on the waver's forearms with the loaves on them; later the loaves with a breast and a thigh of each. | Menachot 5:6; TuM 8:11 | He stands east of the altar (as other wavings); the two who led the lambs take them on their forearms and lay them on his, two more lay the loaves on, take them off and hold them between the wavings; he waves both lambs at once (TuM allows one by one); loaves put on them |
| `shavuot-bread-animals` | A bull, a ram, seven lambs and a goat of the bread, with the musaf's own staging. | TuM 8:1 | A musaf round holds one ram: the second is not shown. The two lambs' own slaughter is not shown |
| `shavuot-loaves-divided` | The High Priest takes one loaf; pieces of the other are given out one by one, sixteen men for the twenty-four watches. | TuM 8:11; Sukkah 5:7 | The place |
| `shavuot-bikkurim` | The ox with gilded horns and an olive wreath, a flute, three companies of six, baskets of willow (doves tied to the sides), silver and gold; officers come out; each lifts his basket to his shoulder. | Bikkurim 3:2–8; Rambam Bikkurim 4:16–17 | They come from the southern gates; numbers; the ox stays on the Mount |
| `shavuot-bikkurim-court` | Levites sing Psalm 30; eight men stand with the basket on the shoulder, take it down, and wave it with the kohen's hands beneath; set beside the altar, bow, go out. | Bikkurim 3:4–6; Rambam Bikkurim 3:10–14 | The declaration is not heard, only told; where in the court they stand |

Built on the way: `pour_high` (a jug or bowl tipped into a vessel another man holds before him; `pour_out` pours at the height of
a ledge, which here ran under the vessel); the miller's hands follow the peg (`MILL`, the arms' reach decides it); the ox before
the first fruits is the prepared bull with its horn vertices made gold and the wreath merged in from the procedural build
(`animals.js` `crown`, `B.wreath`). The two loaves are looked at from the roof itself: from the court of the Mount, 8 m below,
they are dots. The families of the western rings come in south of the rings and those who carry a lamb away go by the north, so
that nobody walks through anybody.

After the merge of the corrected actions (`actions-real.md`):
- The fats of the Pesach belong to the altar's fire from the kohen's hands on: `groupPart` calls `layThrown` when the day is
  planned, for all three groups, so a jump of the clock finds them burning. He goes back with the empty dish.
- A knife lies ready at each ring and a flaying knife at each hook and staff; each man takes it up and lays it back. ⚙ where.
- The smooth staffs lie on the floor (Pesachim 5:9). The lamb is laid by the staff, the two lift both to their shoulders, and
  lay them down again after the flaying. The lamb is tied in its hide on the floor and then slung (65b). ⚙ the order of hands.
- The omer's handful: `take_handful` (the hand comes from above the deep vessel's rim) and `lay_handful`, opened over the vessel
  the second kohen holds (Zevachim 6:1). `PINCHED` in `contents.js` names what the right hand alone lets go of, by clip.
- The first fruits are waved with `wave_basket`: held by the rims, the kohen's hands beneath (Bikkurim 3:6). With plain `wave`
  the basket lay on its side, and only a view from the side showed it: look at every held thing from its side.
- A pose with the grip `palm` draws what is named FIRST in `props`, in the clip's own hand: `[V, null]`, not `[null, V]`, or the
  vessel is not drawn at all.
- `HELD_VESSELS` has the trumpet, flute, knives, limbs and the omer's things too: on low, LOD 2 begins about 3 m away, and a
  trumpeter raised empty hands.

- Tour stops that wait for a moment inside a seasonal event say `find: { event, min, lead: 0 }`: the scenes run in plain minutes
  from their event's start, and "d8.814" was half a minute off a year later. The stop's `t` stays right for the first date.

Not staged, and told as out of sight or not told: the reaping in the field, the market of new grain, the seder in the city,
the craftsmen in the streets, the baking of the two loaves on the eve, the shabbat-only waiting of the three companies on
the Mount and the Chel (Pesachim 5:10), the festival's own shalmei simchah as such (individuals' offerings run instead).

## Sukkot: what is built (g10)

Files: `src/sim/choreo/sukkot.js`, `src/sim/choreo/g10/` (`sukkot.js` the water and the willows, `simchat-beit-hashoeva.js` the
nights, `four-kinds.js` the lulav in the crowds' hands), `src/people/sukkot.js` with `sukkot-clips.js` and `sukkot-props.js`
(loaded with the scenes, so an ordinary day carries none of it). Tours: `src/tours/data/` `sukkot`, `simchat-beit-hashoeva`,
`hoshana-rabba`, `shemini-atzeret`.

| Scene | What is seen | From the sources | Reconstruction ⚙ |
|---|---|---|---|
| Water Gate | one kohen with the golden flask, two trumpeters, the people behind him with their lulavim | Sukkah 4:9; Shekalim 6:3 | where each stands; the people's lulavim here (Sukkah 41b: carried all day) |
| Shabbat | nothing comes through the gate: the water waits in a chamber and is brought up from there | Sukkah 4:10 | which chamber |
| Pouring | up the ramp, left, the flask emptied into the western bowl while the wine of the morning tamid runs into the eastern | Sukkah 4:9; Rambam TuM 10:6–8 | the minutes |
| Lulav | the people in the court hold it on the right and the etrog on the left, and wave at three places of the Hallel; the men of the ma'amad in the northern strip take theirs up from beside them just before it; none on Shabbat | Sukkah 3:9; 41b; Rambam Lulav 7:9–13 | the moments in the Hallel, whose words are not in the sound |
| Willows | branches of eleven amot stand on the yesod, bent over the top, until sunset | Sukkah 4:5; Sukkah 45a | only on the north and the west: the yesod is a full amah wide only there (Middot 3:1) |
| Circuits | kohanim with lulavim, once; on Hoshana Rabba seven times | Rambam Lulav 7:23 (Sukkah 43b: disputed, with the willow or the lulav) | that they are kohanim; about two minutes a round |
| Children | put down their lulavim and eat their etrogim | Sukkah 4:7 | — |
| Lamps | sixteen young kohanim, one to a ladder, with jars of 30 log; then the wicks lit with torches | Sukkah 5:2–3; 52b | four lampstands and their places; the form of the stand; four men with burning torches from whom the others light; a fifth by the wick makers |
| Dance | elders with torches; eight torches thrown by one of them for a minute, one minute in and then every three | Sukkah 5:4; 53a; Rambam Lulav 8:14 | the figures of the dance; how often |
| The people | the men stand in rows round an open floor and only watch; the women above in a full row at the parapet, seen from the waist up | Rambam Lulav 8:14 ("all the people, men and women, come to see and to hear"); Sukkah 51b–52a; Middot 2:5 | the rows; open to the west and the east; a step of two tefachim along the parapet, ten tefachim of it left |
| Levites | four rows on the fifteen steps: lyres, harps, singers, cymbals, flutes, two trumpets; they stay till the two priests have come down between them at cockcrow | Sukkah 5:4 ("instruments without number, on the fifteen steps") | the rows, how many of each, the open way in the middle |
| Cockcrow | three blasts at the gate, on the tenth step and in the court, on to the east, the turn to the west | Sukkah 5:4 | "tenth step" counted from the top (undecided, 53b); two more stops on the way |

Not staged: the drawing at the Shiloach and the way up (outside the walls); beating palm branches on the ground (Rabbi
Yochanan ben Beroka's view, Sukkah 4:6); the kidah of Rabban Shimon ben Gamliel; the pelting with etrogim, the hidden willows
(told in the tours as things that happened once); the king's blessing and Hakhel. The words of the Hallel, the songs of
ascents and the songs of the dancers are not in the sound, and no caption or tour says they are heard. The flute, the
strings, the cymbal and the trumpets are.

Lessons: a set stands only where people's paths leave it clear, for it is no collider. `Script` steps do not inherit props:
give them on every step. A torch in the air is a free prop whose `object3D` is posed by hand (`userData.posed`). On low the
crowds and the band are thinner (`lean`), never the men who act. The ma'amad's men belong to ketoret-morning: g10 hands their
state a `hold` on the festival (`maamadLulav`), so no second crowd stands in their place and other days pay one test. Till then
the lulav and the etrog lie beside each man, clear of him when he falls on his face.
The willows of the west side stand before the first man of the north side begins, at the same second with few men or many: a tour's
stop stands by the north-west corner and sees him from his side. A torch in the air (`torch_thrown`) burns larger than one in a hand,
or eight of them do not read as fire at night. The north file sends its first
man to the far end, so the last sets his down beside the visitor. The night's onlookers are crowds at given places (`standing`), the front
rows first, so a short budget thins the back; `coarse: 0.5` draws them at the next level of detail sooner. Medium against
the thin court of before (960×540, six views, SwiftShader): 368 people for 197, triangles of the frame +5 % on average (the dance +10,
the steps +11, among the rows +14, the whole court −7), draw calls ±2 %; low about 230 for 140, inside its budget of 240. Not measured on a GPU. Tour stops: check with `tourcheck.mjs --world`, find places with `viewfind.mjs`.

## Rosh Hashana and Yom Kippur: what is built (g9)

Files: `src/sim/choreo/g9/` — `rosh-hashana.js`; `yom-kippur.js` (the module), `yom-kippur-plan.js` (the whole day put
together from the parts), `yk/stage.js` (`Cast`: both Script classes on one figure, in absolute minutes; pools, pairs, things
that lie), `yk/tamid.js`, `musaf.js`, `heichal.js`, `roof.js` (the immersions), `service.js` (the bull to the emurim),
`out.js` (the goat's way, the bodies, the wool, the reading, the crowds), `eve.js`. Props: `src/people/yk-props.js`.
Nothing of it is loaded on a day that has none of its events. Tours: `rosh-hashana`, `yom-kippur` in `src/tours/data/`.

The High Priest is ONE itinerary a garment: a gold one and a white one, exchanged behind the sheet. `ctx.__ykHeichal` hands
the morning and afternoon incense and the lamps to `ketoret-morning`, which owns the Heichal's smoke and lights; `song.js`
and `tamid-morning.js` leave out the men whose part he takes.

| Scene | What is seen | From the sources | Reconstruction |
|---|---|---|---|
| `rh-new-moon` | Two witnesses are asked one after the other, the second waiting apart; "Sanctified!" and the people's answer. | Rosh Hashana 2:6–7 | The court (`sanhedrin.js`, seated from the event's start) sits in the Chel, where it sat on festivals (Sanhedrin 88b). Beit Yaazek (2:5) was in the city |
| `rh-shofar` | One shofar with gold at its mouth between two trumpets, at the head of the fifteen steps; they begin together, the trumpets stop first and are let down while the shofar goes on. Three times teki'ah, teru'ah, teki'ah. | Rosh Hashana 3:3, 4:9, 27a | The place and the hour; the lengths in seconds, the pitch, and the teru'ah as nine short blasts |
| The night | He sits with the sages in Lishkat Parhedrin; young kohanim snap their fingers, he stands on the floor. | Yoma 1:6–7 | — |
| Five immersions | A sheet is held up on the roof (first by the Water Gate, four times on the Parvah's roof). He goes behind it in one dress and comes out in the other; garments are handed in, water is poured from a golden jug over his hands and feet. **What is behind the sheet is never drawn.** | Yoma 3:2–6, 7:3–4, 31a | How the sheet was held |
| The two temidim, the musaf | He makes the cut and another completes it; he receives, throws, goes up the middle of the ramp and casts every part; the empty dish goes back to its bearer. | Yoma 3:4, 4:5; Rambam AYK 4:1–2 | The limbs of the bull that two or three carry are lifted by them as he stands with them |
| The bull, the lots | The bull stands head south, face west; two confessions with the falling on the face; the box, two lots of gold, the wool on the one's head and at the other's neck. The goats are alike in coat and size. | Yoma 3:8–9, 4:1–3, 6:1 | The order in which the men stand |
| The incense | Coals with the long gold pan, two handfuls into the ladle, the way between the curtains (the outer pinned at the south, the inner at the north), the pan set on the stone, the hands filled again, the smoke staff and the room filling. He goes out backwards. | Yoma 4:3–5:2; 47b, 49b, 52b–53a | How he fills his hands again from the ladle (49b tells of it) |
| The blood | Stirred on the fourth step; once up and seven down before the stone and toward the curtain, bull and goat (the drops fall to the floor short of the curtain: "toward the curtain", not on it, Yoma 57a; R' Elazar b. R' Yose saw drops on it in Rome); mixed; the four horns from the north-east, walking round; seven on the top; the rest on the western base. | Yoma 5:3–6 | — |
| The goat sent away | The third confession; one man leads it down the steps and along a wooden ramp on posts to the east gate, the great men beside him. | Yoma 6:2–4 | The ramp's place, height and rails. The road and the cliff are told, not shown |
| Emurim and bodies | The parts taken out into a dish; the bull on two poles with four men, the goat with two, out by the north. | Yoma 6:7; Zevachim 12:5–6, 106a | The gate. The burning is out of sight |
| The signal | People look east; the wool at the Ulam's door turns white as cloths are waved. | Yoma 6:8, 67a | The Mishnah has it at the Heichal's door and the Gemara also at the Ulam's (67a): the outer place, where it is seen |
| The reading | The scroll from hand to hand, he reads standing, holds it to his heart, says the rest by heart, blesses. | Yoma 7:1 | — |
| Going home | In his own clothes, with a staff, the people round him, out by the Chuldah gate. | Yoma 7:4 | The way |

What is thrown on the pile is the altar's fire's from the hand on (`sim/lib/throw.js`): `yom-kippur.js` hands it every
throw of the day, `g7/stage.js` those of a musaf's bull groups. The g3 Script does not split a toss by itself: split it
at `LET_GO` and note it in `.thrown` (`yk/musaf.js` `take`).

Between the parts he waits: the Mishnah leaves two gaps, for the goat to reach the desert (6:8) and for the hour of the
afternoon tamid. He sits in the Gazit in the second ⚙.

Not staged, and told as out of sight or not told: the cliff, the booths, the burning, the feast, the Name (never sounded),
Psalm 29 in the afternoon of Rosh Hashana.

Checks: `node src/people/dev/actions-check.mjs --date 2027-10-11 --from 270 --to 1080 --step 3 --list --only yk-` runs the day
without a browser and lists what slides, glides, appears or is poured from an empty vessel.
