# tours-2 — the hour, the map, the way on foot, and the days of the tours

What the tour's engine (`src/tours/engine.js`) and its card do since tours exist for the hours of the day and for the
festivals. The stops themselves are data (`src/tours/data/`); their form is in `docs/console-design.md` "Guided tours".

## The hour on the card (`src/tours/hours.js`)

"Sunrise (6:35am today)": the stop's hour as the Temple counted it, and when that same hour falls on the real today in
Jerusalem.

- **The name** is worked out from `stop.t` with the zmanim of the day the tour shows: near a turning point it has the
  turning point's name (dawn, sunrise, the middle of the day, sunset, nightfall, midnight), else the seasonal hour ("Third
  hour of the day"), and the half hours the Mishnah names for the afternoon offering. `stop.when` replaces the name only.
- **The bracket** resolves the same `stop.t` with the zmanim of today's date: an offset in minutes stays an offset, a
  seasonal hour is today's seasonal hour. It is civil time, with summer time, through `Intl` (Asia/Jerusalem): 12 hours in
  English, 24 in Hebrew. It is the visitor's frame of reference, so it does not follow the scene's date.
- The scene's own clock stays Israel's winter clock (as everywhere in the app), so in summer it and the bracket differ by
  an hour. The explanation is in "How the hours are counted" (Now) and in the line's tooltip, not on the card.
- A stop with `find` shows the hour of its own `t`, not the minute of the action found.
- `node src/tours/dev/hours-test.mjs` checks names, winter, summer, both changes of the clock and the small hours.

## The day (`src/tours/days.js`)

- A tour's `day` (and a stop's own) is a kind: `weekday`, `friday`, `shabbat`, or any occasion of `ctx.time`. Plain kinds
  are days without an occasion, so no weekday tour lands on a fast or a festival.
- The date shown is kept when it will do. A festival is taken in the first year in which none of the tour's days falls on
  Shabbat, whose service is another one. A stop's other day (the eve, the day after) is the nearest one to the tour's.
- A day the calendar does not know is **never shown as another**: the tour does not start and says so; a single stop with
  such a day is left out, with a warning in the console.
- **At the end** the clock's speed and pause come back, the day and the hour stay: the visitor stands in them, and
  "Walk freely" means here. When the tour had moved the date, its last card also has "Back to the day you came from" (date
  and hour, behind the veil), and leaving in the middle says where to change the day.

## The map (`src/ui/map/inset.js`)

It is a thing to walk by: always near, always with names. At a stop it shows the place and what lies round it. On a walk, and when
the visitor walks off by themselves, it goes with them: the place they are in (on the label), the names of what is near, the
walls, the way ahead, and a gold mark on the edge where the way to the stop leaves the picture. It never draws back to the
whole Mount: at this size that is an empty square, and it was the first thing visitors complained of. (It used to open on the
whole at every stop, and to fit a whole walk into the box.) It is made of the map's own parts (plan, gestures, names).

- Scale: 1.45 to 1.9 px an amah among the courts; on the Mount as `map/near.js` says. Up to there the Sanctuary is one building with its
  name; its rooms are drawn at a stop inside it.
- Two sheets, twice as wide as the box, take turns; the next is begun before the visitor reaches the edge of this one (≤ 5 ms a
  frame). A 1 px-an-amah sheet of the whole Mount lies under them, seen only when a hand drags the map far away.
- Where the box holds nothing with a name (the middle of a large court on a phone) it draws back a little, twice at most.
- Names lie on the sheet and move with it. One in sight stays where it is; when the view has gone a tenth of the box, or a name had
  to give way (to the arrow, the edge, the label), the free ones are placed anew. A court's name may lie on any of its open floor, never on
  its neighbour's; the way ahead stays free. At least 14 px, like all text.
- A tap makes it larger or smaller, a drag or the wheel moves it (it then stays where it was put until the next stop). It
  comes on the way and on arriving and goes five seconds later (`tourMapShow`: brief, stay, off); made large it stays until it is
  made small. `M` keeps it in view, or not. It stood there all the time at first, and with the card it hid half of a phone's view.
- Where: in the top corner, where the scene is mostly sky, on every screen.

## On foot

- "Walk there" is offered when there is a way (`player.wayTo`: the walking grid reaches the stop) of 3 to 1600 m. Stops in
  the air and places no one can walk to do not have it. "Next" always goes straight there.
- **The last choice is the habit**: after "Walk there" the tour goes on by foot by itself, too, until "Next" is pressed
  (`tourWay`). A stop with `walk: true` is walked to from the start.
- Pace: a walk up to 50 m, brisker with the length (up to 3.5 times for more than 300 m); "Faster" goes on from there.
- **The clock is at the stop's hour when the visitor arrives**, not when they set out: otherwise the rite is over when they
  come. The walk starts a walking time before that hour (behind a short veil, where the day or the light changes), and on
  the way the clock's speed follows what is left of the way (0.05 to 3 times), so a visitor who hurries or is held up
  comes at the same minute. What is still off by more than some 20 s is put right behind a blink.
- A hand on the controls, or "Stop here", ends the walk; the card then offers "Walk on" and "Go straight there".

## Follow (`src/tours/drone.js`, `src/tours/find.js`)

Places kept for two modules made elsewhere: `settle(ctx, stop)` gives a stop the minute and the view of its action on the
date shown (after the date is set, before the hour is); `createDrone(app)` a camera that follows the action. While it
returns null its button is not on the card.

## Shift and the side keys

Shift with ← or → (or A, D) steps sideways, at a walk, on foot; without Shift the arrows turn. Shift with a forward key
runs, at a slant when a side key is held too. In the bird's-eye view Shift is fast in every direction, as before. No
browser or map key uses them; on a tour's card the arrow keys belong to the walk.
