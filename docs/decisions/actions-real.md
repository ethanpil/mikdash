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

**From hand to hand.** `handOver(from, to, prop, { pose, prop2 })` in `g5/plan.js`: two men `apart(a, b)` = 1.1 m, facing,
`give` (a thing in the fist) or `give_limbs` (on the palms), the prop changing at `GIVE.at`. The taker of a hot pan or a
vessel from below: `give_out`.

**Casting and pouring.** `throw`, `pour` (a ledge's height), `pour_low`, `pour_out`, `pour_pan`, `toss` / `toss_limb` /
`toss_dish`, `sprinkle`, `daub_horn` (the finger on the altar's horn), `sprinkle_palm`, `anoint_ear|hand|foot|head`. What a
hand lets go of leaves it at `RELEASE[clip]`. Limbs leave the hand to the altar's own fire (`ctx.altarFire.lay`), which
draws the flight, the landing and the burning.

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
  man's pose worked out. It lists: slide, glide, turn, fast, swing, empty, nowhere, tempo, appears, unseen, through (the
  head of the file says what each means). Look at the number of samples too: a choreography that fails to load is silent
  otherwise. `node-sim.mjs` runs the simulation without a browser and must send `firstFrame`: seven choreographies plan
  only after it.
- `node src/people/dev/feet-check.mjs [--raw]`: the drift of the bearing foot, frame by frame, with and without footwork.
- `node src/people/dev/props-build.mjs`: every prop at every level and grip is built (a builder that throws stops all the
  figures at the moment the prop is first shown).
- `propcheck`, `covercheck`, `layercheck`, `eyecheck`, `walk-variants-check` as before.

## 3. Before and after

Samples with a fault, one day each, every 4 s (about 2.1 million figure samples a day).

@@TABLE@@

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

## 5. What remains

@@REMAINS@@
