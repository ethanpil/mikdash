# Tours of the day, Shabbat and Rosh Chodesh

Morning, midday, afternoon, evening, night, a whole weekday (`full-day`, whose stops are taken by import from the others),
Shabbat (from Friday's baking on) and Rosh Chodesh. `src/tours/index.js` describes the data; every stop is something the
simulation stages, at the hour it stages it.

## A stop arrives before its action
- A stop that names an action (`act`) comes about 6 s before it begins and stays (`stay`) until it has been seen. The
  minutes are those of the choreography, not of the event's window; `src/tours/dev/daylog.mjs` writes down what happens when.
- Rites of the morning and the evening are fixed to sunrise, alot, sunset and tzeit in plain minutes, so a `t` holds all
  year. The afternoon's events start on seasonal hours and then run in plain minutes, and the individuals' offerings fall
  at other minutes on every date: those stops carry `find` (`src/tours/find.js`), settled after the date is set.
- `settle()` finishes a new date's plans (about a second) while the view is dark. Without it the courts are empty for the
  first seconds after a change of date.
- `src/tours/dev/tourcheck.mjs` checks the data; with `--live` it visits each stop and lets the clock run through its stay:
  the action must begin after arrival and within the stay. `--sheet` keeps three pictures of it. `--from 2027-06-20` runs
  the same on a summer date.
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
