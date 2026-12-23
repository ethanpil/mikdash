# The drone: a camera that follows the action of a tour's stop

The user asked for "a 'drone' follow option to every tour which would follow along the action and show everything at an
optimal angle without the view being blocked in any way". It is the button **Drone** on the tour's card, remembered as the
setting `tourDrone` (off by default), and it works at every stop of every tour with no camera data in the tours.

## How it works

`src/tours/drone.js` flies; four modules under `src/tours/drone/` think.

1. **`probe.js`, looking ahead.** The simulation is a pure function of the minute, so a choreography can be asked where its
   people will be. The module's own `update` runs for another minute with stand-ins for its figures (no sound, no fire, no
   interface), every field of the slots and crowds is put back, and the real update of the same frame follows. `ctx.fx` and
   `ctx.audio` are null meanwhile, so a choreography may only mark an effect as made after it has checked that it can be
   made; and anything new that a slot or a crowd remembers must be an own field of it, or the real one misses it. A read costs 1 to 8 ms,
   so there is at most one a slice, always before the simulation's own update (`PRIORITY.sim - 1`). Head and hands are taken
   from the figures' baked clips at that phase, not guessed from a height.
2. **`story.js`, whom to follow.** 45 half seconds are read. Each man is weighed by what he does (his pose), what he holds,
   how near he is to the place the stop looks at, whether the module says he is at the stop's event, and whether he is the
   one the stop waits for (`act: 'pose:…'`). The one to follow is chosen for the whole stretch at once, with a price on
   every change, so the view stays with a man through his work and passes on when the rite does. A stop about a door, a
   place or a crowd has a fixed middle instead.
3. **`sight.js`, what is in the way.** Walls are the collision mesh. Door leaves and curtains are not in it: their boxes
   are read from the drawn meshes at each plan. Furniture is drawn and no collider either: its triangles near the subject
   make a small tree (`survey`). So do the structures of one date (`festival/kit.js datedSet`: lampstands, ladders), which are
   marked `userData.dated`; they are looked for again when the date or what stands there changes. One that men carry is left out. Flames, the pillar of smoke and the holy vessels keep the camera off, and the
   Holy of Holies is closed to it, unless the stop itself stands there (Yom Kippur's incense and blood).
4. **`plan.js`, the way.** Every 1.5 seconds some 200 to 250 places round the man are weighed: three-quarter front, face and
   hands both seen, nobody and nothing between, the size of the picture (wide, the man, his hands), a height a little over
   the eyes, the sun behind the camera, the rite's place behind him, one metre at least from anybody. The best chain
   through the whole stretch is taken at once (dynamic programming): moving costs a little, fast moving or turning much, a
   cut the most, and a cut must change the picture. The chain is drawn as one line in the subject's own frame, smoothed,
   pushed off walls and people, looked at again, and where it does not hold the places there are made dearer and the chain
   is chosen once more. If everything is blocked it goes above the heads or close to the man.

The flight reads this line by the simulation's clock, so the camera is where the man is even after a slow frame. Seven seconds
before its end the next stretch is planned from the point where it will take over.

## Rules that are easy to break

- Planning runs in slices of 3 ms (7 before the first picture, 22 behind the veil). A new cost that asks the scene must yield.
- Nothing is allocated in the follow loop.
- The first stretch is planned behind the tour's veil (`engine.js takeOff`), so the visitor does not see the ground first.
- `player.position` and the heading are the camera's: exposure, rooms, sound and the map's arrow follow by themselves.
- A look, a step or a drag ends it (`player:intent`, state 'held'); "Go on" glides back from there. F (or the pad's button)
  brings the visitor down at the stop, held; "Go on" takes him up again. Wherever the drone brought him up, the end of the
  tour puts him on his feet at the stop (`aloft`), also after he had taken the view over; the end card has no Drone button.
- Going up and coming down take time behind the veil: only one of them runs, and it looks at the setting again when it is
  done (`settleDrone`). A second press in the meantime is never lost.
- The wheel and two fingers are its own: nearer or farther (×0.5 to ×2.4) along the same line of sight.
- Reduced motion: no flight, only still pictures with cuts between them.
- `app.layout.free` moves the picture's middle to the part the card leaves free, and the sizes of picture count only that part.
- A man who walks into the camera, or a turn too fast for the eye, becomes one cut to where the view is good again.
- A wide view of a place keeps the ground before the stop in the picture (the stop often speaks of what is there), and must
  see what the stop looks at.
- A curtain is a row of boxes that must touch: with slits between them the check saw through the cloth.
- A feast's people may be made ready only when its day comes. In a stop's first 12 seconds, when people appear where a plan
  found none, it is planned again.
- A stretch that begins with another man, more than 3.5 m away, begins with a cut and not with a flight to him.
- Where the event's own module shows a crowd and no single man, the crowd is the subject (the court filling at night).
- The moon (`find: { sky: 'moon' }`) is taken far away along its line, so it stays in the picture as the camera moves.
  Whatever is looked at from more than 25 m away, the camera stays about the stop: doors, furniture and people are read there.
- Nobody is followed while he stands within a door leaf, bathes or dresses.

## What a stop can carry

The general rules need nothing. What helps them is what a good stop has anyway: `event`; `act: 'pose:…'` (that man is
followed), `act: 'door:…'` (the door is the subject), `act: 'cue:crowd…'` (the crowd is); and a `look` at the thing itself,
not behind it. Where that is not enough, `drone: { … }` with any of:

| field | meaning |
|---|---|
| `subject: 'pose:receive'`, `'pool:lambs'` | follow whoever takes this pose, or this pool of the module |
| `subject: 'crowd'` | the crowd nearest to the `look` (people drawn as a crowd hold the lulavim, not single figures) |
| `subject: 'thing'` or `'place'` | nobody is followed: a slow glide at the thing or the place that is looked at |
| `look` | what to look at, if it is not the stop's own `look` (same forms) |
| `side: 'left' \| 'right' \| 'back'` | from which side of the man, when his front hides the work |
| `dist: 1.35` | farther (or nearer) than usual, 0.4 to 3; helps in a tight group |
| `wide: true` | stay with the whole group |

Five stops of the 248 have one: the lamb between the hooks (morning), the third group (erev Pesach), and the lulavim (Sukkot
twice, Hoshana Rabba). Mend the general rule before adding another, and look at the sheet: a
hint that raised the number (`side: 'left'` there) cut off the men's heads.

## The check

`node src/tours/dev/dronecheck.mjs [tour or tour:3,7 …] [--sheet DIR] [--phone] [--still]` flies every stop with the clock
stepped by hand and measures, from the figures as they are (not as planned): the share of the time in which the head and a
hand are in the free part of the picture with nothing before them, frames inside something solid, the least distance to
walls and people, the greatest speed and turn. Look at the sheets too: numbers do not see a dull picture.

`node src/tours/dev/droneui.mjs` tries the button (quick presses too), the look round, F, "Go on" and the tour's end; `node src/tours/dev/dronewalk.mjs` walks to a stop
found by its action and to one on another kind of day, with the drone off and on.
