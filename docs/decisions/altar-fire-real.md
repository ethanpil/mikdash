# The altar's fire: wood, flames, and what burns on it

The offerings' parts hung in the air over the pile, uncooked; the flames were a white blur; the logs had flat black ends.

## The wood
- The three ma'arachot are stacked log by log offline (`tools/bake/woodpile.mjs` → `src/world/altar/woodpile-laid.js`): each
  log settles on those under it by contact (`rest.js`). The great pile leans on the tapuach, its inner ends touching it, with
  air between the logs for the kindling and an opening in its east face, bridged by three logs (Tamid 2:4 with Bartenura); the
  two logs of the tamid lie on it (Tamid 2:5; Yoma 2:5); fig, walnut and oil-wood (Tamid 2:3); the incense pile of fig
  (Tamid 2:5). The number and sizes of the logs are a reconstruction.
- The great pile is a movable: building it up is drawing more of the same mesh (`setDrawRange`), so each log is carried at
  every stage. What the fire has done to each log (char, ash, embers) is painted at the vertices (`mkBurn`), as before.
- One atlas for all wood (`firewood` key), loaded after the first view; until then the generated bark.
- Second pass (the user: the wood did not look real). Wrong before: riven faces perfectly flat with smeared stripes, all ends the
  same ringed disc, no knots or axe cuts, brown wood beside a great fire, light gaps. Now `makeLog({ fine: true })` adds lumps,
  lopped knots, stepped riven faces and ends sawn or hewn, from a random stream of its own: the plain log (which the stacking and
  the limbs' rest poses are computed from) is unchanged, so `woodpile-laid.js` stays valid (check: re-run `tools/bake/woodpile.mjs`,
  the file must not change). Char creeps out along the logs with the square root of the heat; scorched brown comes before black.
  `mkBurn` is a vec4: w = how open a place lies (read off a height field of the pile), it darkens the gaps; geometry without it
  reads w = 1. The same logs fill the wood chamber (`courts/en.js roundPile`) and the hearths (`courts/lib/parts.js logAt`); the
  logs men carry are people props (`props.js branch`, pattern 40).

## The flames
- 48 frames of a simulated wood fire (`flame.cpp`, on the smoke's solver) in one array texture: how much a flame covers and how
  hot it is. The colour follows the temperature. A flame COVERS as much as it adds, so tongues in front of tongues converge to a
  flame's colour. The cap is applied to the colour's brightness, not per channel.
- The white blur itself, on low (every fire, for as long as low has drawn into the canvas): the flames' blending lowered the target's
  alpha, which is the emitter mask of the post tiers' buffer but on low the page canvas's own alpha, so the white page showed
  through. On low the alpha is now left alone (`setBlend`). Look there first when something glows white whatever its colour.
- The additive halo round a fire was the white ball itself. Round a big simulated fire it is 5 % of what it was, taken after the
  cap (before it, the cap brought it back to white), round a torch a third (`SIM_HALO`).
- Oil lamps keep their own drawn flame. `?flames=0` brings the noise flames back.

## What burns
- `ctx.altarFire` (`world/altar/burning.js`) owns every part from the moment it leaves a kohen's hands. The timelines (`Script`,
  `Track`) split a 'toss' or 'throw' at `RELEASE` (`sim/lib/throw.js`), empty the hand there (an innards' bazach or a bowl stays in
  it) and note the throw; the module hands the date's throws to `ctx.altarFire.lay(owner, items)`. Nothing else places a limb on
  the fire. A new rite only needs its 'toss' and one `layThrown` line.
- `burn-plan.js` is a pure function of the minute: a flight, a free place inside the pile, the rest pose on the actual logs and on
  what lies there already, and then its height again as it shrinks, as it is turned, and as what is under it burns away. Its lean goes
  slowly from how it came to rest to how it would lie on the bare logs: settling the lean anew at each moment made parts jump from
  one balance to another, and what lay on them hung in the air or cut through them.
- The plan is worked out in a worker (`burn.worker.js`): some ten ms a part, three seconds of a full day. On the page's own thread it
  took a share of every frame for many seconds after the boot and after each change of the day; the map, which must move at every
  frame, showed it most. While a new plan of the same day is on its way the old one is drawn. In a picture (`shot`) and in Node
  it is worked out on the spot; whoever needs an answer at once (`list`, `aim`) gets it from `upTo` as before, and it is the same.
- What still lies there at midnight has its place chosen first, on the wood alone, and what is thrown before it leaves that place
  free: so both sides of midnight show the same picture without the small hours knowing the whole day before.
- How it looks is one number, its burnt share: seared, fat melting and bubbling, black from the edges and from below, white ash,
  glowing cracks, small flames; then it is ash. Minutes per kind are a reconstruction (limbs four hours; fats two; flour under
  half an hour). What the public brings burns twice as fast, or a full day's offerings would bury the pile.
- After midnight the evening's last three parts are still there, turned with the fork (Tamid 2:1; Rambam, Temidin uMusafin 1:6).
  At dawn the last one is drawn to the altar's side and put back after the new fire is laid (Tamid 2:1, 2:5); on Shabbat it stays at
  the side until night (Rambam, Temidin uMusafin 1:7 with the Kesef Mishneh). The small hours show today's evening as if it were
  yesterday's.
- The parts of a lamb are solids made by `tools/bake/limbs.py`: cut as Tamid 4:2–3 lists them (the neck with two ribs a side, the
  windpipe, heart and lungs; the right flank with the liver, the left with the spine and the spleen; the tail-piece with the alyah,
  the kidneys and the finger of the liver). They replace the simpler shapes in the hands and on the fire once loaded.

## Checks
- `node src/world/altar/dev/pile-check.mjs`: no part has air under it (3 cm), goes through a log or another part (5 cm) or lies past
  the wood (1 cm), at several moments of its burning, on a busy weekday, on Rosh Chodesh and for the frankincense.
- `src/sim/dev/tests/altar-fire.js`: the same with what the rites really throw, on five dates; the clock moved back and forth;
  midnight.

- `--dense` samples 25 moments of each part's burning: on Rosh Chodesh, with bulls' parts heaped on each other, one or two parts
  of 131 are then up to 4 cm in the air for a moment as something gives way under them. Large parts on such a heap can lie on one
  side with the other end some 35 cm clear of what is below (one in twenty); the check prints it and does not fail on it.

## Traps
- After a change of the piles' boxes in `site.js` run `woodpile.mjs`; the altar warns when the laid wood is for another area.
- `restPose` alone is not exact when it tilts; the height is measured on the turned mesh (`_key`).
- The bull's parts are the lamb's scaled, so they take the prepared shapes too.
