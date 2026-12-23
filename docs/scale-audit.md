# Is everything to scale?

An audit of the places, the vessels, the things in men's hands, the beasts and the men, in three layers: the site's data
against the sources, the drawn world against the data, and each thing that is carried against both. The check that made the
tables is `src/world/dev/scale-check.mjs`; run it after any change of size:

- `node src/world/dev/scale-check.mjs --all` — data and things in hand (a second, no browser);
- `node src/world/dev/scale-check.mjs --built low,high` — the world as it is drawn as well (a browser, some minutes;
  `--keep DIR` keeps the triangles for the next run, `--md FILE` writes the tables below).

It fails when something is more than 3 % off a size a source fixes, breaks a bound a source gives, or is drawn more than 3 %
off `site.js`. What differs and needs a decision is listed in its `KNOWN` and below, and does not fail.

## Measures

An amah is 6 handbreadths, a handbreadth 4 fingers; the default amah is 48 cm, so a handbreadth is 8 cm and a finger 2 cm.
Volumes follow from the same amah: forty se'ah are an amah by an amah by three (Yoma 31a), so a se'ah is 8.29 l, a kav
1.382 l, a log 0.346 l, a tenth (issaron, 43 1/5 eggs = 7.2 log) 2.49 l, a letech 124.4 l. How a vessel's volume is found:
the inside its contents are drawn in is summed as slices of cones; a vessel without one is cut in 80 level slices, each
measured in 24 directions from its axis to the first wall. The drawn world is measured by lines through its triangles.

Which amah for the vessels: R' Yehudah gives the building six handbreadths to the amah and the vessels five; R' Meir gives
all of them six, except the golden altar and the horn, ledge and base of the outer altar (Kelim 17:10; Menachot 97a). The
project follows R' Yehudah for the outer altar (all six), for the table (10 by 5 handbreadths, 1½ short amot high) and for
the bread. It does not yet follow him for the golden altar: see below.

## What was wrong and is mended

Nothing in the drawn world was off its data. These things in hand were off their measure (`src/people/props.js`,
`sukkot-props.js`, `contents.js`; the grips, what they hold and the poses that name their necks were moved with them):

| Thing | Source | Was | Is |
|---|---|---|---|
| The golden water flask of Sukkot | 3 log (Sukkah 4:9) | 1.70 l | 1.04 l |
| The jar of oil for the lampstands | 30 log (Sukkah 52b) | 15.1 l | 10.4 l |
| The teni | 2½ kav (Tamid 3:6) | 4.38 l | 3.46 l |
| Fine flour in its bowl | a tenth to each bearer (Bamidbar 28:5) | 1.71 l | 2.49 l |
| The tenth measure with its heap | a tenth, heaped (Menachot 9:1, 9:5) | 2.68 l | 2.48 l |
| The kaf | 3 kav (Tamid 5:4) | 3.93 l | 4.15 l |
| The nazir's twenty cakes | 6 2/3 tenths, a third of one each (Menachot 7:2) | 13 cm across | 23 cm across |
| Loaves of the todah | a tenth to a leavened one, a third to the others (Menachot 7:1) | buns of 8–9 cm | 29 cm and 24–30 cm |

The nazir's basket, now full size, is carried in both arms: on the shoulder it stood in the man's head, before as well.
The loaves of the todah are not carried in any rite at present; only the card and the test row show them.

## Proposals: what differs and was left

(Since this audit the golden altar, 5 hands to its amah, the Menorah's stone and the bread's table were corrected; `scale-check.mjs --all` prints
the present table. The soreg's height still waits for a decision.)

They touch places, the vessels of the House or the baked light, so they need a decision. The most serious first.

1. **The golden altar is a fifth too large.** It stands 1 by 1 by 2 amot of six handbreadths: 48 by 48 by 96 cm. Both opinions of
   Kelim 17:10 (Menachot 97a) give it five: R' Meir names it as the exception, R' Yehudah gives five to all vessels. So 40 by 40
   by 80 cm: `GOLDEN_ALTAR = [5/6, 5/6, 10/6]` in `site.js`. The Rambam (Beit HaBechirah 3:17) writes only "an amah by an
   amah". The coals and the incense on it, the hands of the men who serve it and their tour stops would have to follow. The
   note in `site.js` (`kelimAlt`) names R' Meir alone.
2. **The table follows R' Yehudah, the Rambam rules as R' Meir.** 10 by 5 handbreadths (80 by 40 cm, 60 cm high) against 12
   by 6 (96 by 48 cm, 72 cm high; Beit HaBechirah 3:12). The choice is documented and the bread agrees with it. To follow the
   Rambam the table, the folding of the bread (2 and 2, with a gap of 2 between the stacks) and its props change together.
3. **The soreg is higher than its ten handbreadths.** Middot 2:3 (Beit HaBechirah 5:3): ten handbreadths, 80 cm. Ours is a lattice
   of ten on a stone footing of an amah, 128 cm in all. The footing is our reconstruction; a footing within the ten would
   leave the figure as the Mishnah has it.
4. **The outer altar is all of six.** 10 amot, 480 cm, the plain words of Middot 3:1 with R' Yehudah's amah. The Rambam (Beit
   HaBechirah 2:6–9) counts base, ledge and horns at five: 58 handbreadths, 464 cm. Consistent with the choice above; stated so
   that it is known.
5. **Two gates lose half an amah of their height.** Under the upper rooms of the Water Gate and the Nitzotz gate the clear height is
   19.5 and 19.4 of 20 (2.5 and 3 %): the room's floor slab comes down into the opening.
6. **Even shetiyah**: its uneven top stands 5.3–5.5 cm over the floor where three fingers are 6 (Yoma 5:2).

Seen on the way, not a matter of size: the bowl of fine flour lies tilted on the bearer's right palm in the `carry_limb` pose
and his left hand is beside it, not under it.

## What no source fixes

These are our reconstruction and are marked "ours" in the tables: the Menorah's breadth (its 18 handbreadths of height are fixed,
Menachot 28b: 144 cm), the laver and its wheel, the marble and silver tables, the wickets of Nikanor, the rings' width, the
low pillars, the chests' size (their number, thirteen, is fixed), the vine, the walls' heights, the chambers whose size
Middot does not give, the wood piles, every knife, fork, shovel, trumpet, lyre and torch, the bowls for the blood, and the
size of the beasts, which is held to the small breeds of nature. The project has no ass and no camel.

## Not measured

The furniture of the chambers piece by piece (benches, hearths, shelves, jars): only the well's wheel, the chests and the slabs
were measured. The well by the laver and the Menorah's branches were being rebuilt by others at the time. The ninety-three vessels
of Tamid 3:4 are shown on the shelves as twenty-one on medium and up, and as none on low. The landscape and the city outside the
Mount. Medium and ultra tiers. The other amot of the setting: only 48 cm was run. The places, the pans, the kaf, the tenth
measure and the bread grow with a longer amah; the flask, the teni, the oil jar and the bowl of flour are made for 48 cm.

## The tables

In amot unless a unit is given. "Expected" is what the source says; for a thing in hand "built low" is the thing itself. The
stairs' triples are number, rise and tread.

### Gates

| Thing | Source | Expected | Data | Built low | Built high | Verdict |
|---|---|---|---|---|---|---|
| Chuldah gate, west | Middot 2:3; Rambam BhB 5:5 | 10 x 20 | 10 x 20 | 10 x 20 | 10 x 20 | ok |
| Chuldah gate, east | Middot 2:3; Rambam BhB 5:5 | 10 x 20 | 10 x 20 | 10 x 20 | 10 x 20 | ok |
| Kiponus gate | Middot 2:3; Rambam BhB 5:5 | 10 x 20 | 10 x 20 | 10 x 20 | 10 x 20 | ok |
| Tadi gate | Middot 2:3; Rambam BhB 5:5 | 10 x 20 | 10 x 20 | 10 x 19.987 | 10 x 19.987 | ok |
| Shushan gate | Middot 2:3; Rambam BhB 5:5 | 10 x 20 | 10 x 20 | 10 x 20 | 10 x 20 | ok |
| women's court, east gate | Middot 2:3; Rambam BhB 5:5 | 10 x 20 | 10 x 20 | 10 x 20 | 10 x 20 | ok |
| gate of Nikanor | Middot 2:3; Rambam BhB 5:5 | 10 x 20 | 10 x 20 | 10 x 20 | 10 x 20 | ok |
| gate of the wood | Middot 2:3; Rambam BhB 5:5 | 10 x 20 | 10 x 20 | 10 x 20 | 10 x 20 | ok |
| gate of the firstborn | Middot 2:3; Rambam BhB 5:5 | 10 x 20 | 10 x 20 | 10 x 20 | 10 x 20 | ok |
| gate of the offering | Middot 2:3; Rambam BhB 5:5 | 10 x 20 | 10 x 20 | 10 x 20 | 10 x 20 | ok |
| gate of Beit HaMoked | Middot 2:3; Rambam BhB 5:5 | 10 x 20 | 10 x 20 | 10 x 20 | 10 x 20 | ok |
| the great gate of the Heichal | Middot 4:1 | 10 x 20 | 10 x 20 | 10 x 20 | 10 x 20 | ok |
| opening of the Ulam | Middot 2:3, 3:7 | 20 x 40 | 20 x 40 | 20 x 40 | 20 x 40 | ok |
| Water Gate clear width | Middot 2:3; Rambam BhB 5:5 | 10 | 10 | 10 | 10 | ok |
| Water Gate clear height | Middot 2:3; Rambam BhB 5:5 | 20 | 20 | 19.5 | 19.5 | ok |
| Nitzotz gate clear width | Middot 2:3; Rambam BhB 5:5 | 10 | 10 | 10 | 10 | ok |
| Nitzotz gate clear height | Middot 2:3; Rambam BhB 5:5 | 20 | 20 | 19.4 | 19.4 | ok |
| wicket beside Nikanor, north | none (Middot 2:6 tells of them) | none | 3 x 8 | 3 x 8 | 3 x 8 | ours |
| wicket beside Nikanor, south | none (Middot 2:6 tells of them) | none | 3 x 8 | 3 x 8 | 3 x 8 | ours |
| wicket of the knife room, north: height | Zevachim 55b (wickets of 8 amot) | 8 | 8 | 8 | 8 | ok |
| wicket of the knife room, south: height | Zevachim 55b (wickets of 8 amot) | 8 | 8 | 8 | 8 | ok |
| leaf of the great gate (four) | Middot 4:1 | 5 x 20 | 5 x 20 | 4.98 x 19.98 | 4.98 x 19.98 | ok |

### The ground

| Thing | Source | Expected | Data | Built low | Built high | Verdict |
|---|---|---|---|---|---|---|
| Mount, inside | Middot 2:1 | 500 x 500 | 500 x 500 | 500 x 500 | 499.833 x 499.833 | ok |
| women's court | Middot 2:5 | 135 x 135 | 135 x 135 | 135 x 135 | 135 x 135 | ok |
| its corner chambers, inside | Middot 2:5 | 40 x 40 | 40 x 40 | 40 x 40 | 40 x 40 | ok |
| Azarah, north to south | Middot 5:1 | 135 | 135 | 135 | 135 | ok |
| Azarah, east to west | Middot 5:1 | 187 | 187 | 187 | 187 | ok |
| court of Israel: depth | Middot 2:6, 5:1 | 11 | 11 | 11 | 11 | ok |
| court of the priests: depth | Middot 2:6, 5:1 | 11 | 11 | – | – | ok |
| Ulam to altar | Middot 3:6, 5:1 | 22 | 22 | 22 | 21.991 | ok |
| rise: women's court over the Mount | Middot 2:3 (12 steps of ½) | 6 | 6 | 6 | 6 | ok |
| rise: court of Israel over it | Middot 2:5 (15 steps of ½) | 7.5 | 7.5 | 7.5 | 7.5 | ok |
| rise: court of the priests over the court of Israel | Middot 2:6 | 2.5 | 2.5 | 2.5 | 2.5 | ok |
| rise: Ulam and Heichal over the Azarah | Middot 3:6 (12 steps of ½) | 6 | 6 | 6 | 6 | ok |
| soreg height | Middot 2:3 | 1.667 | 2.667 | 2.667 | 2.707 | **differs**: ten hands are the whole height; built as ten hands of lattice on an amah of stone |

### Steps

| Thing | Source | Expected | Data | Built low | Built high | Verdict |
|---|---|---|---|---|---|---|
| to the women's court: number, rise, tread | Middot 2:3 | 12 x 0.5 x 0.5 | 12 x 0.5 x 0.5 | 12 x 0.5 x 0.5 | 12 x 0.5 x 0.5 | ok |
| the fifteen: number, rise, tread | Middot 2:5, 2:3 | 15 x 0.5 x 0.5 | 15 x 0.5 x 0.5 | 15 x 0.5 x 0.5 | 15 x 0.5 x 0.5 | ok |
| the duchan: one rise of an amah and three of half | Middot 2:6 | 4 x 0.625 | 4 x 0.625 | 4 x 0.625 | 4 x 0.625 | ok |
| of the Ulam: number, rise, first riser to last | Middot 3:6 (an amah, an amah and a landing of three) | 12 x 0.5 x 17 | 12 x 0.5 x 17 | 12 x 0.5 x 17.018 | 12 x 0.5 x 17.018 | ok |
| from a court gate down to the Chel | Middot 2:3 (every step ½ by ½) | 32 x 0.5 x 0.5 | 32 x 0.5 x 0.5 | 32 x 0.5 x 0.5 | 32 x 0.5 x 0.5 | ok |
| the stone before the Menorah | Tamid 3:9 (three steps) | 3 | 3 | – | – | ok |

### Walls (top over the Mount)

| Thing | Source | Expected | Data | Built low | Built high | Verdict |
|---|---|---|---|---|---|---|
| Mount, south | none | none | 40 | 40 | 40 | ours |
| Mount, east | none (low on the east: Middot 2:4) | none | 22 | 22 | 22 | ours |
| Mount, west | none | none | 40 | 40 | 40 | ours |
| women's court, north | none | none | 46 | 46 | 46 | ours |
| women's court, east | none (low on the east: Middot 2:4) | none | 28 | 28 | 28 | ours |
| Azarah, north | none | none | 56 | 56 | 56 | ours |
| Azarah, east | none (low on the east: Middot 2:4) | none | 35.5 | 35.5 | 35.5 | ours |
| Azarah, west | none | none | 56 | 56 | 56 | ours |

### The House

| Thing | Source | Expected | Data | Built low | Built high | Verdict |
|---|---|---|---|---|---|---|
| the House: length, breadth, height | Middot 4:6–7 | 100 x 100 x 100 | 100 x 100 x 100 | – x 100 x 99.85 | – x 100 x 99.85 | ok |
| Kodesh, the amah between and the Holy of Holies: length | Middot 4:7 | 61 | 61 | 61 | 61 | ok |
| Kodesh: length, breadth, height | Middot 4:6–7; Yoma 52a | 40 x 20 x 40 | 40 x 20 x 40 | – x 20 x 40 | – x 20 x 40.7 | ok |
| Holy of Holies: breadth, height | Middot 4:7 | 20 x 40 | 20 x 40 | 20 x 40 | 20 x 40 | ok |
| the upper chamber: length, breadth, height | Middot 4:6 | 61 x 20 x 40 | 61 x 20 x 40 | 61 x 20 x 40 | 61 x 20 x 40 | ok |
| the Ulam: depth, length | Middot 4:7 | 11 x 90 | 11 x 90 | 11 x 90 | 11 x 90 | ok |
| walls: of the Ulam, east of the Heichal, round the House | Middot 4:7 | 5 x 6 x 7 | 5 x 6 x 7 | – | – | ok |
| the cells: number; breadth of the lowest, the middle, the upper | Middot 4:3–4 | 38 x 5 x 6 x 7 | 38 x 5 x 6 x 7 | – | – | ok |
| the winding stair, the place of the water's descent: breadth | Middot 4:7 | 3 x 3 | 3 x 3 | – | – | ok |
| the five beams over the opening | Middot 3:7 | 22 x 24 x 26 x 28 x 30 | 22 x 24 x 26 x 28 x 30 | 22 x 24 x 26 x 28 x 30 | 22 x 24 x 26 x 28 x 30 | ok |
| kalya orev, the parapet | Middot 4:6 | 1 x 3 | 1 x 3 | – | – | ok |
| the outer parochet: height | Shekalim 8:5 (forty by twenty) | 40 | 40 | 39.85 | 39.85 | ok |
| the inner parochet: height | Shekalim 8:5 (forty by twenty) | 40 | 40 | 39.85 | 39.85 | ok |
| the curtain of the Ulam: height | Shekalim 8:5 (forty by twenty) | 40 | 40 | 39.82 | 39.82 | ok |
| between the two parochot | Yoma 5:1 | 1 | 1 | – | – | ok |
| even shetiyah height | Yoma 5:2 | 0.125 | 0.125 | 0.111 | 0.114 | **differs**: its uneven top is a little under three fingers |
| the golden vine: breadth, height | none | none | 24 x 4.5 | 24.184 x 4.405 | 24.217 x 4.522 | ours |
| the golden lamp of Queen Helena | none | none | 2 | 1.968 | 1.968 | ours |

### Vessels of the House

| Thing | Source | Expected | Data | Built low | Built high | Verdict |
|---|---|---|---|---|---|---|
| table and Menorah: from the wall | Yoma 33b (2½) | 2.5 x 2.5 | 2.5 x 2.5 | – | – | ok |
| Menorah: height | Menachot 28b (18 hands) | 3 | 3 | 2.976 | 2.976 | ok |
| Menorah: breadth | none | none | 2 | 2.137 | 2.137 | ours |
| table: length, breadth | Menachot 11:5 (R' Yehudah: 10 by 5 hands) | 1.667 x 0.833 | 1.667 x 0.833 | 1.667 x 0.833 | 1.667 x 0.833 | ok |
| table: height | Shemot 25:23 (1½ amot), five hands to its amah | 1.25 | 1.25 | 1.25 | 1.25 | ok |
| golden altar | Shemot 30:2; Kelim 17:10 | 0.833 x 0.833 x 1.667 | 1 x 1 x 2 | 1 x 1 x 2 | 1 x 1 x 2 | **differs**: five hands to its amah by both opinions of Kelim 17:10; built at six |
| loaf: its floor along the table, across it | Menachot 11:4–5, 96a | 0.833 x 0.833 | 0.833 x 0.833 | 0.823 x 0.835 | 0.823 x 0.834 | ok |
| the two stacks of six, without the horns | Menachot 96a (15 hands: six loaves of 2½) | ≥ 2.5 | – | 2.87 | 2.874 | ok (bound) |
| the Ulam's tables | none (Shekalim 6:4 names them) | none | 2 x 1 x 1.5 | 2 x 1 x 1.5 | 2 x 1 x 1.5 | ours |
| slab of the Sotah's dust | Sotah 2:2 | 1 x 1 | 1 x 1 | 1 x 1 | 1 x 1 | ok |

### The altar

| Thing | Source | Expected | Data | Built low | Built high | Verdict |
|---|---|---|---|---|---|---|
| yesod, along its north side | Middot 3:1 | 32 | 32 | 32 | 31.991 | ok |
| from the yesod to the sovev | Middot 3:1 | 30 | 30 | 30 | 29.988 | ok |
| over the sovev | Middot 3:1 | 28 | 28 | 28 | 28.002 | ok |
| place of the fire (inside the horns and the priests' way) | Middot 3:1 | 24 | 24 | – | – | ok |
| heights: yesod, sovev, top | Middot 3:1 | 1 x 6 x 9 | 1 x 6 x 9 | 1 x 6 x 9 | 1 x 6 x 9 | ok |
| a horn | Middot 3:1 | 1 x 1 x 1 | 1 x 1 x 1 | 1 x 1 x 1 | 1 x 1 x 1 | ok |
| the red line, over the floor | Middot 3:1 (the middle) | 5 | 5 | 5 | 5 | ok |
| ramp: breadth, length | Middot 3:3 | 16 x 32 | 16 x 32 | 16 x 32 | 15.992 x 32.1 | ok |
| place of the disqualified birds on the ramp | Middot 3:3 | 1 x 1 | 1 x 1 | – | – | ok |
| slab over the shitin (a finger less all round: its joint) | Middot 3:3 | 1 x 1 | 1 x 1 | 0.97 x 0.97 | 0.97 x 0.97 | ok |
| rings: number | Middot 3:5 | 24 | 24 | 24 | 24 | ok |
| a ring, across | none | none | – | 0.67 | 0.67 | ours |
| marble tables: number | Middot 3:5; Shekalim 6:4 | 8 | 8 | 8 | 8 | ok |
| a marble table | none | none | 2.5 x 1.5 x 1.5 | 2.5 x 1.5 x 1.5 | 2.5 x 1.5 x 1.5 | ours |
| the low pillars: number | Middot 3:5 | 8 | 8 | – | – | ok |
| a low pillar with its cedar | none | none | 4 | 4 | 4 | ours |
| marble table by the ramp | none (Shekalim 6:4 names it) | none | 1 x 2 x 1.5 | 1 x 2 x 1.5 | 1 x 2 x 1.49 | ours |
| silver table by the ramp | none (Shekalim 6:4 names it) | none | 1 x 2 x 1.5 | 1 x 2 x 1.5 | 1 x 2 x 1.5 | ours |
| laver: across, height | none | none | 4 x 3 | 3.862 x 3.2 | 3.933 x 3.2 | ours |
| its spouts | Yoma 3:10 | 12 | 12 | – | – | ok |
| the great pile: breadth, length | none | none | 6 x 8 | 7.646 x 8.183 | 7.646 x 8.181 | ours |
| the pile fits the place of the fire | Middot 3:1 | ≤ 24 | – | 8.183 | 8.181 | ok (bound) |

### The courts' things

| Thing | Source | Expected | Data | Built low | Built high | Verdict |
|---|---|---|---|---|---|---|
| chests for money: number | Shekalim 6:5 | 13 | 13 | 13 | 13 | ok |
| a chest with its horn: height | none | none | – | 2.305 | 2.305 | ours |
| slab over the keys (a finger less all round: its joint) | Middot 1:9 | 1 x 1 | 1 x 1 | 0.96 x 0.96 | 0.96 x 0.96 | ok |
| wheel of the well in the chamber of the Golah | none | none | – | 6.2 x 5.104 x 5.103 | 6.2 x 5.104 x 5.103 | ours |
| lampstand of the rejoicing: height | Sukkah 52b (fifty amot) | 50 | 50 | 50 | – | ok |
| its bowls (four, thirty log to each), litres | Sukkah 5:2, 52b | ≥ 10.368 | – | 138.385 | – | ok (bound) |

### Measures and vessels in hand

| Thing | Source | Expected | Data | Built low | Built high | Verdict |
|---|---|---|---|---|---|---|
| the tenth measure (issaron) `measure`, litres | Menachot 9:1 | 2.488 | – | 2.484 | – | ok |
| fine flour of a tenth in its bowl, heaped `solet`, litres | Bamidbar 28:5; Tamid 4:3 | 2.488 | – | 2.487 | – | ok |
| teni `teni`, litres | Tamid 3:6 (2½ kav) | 3.456 | – | 3.456 | – | ok |
| kaf `kaf`, litres | Tamid 5:4 (3 kav) | 4.147 | – | 4.147 | – | ok |
| the golden water flask `flask`, litres | Sukkah 4:9 (3 log) | 1.037 | – | 1.037 | – | ok |
| jar of oil for the lampstands `oil_jar`, litres | Sukkah 52b (30 log) | 10.368 | – | 10.371 | – | ok |
| flask of oil `oil_flask`, litres | Menachot 9:3; Vayikra 14:10 (a log) | 0.346 | – | 0.353 | – | ok |
| psachter `psachter`, litres | Tamid 5:5 (a letech) | 124.416 | – | 122.659 | – | ok |
| silver coal pan, its coals heaped: to the rim, and 8 cm over it `machtah_silver`, litres | Tamid 5:5 (4 kav) | 5.53 | – | 3.748 x 6.618 | – | ok |
| golden coal pan, its coals heaped: to the rim, and 8 cm over it `machtah_gold`, litres | Tamid 5:5 (3 kav) | 4.147 | – | 2.721 x 5.088 | – | ok |
| golden pan of Yom Kippur, its coals heaped: to the rim, and 8 cm over it `machtah_gold_yk`, litres | Yoma 4:4 (3 kav) | 4.147 | – | 2.985 x 5.357 | – | ok |
| wine jug (half a hin with a bull) `wine_jug`, litres | Bamidbar 28:14 | ≥ 2.074 | – | 2.107 | – | ok (bound) |
| kuz (3½ log for the lamps) `kuz`, litres | Menachot 9:3 | ≥ 1.21 | – | 2.013 | – | ok (bound) |
| vessel for the omer `omer_vessel`, litres | Menachot 10:4 | ≥ 2.488 | – | 3.603 | – | ok (bound) |
| basket for the omer (a se'ah of three) `kuppah`, litres | Menachot 10:1 | ≥ 8.294 | – | 14.913 | – | ok (bound) |
| mizrak: holds `mizrak_gold`, litres | none | none | – | 2.141 | – | ours |
| bowl: holds `bowl`, litres | none | none | – | 1.276 | – | ours |
| golden cup: holds `cup_gold`, litres | none | none | – | 0.338 | – | ours |
| bazach: holds `bazach_open`, litres | none | none | – | 0.184 | – | ours |
| cooking pot: holds `clay_pot`, litres | none | none | – | 5.706 | – | ours |
| deep pan (marcheshet): holds `marcheshet`, litres | none | none | – | 5.268 | – | ours |

### Things in hand (cm)

| Thing | Source | Expected | Data | Built low | Built high | Verdict |
|---|---|---|---|---|---|---|
| gizer: length, breadth `log`, cm | Zevachim 62b (an amah by an amah) | 48 x 48 | – | 48 x 48 | – | ok |
| shtei halechem: length, breadth `shtei_halechem`, cm | Menachot 11:4 (7 by 4 hands) | 56 x 32 | – | 56.873 x 32.499 | – | ok |
| lulav (four hands and more) `lulav`, cm | Sukkah 3:1, 32b | ≥ 32 | – | 81.521 | – | ok (bound) |
| a boy's lulav `lulav_small`, cm | Sukkah 3:1, 32b | ≥ 32 | – | 58.695 | – | ok (bound) |
| shofar (a hand and more) `shofar`, cm | Niddah 26a | ≥ 8 | – | 27.271 | – | ok (bound) |
| etrog (an egg and more) `etrog`, cm | Sukkah 3:7 | ≥ 5.6 | – | 12.156 | – | ok (bound) |
| willow of the altar, along its stem `willow_tall`, cm | Sukkah 45a (eleven amot) | 528 | – | 524.396 | – | ok |
| slaughter knife `knife`, cm | none | none | – | 37.8 | – | ours |
| flaying knife `knife_flay`, cm | none | none | – | 24 | – | ours |
| fork `fork`, cm | none | none | – | 152.02 | – | ours |
| shovel (magrefah) `magrefah`, cm | none | none | – | 149.486 | – | ours |
| silver trumpet `trumpet`, cm | none | none | – | 57.8 | – | ours |
| lyre (kinnor) `kinnor`, cm | none | none | – | 46.036 | – | ours |
| great lyre (nevel) `nevel`, cm | none | none | – | 75.153 | – | ours |
| cymbal `cymbal`, cm | none | none | – | 22.4 | – | ours |
| reed pipe `chalil`, cm | none | none | – | 44 | – | ours |
| torch `torch`, cm | none | none | – | 75.5 | – | ours |
| staff `staff`, cm | none | none | – | 124.955 | – | ours |
| lot of the two goats `lot`, cm | none | none | – | 7 | – | ours |
| the keys `keys`, cm | none | none | – | 28.316 | – | ours |
| bird cage `bird_cage`, cm | none | none | – | 30.989 | – | ours |
| basket of first fruits `basket`, cm | none | none | – | 39.2 | – | ours |
| kaf with its handle `kaf`, cm | none | none | – | 39.753 | – | ours |
| silver pan with its handle `machtah_silver`, cm | none | none | – | 43.978 | – | ours |
| Yom Kippur pan with its handle `machtah_gold_yk`, cm | none | none | – | 79.552 | – | ours |
| nazir's basket `sal_matzot`, cm | none | none | – | 56.316 | – | ours |
| loaves of the todah on their tray `loaves_todah`, cm | none | none | – | 45 | – | ours |
| cooking pot `clay_pot`, cm | none | none | – | 23.817 | – | ours |
| the segan's cloth `sudar`, cm | none | none | – | 46.16 | – | ours |

### Men and beasts (cm)

| Thing | Source | Expected | Data | Built low | Built high | Verdict |
|---|---|---|---|---|---|---|
| man, to the crown `man`, cm | none (an amah of 48 is a man of about 1.7 m) | 160–178 | – | 167 | – | ok (nature) |
| elder `elder`, cm | none | 158–176 | – | 164 | – | ok (nature) |
| woman `woman`, cm | none | 148–168 | – | 155 | – | ok (nature) |
| boy `boy`, cm | none | 130–158 | – | 145 | – | ok (nature) |
| child `child`, cm | none | 95–130 | – | 118 | – | ok (nature) |
| lamb of the first year, at the shoulder `lamb`, cm | none (nature: 50–70) | 50–70 | – | 66 | – | ok (nature) |
| ram, at the shoulder `ram`, cm | none (nature: 70–90) | 70–90 | – | 80 | – | ok (nature) |
| goat, at the shoulder `goat`, cm | none (nature: 65–85) | 65–85 | – | 72 | – | ok (nature) |
| bull, at the shoulder `bull`, cm | none (nature: 120–150) | 120–150 | – | 130 | – | ok (nature) |
| dove, standing `dove`, cm | none (nature: 18–33) | 15–33 | – | 20 | – | ok (nature) |
