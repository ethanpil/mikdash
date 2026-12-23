# Actions made real (hands, vessels, what is in them, and feet)

The user's report: a priest's bowl went through his body as he walked, he carried it empty, and his pouring was a
pretence; at the incense he "just holds his hands on the fire" and slid over the floor; the offering's parts floated;
the Levites' hands slid through their instruments. The fault was general: a pose was a gesture, a prop was tied to a
swinging hand, and nothing was ever in a vessel. The rules below now hold for every rite, and a check walks the whole
day to find where they do not.

## 1. How to stage an action (for anyone who writes a rite)

**What a vessel holds** is part of the prop's name (`people/contents.js`):

| name | meaning |
|---|---|
| `mizrak_silver:blood/0.8` | four fifths full; a liquid stays level, grain and coals lie heaped |
| `mizrak_silver:blood/0.8>0.4` | emptied over the release of the pose (pour, throw, sprinkle …), its drops on their arc |
| `…>0.4@247.1,336,19` | and landing at that place (site amot), where it leaves a mark: use `landing(str, X, Y, Z)` |
| `mizrak_silver:none` | empty, and to stay so |
| `mizrak_silver` | left to the staging: `fitVessels` fills it at a `receive` and shares it over the casts that follow |

Substances: blood, wine, water, oil, incense, flour, salt, ash, coals, coins. In the bare hands: `handful:<what>` (both
palms), `palm_oil`, `palm_blood` (the left palm). Compare prop names through `baseProp(name)`, never with `===`.

**How a thing is carried** follows from the thing (`PROPS[k].poses`): ask for `stand` or `walk`, or leave the pose out, and
the bowl, jug, pan, knife, trumpet, staff, limb … gets its own hold (`hold_bowl`, `hold_jug_walk`, `carry_limbs_walk` …),
the arm still and clear of the body, the other arm swinging. A new prop that is carried about needs a line there.

**Taking up and putting down.** `reach_down` (floor) and `reach_table` (table): phase 0 to 0.55 going, 0.55 to 1 coming
back, the prop changing at 0.55; the fitting grip (`_pan`, `_kaf`, `_limb`, `_limbs`, `_tool`) is chosen from the prop.
`restOf(prop, pos, heading, z, table)` gives where the thing lies then, for the free prop that must be seen there;
`standFor` the other way round. A script that simply changes props while a man stands gets the reach put in for him
(`dressSteps`), and what he will take up again is drawn beside him meanwhile (`Actor.setLaid`).

**What is drawn in which hand** is decided in one place, `inHands` (`people/props.js`), and the check reads it: a name in a
script is not yet a thing on the screen. A pose of the left hand alone (`…_l`), of both (`…_2`), and a pose that needs both
hands for one thing differ; two things in a two-handed pose need a `poses2` line for the first of them.

**From hand to hand.** `handOver(from, to, prop, { pose, prop2 })` in `g5/plan.js`: two men `apart(a, b)` = 1.1 m, facing,
`give` (a thing in the fist) or `give_limbs` (on the palms), the prop changing at `GIVE.at`. The taker of a hot pan or a
vessel from below: `give_out`.

**Casting and pouring.** `throw`, `pour` (a ledge's height), `pour_low`, `pour_out`, `pour_pan`, `toss` / `toss_limb` /
`toss_dish`, `sprinkle`, `daub_horn` (the finger on the altar's
horn; `daub_horn_low` on the golden altar's), `let_fall_2` (a meal-offering's handful, from the closed right hand), `sprinkle_palm`, `anoint_ear|hand|foot|head`. What a
hand lets go of leaves it at `RELEASE[clip]`; from a dipped finger the drops leave when the vessel is named with `>`
(`flicked`). Limbs leave the hand to the altar's own fire (`ctx.altarFire.lay`), which
draws the flight, the landing and the burning.

**A small thing** (coins, the seal): the one holds it out on his open palm (`give_palm`, up by 0.15 of the clip, down from 0.85), the
other's hand comes over that palm (`give_on_palm`, `_l` for the left) and is on it at 0.5: there the prop changes. Both stand
`GIVE.apart`, face to face. Give both men's steps the same minutes (`chambers-daily.js` `palm` / `onPalm` / `passJugs`). The seal is a
stamped button of clay (reconstruction: its material is not recorded).

**The chambers' own poses and things** (`people/chamber-clips.js`, `people/chamber-props.js`) join the people system after the first
view: a choreography that uses them calls `addChamberPeople(ctx)` when it plans, or its figures stand with idle hands. What lies on a
table, a floor or a hearth is a `Bench` item (`g4/bench.js`): `lie(name, X, Y, Z, heading, from, to)`; `reachStep(it, clip, …)` returns the
minute the hand lets go, which is the `from` of what it puts down and the `to` of what it takes. `atHand(at, h, side, ahead)` is where the
hand comes down; `liftFor(height)` the lift for a stack. A man sits by `stand(…, { pose: 'sit', at: seat, ease: 0.045 })`.

**The well and the laver's wheel** (`world/rope.js`, `world/courts/well-plan.js`): the rope winds on the drum as it leaves the well (`Coil` on the wheel,
`Span` to the load), the pail rises by the wheel's angle, a Levite takes it at the mouth and empties it. The length drawn, the turns and the
minutes follow from the depth and the drum; nothing is played for longer than it takes.

**Gates** (`sim/lib/leaf.js`): a leaf is as far open as the man at its ring has drawn it. The gates and the men read one plan:
`openTwo` / `shutTwo` for one man at two leaves, `ringPhase` for his clip, `lockStep` for the key. The northern gates are opened and
locked from within by a kohen with the keys (Middot 1:9), the others by their Levite; the bars are not shown. The small doors
(the wicket, the chambers') still open to whoever passes, without a hand on them.

**A knife in the left hand** while the right lays something down: the `_2` of a pose (`lift_5_2`, `carry_hide_2`). A hide over the
shoulder is its own shape (props.js `hideOver`), the right hand on what hangs before him.

**The Golah wheel** (`crank`): the phase comes from the wheel's angle (`CRANK.phaseAt`). One spoke comes down in half a cycle; the hands take
turns to take it at the top, and the free one goes up at once to the spoke the other is pulling and helps. One hand is always closed on
a spoke, for more than half of the turn both.

**The incense**: `reach_down_kaf`, `give_out` / `give`, `cup_hands` + `handful:incense/…`, `pour_pan`, `spread_coals`,
`lay_incense`, `scoop_ash` (`g3/morning.js`, `g3/afternoon.js`), beds on the golden altar: `coal_bed`, `incense_bed`.

**Tempo.** A gesture staged over more time than a man needs is played at his pace and he stands for the rest
(`gesturePhase`). A phase function overrides that: then give it its true length (its clip's `rate`).

**Feet.** A path may be anything; the feet follow it. `people/footwork.js` holds the bearing foot to the floor while a man
turns, shifts or starts; `Itin`'s `out.mf` and `Route.laneAt` give the metres a man in the outer or inner lane has really
walked, and the stride follows those, not the leader's. Turning is limited to what a man does; whoever would be carried
faster than he can walk is a fault of the script and is reported.

**The lyres** (`people/lyres.js`): the kinnor (ten strings) and the nevel are built as instruments with a sound-box, two
arms, a yoke and tuned strings, held against the body by a strap, and the clips are written in the instrument's own frame:
the right hand's finger is on a named string at the pluck, the left behind the strings damps, each player from his own
bar. `play_kinnor`, `play_nevel` (and the seated ones).

## 2. The checks (no browser)

- `node src/people/dev/actions-check.mjs --date <d> [--only text] [--json file]`: all rites of a day, every 4 seconds, each
  man's pose worked out. It lists: slide, glide, turn, fast, swing, empty, nowhere, undrawn, tempo, appears, unseen, through (the
  head of the file says what each means). Look at the number of samples too: a choreography that fails to load is silent
  otherwise. `node-sim.mjs` runs the simulation without a browser and must send `firstFrame`: seven choreographies plan
  only after it.
- `node src/people/dev/touch-check.mjs --date <d> [--only scene] [--clip regex] [--ok] [--json file]`: does the hand, the tool, the
  vessel MEET what it works on? The day runs on the built world (`world-node.mjs`: the app's own builders in Node, about 2 s, moving
  parts included), and each act is measured at its moment of contact against the building, the props, the beasts and the other
  men: gap, deep, bare, apart; things that float, sink or hang; men off the floor; acts of over 20 s in which nothing changes. A
  new clip that works on something needs a line in its `WORK` table. What it cannot judge it lists as such. About 2 minutes.
- `node src/people/dev/feet-check.mjs [--raw]`: the drift of the bearing foot, frame by frame, with and without footwork.
- `node src/people/dev/props-build.mjs`: every prop at every level and grip is built (a builder that throws stops all the
  figures at the moment the prop is first shown).
- `propcheck`, `covercheck`, `layercheck`, `eyecheck`, `walk-variants-check` as before.

## 3. Before and after

Samples with a fault, one day each, every 4 s (about 2.1 million figure samples a day).

| fault: samples (kinds) | weekday before | weekday now | Friday | Shabbat | Shabbat, Rosh Chodesh | Yom Kippur | Chol HaMoed Pesach |
|---|---|---|---|---|---|---|---|
| swing | 63481 (203) | 0 | 0 | 0 | 0 | 0 | 0 |
| empty | not measured | 0 | 0 | 0 | 0 | 0 | 0 |
| nowhere | not measured | 0 | 0 | 0 | 0 | 0 | 0 |
| undrawn | not measured | 0 | 0 | 0 | 0 | 2 (2) | 0 |
| turn | 14184 (211) | 0 | 0 | 0 | 0 | 0 | 0 |
| glide | 79 (21) | 7 (1) | 4 (1) | 2 (1) | 4 (2) | 11 (2) | 10 (4) |
| fast | 938 (19) | 246 (15) | 216 (15) | 251 (15) | 269 (22) | 322 (12) | 346 (24) |
| slide | 6831 (78) | 2394 (81) | 2523 (97) | 2312 (65) | 2433 (98) | 2865 (71) | 3791 (140) |
| appears | 2687 (308) | 71 (15) | 118 (20) | 18 (15) | 17 (14) | 32 (27) | 188 (31) |
| tempo | 695 (51) | 51 (41) | 65 (38) | 20 (18) | 37 (36) | 33 (21) | 116 (61) |
| through | 1478 (294) | 12 (10) | 23 (16) | 35 (22) | 46 (32) | 45 (10) | 27 (15) |
| unseen | 279 (63) | 3213 (525) | 4295 (611) | 769 (309) | 1210 (458) | 884 (399) | 6619 (858) |

What is left under "fast" and "slide" is before footwork.js: frame by frame, with it, the bearing foot drifts more than 12 cm a second in 0.7 % of the frames
(7.8 % without). "appears" now counts mostly a dish that goes from "his thing" to "the thing in his left" without leaving the palm
(the flour while the handful is given), and coins from a purse.

"unseen" counts a hand that goes to a place where nothing is drawn (a chest, a cupboard, a store behind a door): most of it is
the kohanim's stores and the crowds' own belongings, and it is a list to read, not a fault count.

## 4. The rites, one by one

| rite | what was wrong | now |
|---|---|---|
| Tamid, morning and afternoon: the blood | bowl through the hip, empty, an empty throw | caught at the neck, carried level before him, cast from the bowl's lip to the north-east and south-west corners below the line, the marks on the wall, the rest poured at the southern base (Zevachim 5:4; Tamid 4:1) |
| The limbs | props floated on turned wrists | on both palms or one on each, the order of Tamid 4:3, set down on the ramp, salted, taken up and cast; the fire has them from the hand on |
| The incense, morning and afternoon | hands held over a fire | coals emptied from the silver pan into the gold, about a kav scattered (Tamid 5:5); coals heaped on the golden altar and spread with the pan's base (6:2); the dish out of the ladle, given to his friend, poured into both hands (6:3); laid on the coals from the far side to the near, as one sifts flour (Rambam TuM 3:8); smoke from what is laid; he bows and goes |
| Ash of the golden altar, the Menorah | gestures in the air | scooped with both hands into the basket (Tamid 3:9), the oil poured, the wick taken out and laid, the taper lit when it takes fire |
| Lifting of the ash at dawn | empty shovel | coals taken with the pan, carried, laid beside the ramp (Tamid 1:4) |
| Libations of wine and of water in the sets | dry jugs | wine from jug to bowl at the altar's cup, the jug empty after |
| Private offerings | knives that came and went, parts in the air | the knife brought, given to the owner, given back, laid on the marble table, taken for the flaying and carried off; the chatat's blood with the finger on the four horns (Vayikra 4:25; Zevachim 5:3); the breast and thigh from the kohen's palms to the owner's and back (Menachot 5:6); the handful of flour taken, laid in a vessel, salted, burned |
| The nazir's and the metzora's sets | the same, and oil that was not there | as above; the metzora's asham lifted live and waved; the blood in a vessel and in the palm; seven sprinklings of oil from the palm; ear, thumb and toe touched; the rest on his head (Vayikra 14:14–18; Negaim 14:8–10) |
| Levites' instruments, trumpets, cymbals | hands sliding through strings | see "the lyres"; the trumpet at the lips, the cheeks full while it sounds |
| Chambers and courts by day | empty scoops, endless pouring | one measure of water, flour, oil or coins at a time, from a vessel into a vessel |
| Night watch, gates | torches and men sliding at corners | each man's own metres; torches carried upright |
| Everyone who walks | slides at starts, corners, turns | footwork, own lanes, a real turning rate |

Reconstruction (⚙ in the code): where a source gives the act and not the hand: who held the knife before the slaughter, where
it was laid, which hand gives, where the log of oil stood.

### The altar's wood and ashes (Tamid 2:1–5)

The fault: the new pile grew by the clock while ten men tossed ten branches at it, and the visitor said that the wood appears
by itself. Now nothing lies on the altar that no hand let go there.

- `world/altar/wood-plan.js` (numbers only): which log rests on which; the order in which forks can take the night's pile
  down; which log a man at a given place can lay next.
- `sim/choreo/g2/woodwork.js`: the pile by the ramp, taking up a load, the places to stand, `layLoad`, `forkWork`,
  `shovelful`. The men's day is written with these, and each notes the minute and place at which something leaves a hand.
- `world/altar/wood-live.js` draws from those notes, as a pure function of the minute: the log lies in his hand, flies less
  than half a second and rests where it stays all day; what a fork strikes sinks into the coals; new wood is pale until the
  fire has charred it. It is one mesh per pile with its index in the order of laying, so growing costs no draw call.
- The evening's wood (`g1/plan.js woodTrip`) takes the place of four logs that burn away before it.
- The gizrin are boards an amah square (Zevachim 62b), in the hand and on the pile the same: one man brings two in the
  morning, after the second pile (Yoma 2:5, 33a); two men bring one each in the afternoon.

What the sources do not give, and is ours ⚙: 172 of the 272 logs are new each morning; 100 charred ones stay as the foot.
Forty-three loads of four billets and five of fig wood, one every 13 seconds, are more than his eight brothers can carry in
the time, so ten more of the watch come out of Beit HaMoked. A log goes 0.9 m from the hand (median), 1.9 m at most for nine of
ten, 3 m for the farthest: those in the pile's middle are tossed, not laid.

Check: `actions-check.mjs` has the kind `itself` (a log, board or shovelful with no man letting it go at its minute and
place, or the other way round); it must be 0.

### Every hand on its thing (the outer altar's rites)

`node src/people/dev/touch-check.mjs --date D [--only owner] [--from m --to m] [--ok]` places every figure of a day with its real
clip and its prop's geometry in the built world and measures, at the moment each action says it touches, how far the palm, the
blade, the prongs or the held thing is from what it is meant to touch: `gap`, `deep` (in it), `bare` (an empty hand that
should hold something), `apart` (two who hand over, not together), `floating`/`sunk`/`hangs` (things set down), `stands` (feet),
`long`, and what it cannot judge under `not judged`. A gap that remains needs an explanation, not a wider tolerance.

What the rites at the slaughter place and the altar share, so that all of them are the same act:

- `g2/carcass.js`: `slayStand`, `receiveStand`, `holders` round the bound beast; `flayStand`, `takeStand` before the hook;
  `hungItems` (each part that a man has taken is gone from what hangs). `g5/beast.js` does the same for the Tracks.
- `g2/blood.js`: `altarCorner`, `southernYesod` (where he stands, where it lands, what stays there), `thrown`.
- `g2/rinse.js`: the innards on the marble table, water poured, rubbed, laid in the dish again.
- Reaches: `reach_down` floor, `reach_table`, `reach_low` (1 amah), `reach_hook_limb(s)`; the ending says how the thing is held
  (`_limb(s)`, `_pan`, `_kaf`, `_tool`, `_cage` by its ring, `_body` a whole carcass). `restOf`/`standFor` give the place.
- Beasts that are led to the slaughter are all at scale 1: the hands, the knife and the pieces are fitted to it.
- `kindle_low` puts a brand in among the wood; `stoke_low(_walk)` moves with the fork what lies on the altar's floor.
  `mindFire` for a man who only watches a fire: some strokes, then he stands; `forkWork` only where each stroke breaks a log.

## 4b. The festivals and the Mount, looked at again

- A clip is baked for a rig only if the rig is listed: the men's rigs carry the service clips, women and children only
  `SERVICE_ANY`, and `SERVICE_ALSO[rig]` besides. A pose a rig lacks falls back to `stand` without a word, and the checks in
  node do not see it (they read the clip's function, not the rig's own set): women put coins into the chests with their arms
  at their sides. After giving a woman or a child a new act, look at it in the browser.
- What hangs below the hand (a cage, a pot, a carcass) is set down with `reach_down_6`, `_10`, `_20`: the hand stops that many
  centimetres higher. `PROPS[k].poses.reach_down` names it, so scripts still say `reach_down`.
- `PROPS[k].poses2` names the clip for a prop that goes with another in the left hand (matzah and bowl).
- `actor.aloft = true` puts out the shadow under a figure that is carried or stands on a ladder.
- What passes from one man to another is seen on its way: the lamb's fats (`eimurim_held`), the wicks, the meat in the cauldron.
- A man who waits (`walkAt`'s `wait`) has nothing in his hands unless the wait says so.
- Before `reach_down` or a kneeling act he turns, in a step of its own; a turn inside the bend swings the hand past the thing.

## 4c. The outer altar and the slaughter place, looked at again

- Two men at one thing stand `GIVE.apart` (1.1 m) from each other at the SAME height, on the ramp too: a bearer a step lower
  leaves the hands 0.3 m apart. Each kind of man has his own dish and goes away with it empty.
- The Kohen Gadol leans on the parts (Tamid 7:3) while the first bearer holds them out: `semichah_parts`, both palms on what is held.
- A part leaves the hook at the minute a hand takes it, so the carcass's states follow the order of the takes, not a clock of their
  own (g2/carcass.js; `carcass_cut5f`: the neck before the right flank).
- What lies on a floor or table is taken by the right hand and passed across (`change_hands`), even when it is then carried in the
  left. In a reach to the floor the left forearm is drawn up, or a bowl in that hand goes into the stones.
- A thing two men use in turn is laid down by the first standing where the second will stand (`standFor` / `restOf` from one
  place), or it jumps when it leaves his hand.
- What several choreographies bring to one place has one keeper: the hides at the Parvah lie in g4/hides.js's heap, whoever brings them.
- The pestle of the house of Avtinas ⚙ (bronze, 44 cm) leans in the mortar until both hands take it; the event is on no day's clock.
- `node src/people/dev/touch-check.mjs --date D [--only owner]` measures all of this. What it still prints and is right: the first
  sample of a pose while he turns, a give a moment after the thing has passed, a two-part take (it measures the right hand while
  the left takes the second), palms held out while the Kohen Gadol leans.

## 5. What remains

- On Yom Kippur the knife held beside the innards' fat is not drawn for about four seconds (minute 522.8).
- One todah party more than before finds no free place on 22 December, because the handling now takes its time.
- For a moment (09:16 on 15 June 2026) two parties stand at one marble table's place; on Rosh Chodesh at 08:35 one of the
  bull's bearers passes 0.3 m from another (so before this work too).
- The hide on the shoulder hangs, but does not sway with the step.
- Israelites and kohanim pass the small doors of Beit HaMoked without touching them; the wicket stays open between men less than a minute apart.
- The limbs' and vessels' weight is not acted: arms do not tire or give.
- The first pictures of the incense and of Yom Kippur inside the Kodesh were almost black: a fault of the pictures, not of the
  hall. A test must place the VISITOR (`ctx.player.setMode('fly')`, `teleport`, `setLook`), not the camera alone, or the
  exposure is that of the place where the visitor stands. Measured at five places by the golden altar, low and high: bright.
- The incense's smoke (render/fx/materials.js, kind 1) is a neck that opens into folded sheets; before, its noise was stretched
  20 : 1 and read as bars of light.
- Nobody has compared the hands on the lyres with a player's.

## In the Kodesh and on Yom Kippur (golden altar, Menorah, bread, lots)

- Turn before you touch: a script turns a man over 3 s, a reach is down after 1.5 s. `reach()`, `give()` (g9/yk/stage.js) and
  `setDown()` (g3/morning.js) turn in 1.3 s; the lots hung in the air beside the goats because he was still turning.
- The vessels' amah of five tefachim holds for the golden altar too, by both opinions (Kelim 17:10; Menachot 97a): 40 × 40 × 80 cm.
  Its horns lie within that height ⚙, so its plate is 72 cm up; coals, incense, spreading and daubing stand on `params.topZ`.
- The stone of the Menorah has three steps and no measure in the sources (Tamid 3:9; Rambam BhB 3:11): steps of a tefach ⚙ bring
  the row of lamps to the chest of him who tends them.
- A thing with no flat foot stands in something: the basins on Yom Kippur's golden stand sit in its ring (`mizrak_*_set`). On the
  ground a mizrak lies on its side.
- What is carried in the air has no contact shadow (`actor.aloft`): the bull on its poles had a dark patch in the air under it.
- The lots are drawn on the goats' heads, the wool on head and neck; he works at both with the arm's length kept (0.59 m).
