# Tours of the day, Shabbat and Rosh Chodesh

Morning, midday, afternoon, evening, night, a whole weekday (`full-day`, whose stops are taken by import from the others),
Shabbat (from Friday's baking on) and Rosh Chodesh. `src/tours/index.js` describes the data; every stop is something the
simulation stages, at the hour it stages it.

## A stop arrives before its action
- A stop that names an action (`act`) comes about 6 s before it begins and stays (`stay`) until it has been seen. The
  minutes are those of the choreography, not of the event's window; `src/tours/dev/daylog.mjs` writes down what happens when.
- The minute is taken from the plan wherever a plan can be read, so that a corrected movement moves the stop with it
  (`src/tours/find.js`): `find: { in: 'tamid-morning', who: 'receiver', pose: 'throw' }` reads the scripts of the tamid and
  the lifting of the ashes, `{ in: 'private-offerings', pose }` the people's offerings, `moment` a list in a plan (the buyers of
  the seals; the men who meet the mourner, with `legs` for the place where he stops). The search
  begins at the stop's own `t`, which must therefore be a little earlier than the action, not equal to it.
- The other rites have no readable plan. In the morning, evening and night they are fixed to sunrise, alot, sunset and tzeit
  in plain minutes; the afternoon's start on seasonal hours and then run in plain minutes (`find: { event, min }`). These
  minutes are numbers in the data: when the choreography is changed, `tourcheck.mjs` prints the new one.
- `settle()` finishes a new date's plans (about a second) while the view is dark. Without it the courts are empty for the
  first seconds after a change of date.

## A stop stands near its action
The user's words: they "pretend". From ten metres a corrected hand cannot be told from an empty one. So the man who acts
fills about 35 to 60 % of the picture's height (2.4 to 4.2 m from the eye), is seen from the front or the side, with both
hands and what they hold in view and nobody in between. `view: [angle, amot]` in a `find` places the visitor by the man
where his place changes with the date. A ring, a file or a row says `wide: true` when it must be seen whole.

## The tools (no browser but for the pictures)
- `node src/tours/dev/tourcheck.mjs [tour …]` runs the simulation in Node on a winter and a summer date: each `act` begins at
  least 2 s after arrival and within the stay, and the man who does it is near, not from behind, with his hands in view.
  `--world FILE` counts the walls too; the leaves of the doors are not in it, so whoever stands in a closed doorway is named
  apart. `--data` is the data alone. A festival's module is loaded on its first date, so festival tours are checked too.
- `node src/tours/dev/viewfind.mjs FILE …` looks for the places that show a man best. FILE is the built world, written once by
  `node tools/bake/export-soup.mjs FILE` (a browser; the gates stand open in it).
- `node src/tours/dev/daylog.mjs weekday out.tsv` writes who does what, where and when through a whole day (a minute).
- `tourcheck.mjs --live morning:3,9 --size 960x600 --sheet DIR` keeps three pictures a stop: on arrival, in the action, at the end
  of the stay. The numbers cannot see a flame, a curtain or a figure that looks wrong: look at the pictures.
- A crowd's members are not figures in Node: its bow is found, its size is not measured.

## Other rules
- There is not a nazirite every day. On a day without one the stop shows the empty kitchen, and its text says only what is done there.

## Which source was followed
- Individuals' offerings, the order of the tamid, the watch: as the app stages them, mostly Mishnah Tamid and the Rambam.
- The lifting of the ashes at cockcrow (Yoma 1:8), the incense between the blood and the limbs (Yoma 2:3; Tamid 5): as staged.
- Musaf limbs: Shekalim 8:8 in the reading of the Rambam (TuM 6:3), the tamid's on the west of the ramp and the musaf's on the
  east. The printed Mishnah has them the other way round. Only the place of Rosh Chodesh's, above, is told.
- The bowls of frankincense: staged after the loaves are changed and before they are eaten (Menachot 11:7). Their order
  relative to the musaf is disputed (Yoma 33a, 34a); the tour does not speak of it.
- Friday's six blasts (Sukkah 5:5): their hours and the roof they are blown from are reconstruction. The text names neither.
- Haazinu in six parts, and the Song at the Sea on two weeks and the Song of the Well on the third: Rosh HaShanah 31a.
- The psalm of Rosh Chodesh is not recorded. Psalm 81 stands in, and the text says so.

## Not staged, so told as out of sight or left out
- The witnesses of the new moon and their feast (Rosh HaShanah 2:5) were in a courtyard of the city: told at the Sanhedrin.
- The Levites at practice, the counting of the shekalim and the blessing of the priests in the afternoon: left out.
- "Once a day" for the blessing (Rambam, Tefillah 14:14) is not said: the app's source links do not know Hilchot Tefillah.
