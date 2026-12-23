# Prepared people and animals (tools/bake/people, src/people/prepared.js)

The procedural figures read as mannequins: a plain face, sausage fingers, flat robes, a lamb that was a blob from most
sides. Heads, hands, feet, hair, beards, tunics, girdles, mitres and the beasts are now modelled offline and drawn in place
of the procedural shapes. Everything the choreography stands on is unchanged: rigs, rest poses, clips, mask groups,
pooling, batches, LOD thresholds, setters, grips.

## How it plugs in
- A *part* (`head_man`, `hand`, `ketonet`, `lamb_wool` …) is a mesh in a rig's rest pose with that rig's bone weights. The
  recipes in `human.js` / `animals.js` ask `usePart(B, name, …)` where they would model the piece; without it they model it as
  before. So a file that does not load, or a piece not prepared (ephod, choshen, breeches, props), leaves the
  procedural shape, and one recipe can mix both.
- One part serves every rig: each vertex goes with its bones from the source rig's rest joints to the target's, scaled by the
  figures' heights (`trunk` widens cloth to a rig's chest, waist and hips; `hemY` fits the hem). Right hands and feet are the left
  ones mirrored. The ram is the lamb's shape on the ram's rig with its own horns; the ewe lamb is the lamb without horns.
- The loose cloths (mantle, veil, head-cloth) are single sheets draped over the dressed body. They keep the procedural cloths' weights,
  so the mantle swings with the stride, and the corners of its ends are where the tzitzit hang (see "The mantle and a raised arm").
- Same vertex layout and the same programs: patterns 41…48 in `material.js` read two atlases (`uPCol` colour ratio + hair cover,
  `uPCloth` fold normal + shade + woven-stripe mask; from medium up also `uPNrm`, skin and fleece relief, define `P_SKN`), then cloth
  goes through the existing weave, slub and translucency code. No new batch, no new program per figure.
- Loading (`index.js prepare`): after `firstFrame`. A worker (`workshop.js`, `build.worker.js`) reads the files and builds the figures
  already drawn from them; the page only hands over a strip of a texture (256 rows: a 2048² picture at once took 46 to 70 ms, a strip 2 to 5) or puts one finished figure in per idle moment. Built here, a figure was 80
  to 460 ms: a hitch. Without module workers, or if the worker fails, the page builds one level per idle moment. Nothing is put in while a
  photo is made (the frames stand still, and a new mesh is empty until the next update). A tier change starts again whenever its parts
  are not the ones loaded or being loaded. Shot mode waits for everything. `?prepared=0` keeps the procedural figures.
  A figure first needed later in play is still built on the page, as the procedural ones are.
- Stoutness: tunics carry their fullness from the bake; mantle, me'il and the bare trunk have none, and take the body's under them
  (`prepared.js swell`), so the tunic does not come through on a stout man.

## Budget
Six file levels (`parts.json`: triangles per part); `prepared.js LEVELS` maps a tier's drawn LODs to them. Low's nearest figure has
6k triangles in a tunic alone and 9k in mantle and head cloth (the procedural one had 12 to 20k), high's 20k to 26k; the High Priest in
gold, of whom there is one, 19k and 33k (72 bells and 72 pomegranates); a beast 4 to 5k on low. Low loads levels c–f (0.9 MB) and the
1024² pair of atlases (0.24 MB, no skin normal map); medium and up the 2048² set.

## Eyes
Eyes are what makes a face, so they are checked: `src/people/dev/eyecheck.mjs` (with `--prepared low|high`, and without for the
procedural figures) rasterises each face and fails if a pupil, the iris, the white beside it or the level of the two is missing, at every
LOD that has a face. The bake measures the opening between the lids (`head.py lids()`), puts the pupil so that the lower lid touches the
iris and the upper one covers its top, and paints the lashes along it. The shader draws the eye at every LOD: dark to mid brown for most,
some hazel, a few grey-green. Where the head is too coarse to have lids (level e, procedural LOD1 and 2) the open eye is an almond a
little before the face. Sheep and goats have the level oblong pupil; cattle and birds a large, dark, round-looking one.

## Other checks
- `src/people/dev/layercheck.mjs [--prepared low|medium|high]`: the garments stay in their order from the slightest build to the stoutest, closed parts have no turned or missing face, and
  no forearm is missing (the bare trunk has the arms on, and what hides the skin under the breeches once cut them off).
- `src/people/dev/loadcheck.mjs`: tier changes during loading, the photo pause, and the longest step on the page's own thread.

## Sources and what is reconstruction
- Bodies: MakeHuman's core base mesh and targets (CC0, `docs/ASSETS.md`), fitted bone by bone to our rigs (`fit.py`). The faces
  are target mixtures (`faces.py`): a man in his forties, an elder, a youth, a woman; each carries a second shape along which
  every figure's face varies. The men are meant as Judeans of the Land: olive to brown skin, dark eyes and hair, full beards with
  the corners kept (Vayikra 19:27). Skin is painted here (`head.py`, `limbs.py`), no photograph is used.
- The ketonet: to just above the heel, sleeves to the wrist, girded over the heart, hanging low and straight (Rambam Klei
  HaMikdash 8:4, 8:16–17; Zevachim 18a); cut and folds are reconstruction: a tunic pattern sewn and draped on the body by a cloth
  solver (`cloth.cpp`, `garment.py`). The box weave (tashbetz) stays the material's.
- Skin: olive to tan (`roles.js SKIN`), little red in the texture and in the light carried past the terminator: with more, a low sun
  made orange faces.
- A married woman's hair is covered (Ketubot 7:6; 72a): her veil lies along the brows and close before the ears to under the jaw, over a
  mantle; under it a kerchief tied close hides what the veil's sides leave open (Rambam Ishut 24:12: a mitpachat, and over it the redid).
  The men's head-cloth lies at the hair line. How the cloths were laid is reconstruction.
- The me'il: techelet, without sleeves, to the feet, a doubled woven edge at the neck (Shemot 28:32), draped wide and ungirded but for the
  ephod's belt; its armholes are cut at the points of the shoulders, where the ketonet's sleeves come out; the bells and pomegranates follow its draped hem. The cut of the armholes is reconstruction.
- The migba'at and the mitznefet: long linen bands wound pass over pass (Rambam 8:2, 8:19: sixteen amot), the first tall and rounded,
  the second lower and broader (`headgear.py`); the exact winding is reconstruction.
- The birds (`birds.py`): the young pigeon, blue-grey with two wing bars and a pale rump, as the wild rock dove of the land; the
  turtledove (tor), smaller, with rufous scalloped wings and the striped patch on its neck. The species are the usual identification.
- The sheep: a local fat-tailed breed (the alyah of Vayikra 3:9 is a limb of its own); long convex face, pendulous ears, tan
  short-haired face and legs. The goats: black mostly, brown, and pied, horned and bearded, long hair hanging along belly and flanks. The
  bull is young, three years at most (a "par", Rosh Hashanah 10a). Breeds and colours are reconstruction. Every animal is whole and without
  blemish (Vayikra 22:20-24). The animals are modelled as smooth unions of muscles and bones (`hide.py`, `beasts.py`, `sdf.py`) on our
  quadruped rigs, as one closed skin from muzzle to hoof (the sheep's fleece a second one over it): put together from separate legs, neck
  and barrel they showed seams at every joint. The fleece's relief is wool fibres drawn along a curling field.
- The High Priest's ephod, choshen and tzitz are built at load on the prepared me'il and head (`human.js reach`, a ray against what is built
  so far): the apron, belt and shoulder pieces lie a few millimetres off the draped robe. The tzitz, two fingers high, lies on the forehead
  from ear to ear, and the mitznefet sits back above it, with hair seen between (Rambam Klei HaMikdash 9:1; Zevachim 19a).

## Rebuilding
```
node tools/bake/people/rigs.mjs > rigs.json                       # our rigs' rest poses
g++ -O3 -march=native -fopenmp tools/bake/people/cloth.cpp -o cloth
node tools/bake/people/sheets.mjs <work>                          # the mantle's plain sheet, from human.js
python drapes.py <makehuman dir> rigs.json ./cloth <work>         # bpy; some minutes a garment
python bake.py <makehuman dir> rigs.json <work> <stage> [steps]   # parts and atlases
node pack.mjs <stage> public/assets/people parts.json             # MESHOPT=<dir with meshoptimizer>
node images.mjs <stage> public/assets/people                      # SHARP=<dir with sharp>
```

## Lessons
- `computeVertexNormals` on a reduced mesh undoes the normal map: levels a–c keep the smooth normals the maps were baked against
  (`builder.js normals`), the farther ones their true normals.
- Two values packed in one interpolated channel need a gap between them: 1.0 interpolates to 0.99999, which unpacked as "0, fully
  dark" and peppered the cloth (`prepared.js`, 0.05 + 0.9 × value).
- sharp premultiplies alpha when it resizes: colour and alpha are resized apart (`images.mjs`), or the skin goes black where no hair
  grows.
- A fleece drawn from cells (Voronoi) looks like cracked mud. Direction is what says wool: fibres and locks along a flow field.
- Reducing a closed thin cloth (two faces) pushes one face through the other: dark hard-edged polygons. Cloths are baked as their outer
  face alone; `pack.mjs` reduces that, turns the faces the reduction folded over (`tidy`), then gives it its inner face (`thicken`).
- A reduced head must carry eased normals: the pores' own, picked up at single vertices, stand on it as facets. Its triangles are kept
  in front by weighting the normals there (`meta.face`).
- A cloth reduced to a few flat triangles lets the head under it through at their middles. `pack.mjs` (`clear`, `meta.over`) tests the
  reduced cloth against the reduced head and hair of the same level and moves it out until all lies inside.
- The same reduction made a tent of a veil's crown: the hundred small folds outweigh one round dome, and the clearing then drew its
  few corners out to points. Now a sheet's normals count little, the edges at neck and brow and the crown keep points at even steps
  (`fine`, `hold`), the clearing moves nothing more than 1 to 3.5 cm, and from level d on head cloths are not reduced at all but sampled as
  whole loops, close together over the skull (`parts.py CAPS`).
- A crease that folds back over itself shows the cloth's inside, black, at the coarse levels: `parts.py` eases such corners of a head cloth,
  and `pack.mjs thicken` leaves the inner face out of creases sharper than the cloth is thick. Below the head the mantle is
  pressed in under the head cloth when the figure is put together (`human.js underCloth`), or its shoulders come through; the other way
  round, the cloth pushed out over the mantle's folds, it was torn to points.
- Folds narrower than twice the cloth's thickness go through one another once the sheet has that thickness and is reduced: a mantle's back
  looked torn, with dark holes. The loose cloths are therefore draped stiff, with little cloth to spare (`drapes.py`), what the solver leaves
  crushed at the size of its mesh is smoothed (`uncrumple`), and folds that hang over themselves are eased sideways at full detail
  (`parts.py unfold`). Easing them after the reduction instead collapsed the cloth. The coarse levels have too few points for the folds
  between the shoulder blades and ease those more (`pack.mjs ease`), on the near levels too: the arms' push presses narrow folds through each other in play, and only broad folds stay whole. A second, turned
  face behind each slit, or none, and the shadow's bias did not help. A head cloth's free corners swing in behind the back and hang lower than its middle, which looked torn: `parts.py` brings the hem to one level. Clay views of the draped sheet alone,
  front and back, show at once what a dressed figure hides.
- The hanging cloths (mantle, veil, head cloth, kerchief) are one sheet with two faces at one place, no thickness and no rim: with 6 mm between the faces the
  arms' push parted them at the elbows, a millimetre of rim drew a dotted line along the opening, and an edge that turned away was a gap.
  Their lining is nearly as light as the outside, as woven wool is; dark, every opening looked like a hole. The front edges and the
  hem between a panel's two corners are drawn straight in `parts.py`, and stand 2.5 cm off the tunic. (Letting the edge at the side down below the
  elbow closed nothing and opened the walking arm's side: not done.)
- The sleeves' ends turn over in the drape: `parts.py` cuts there and lays the last centimetres round the wrist, or a flap stands off.
- Only a hair tile has an alpha to cut by: a bird's plumage shares hair's pattern id, was cut by its painting's alpha and showed the ground
  through its back (`material.js`, `hr`).
- `tidy` turns faces only in cloth sheets and in sources whose own winding is mixed: a turned face in any other part is a hole (one triangle in each
  bird's body was). `pack.mjs` marks the closed parts (`shut`), and `layercheck` pairs their edges at every level.
- Hair and beard are one repeating tile of drawn strands (`hair.py strands`): the skin atlas had too few pixels for them and smeared
  like carved wood. A second, jagged card with free ends hangs below the beard's edge (`parts.py fringe`), so it never ends in a line.

## The mantle and a raised arm
The men who dance at Beit HaShoeva, and every other mantled man with an arm over his head, had a torn mantle. There were five causes; nothing
was added per frame, and no program:
- `pExit` (material.js) drapes the mantle over an arm that hangs. It asked how plumb the forearm was, not which way it pointed: a forearm held
  UP took the cloth at the shoulder up with it into a box. It now asks for the hand to be down.
- The mantle's sides went 42 % with the arm, the forearm too. Now a fifth, and the upper arm alone: the cloth stays on the shoulder and the
  arm comes out of it.
- The prepared tunics have a deep armhole. Points of the side went with the arm down to the hip, next to points that did not: spikes, and the
  cloth drawn over the belt (the kohanim in the blessing too). `easeArmholes` lets the side go within a hand and spreads the weights round
  the armhole.
- The mantle's front ends ran out into strips, its back into the tip of a bag. `squareHem` opens the ends to their full breadth and levels
  the back; `goWithTunic` gives the cloth below the seat the bones of the tunic under it, so a stride or a lifted knee does not come through.
- The prepared mantle is two sheets, 0.4 mm apart, back to back. Anything that moved points by their place moved the two apart and they
  crossed: dark slits down the back. `layLining` lays the inner one on the outer before the work and `setLining` puts it behind again after it:
  new work on the mantle's shape belongs between the two.
A mantle is a four-cornered cloth (Devarim 22:12): the two corners of each front end carry the tzitzit. How it was laid is reconstruction.
Figures are built in the worker (`build.worker.js`), about as fast as before for a mantled man. Under a head cloth the mantle takes that
cloth's bones, and where it cannot give way the head cloth lies a little farther out (`underCloth`). A head cloth never went with the arms: where a face
seemed covered, it was the raised sleeve before it. The second dark shaft in the dance is the juggler's bundle of torches behind.

Joints under a reduced garment. The prepared garments are reduced by shape, standing: between the hip and the hem, and between the
shoulder and the wrist, next to no points were left. Seated, the cloth ran straight from the lap to the shins, and the knees and the hands
in the lap came through (the judges in the Gazit); a folded elbow broke into slats. `bendRows` cuts the long edges where the body bends
(hip and knee: `SIT_ROWS`, elbow: `ELBOW_ROWS`), at build time, and gives the new points the joint's weights. An edge is cut by its own
length, so its two triangles never differ. The cost for a mantled elder, in triangles: low 8495 → 10319 near and 3655 → 4901 on the second
level, medium 15104 → 16926 and 8303 → 9889, high 24267 → 25573; the third level + 326, the far one nothing. The hand and the bare forearm now
begin three fingers above the sleeve's hem (`sleeveEnd`): what the cloth covers cannot come through it.

Left: men who sit on the floor show a small gap at the hem on the third level. On the coarse second level a long stride still shows a little of the tunic at the hem, and small patches of the mantle can show at the
edge of a head cloth.
