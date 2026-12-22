# The drone: a camera that follows the action of a tour's stop

The user asked for "a 'drone' follow option to every tour which would follow along the action and show everything at an
optimal angle without the view being blocked in any way". It is the button **Drone** on the tour's card, remembered as the
setting `tourDrone` (off by default), and it works at every stop of every tour with no camera data in the tours.

## How it works

`src/tours/drone.js` flies; four modules under `src/tours/drone/` think.

1. **`probe.js`, looking ahead.** The simulation is a pure function of the minute, so a choreography can be asked where its
   people will be. The module's own `update` runs for another minute with stand-ins for its figures (no sound, no fire, no
   interface), every field of the slots is put back, and the real update of the same frame follows. A read costs 1 to 8 ms,
   so there is at most one a slice, always before the simulation's own update (`PRIORITY.sim - 1`). Head and hands are taken
   from the figures' baked clips at that phase, not guessed from a height.
2. **`story.js`, whom to follow.** 45 half seconds are read. Each man is weighed by what he does (his pose), what he holds,
   how near he is to the place the stop looks at, whether the module says he is at the stop's event, and whether he is the
   one the stop waits for (`act: 'pose:…'`). The one to follow is chosen for the whole stretch at once, with a price on
   every change, so the view stays with a man through his work and passes on when the rite does. A stop about a door, a
   place or a crowd has a fixed middle instead.
3. **`sight.js`, what is in the way.** Walls are the collision mesh. Door leaves and curtains are not in it: their boxes
   are read from the drawn meshes at each plan. Flames, the pillar of smoke and the holy vessels keep the camera off, and the
   Holy of Holies is closed to it altogether.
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
- A look, a step or a drag ends it (`player:intent`, state 'held'); "Go on" glides back from there. The wheel and two fingers
  are its own: nearer or farther (×0.5 to ×2.4) along the same line of sight.
- Reduced motion: no flight, only still pictures with cuts between them.
- `app.layout.free` moves the picture's middle to the part the card leaves free, and the sizes of picture count only that part.
- A stop may help: `drone: { subject: 'pose:throw' | 'pool:name' | 'thing' | 'place', look, side: 'left' | 'right' | 'back', dist: 1.3, wide: true }`.
  None needs it so far; mend the general rule before adding one.

## The check

`node src/tours/dev/dronecheck.mjs [tour …] [--sheet DIR] [--stops 3,7] [--phone] [--still]` flies every stop with the clock
stepped by hand and measures, from the figures as they are (not as planned): the share of the time in which the head and a
hand are in the free part of the picture with nothing before them, frames inside something solid, the least distance to
walls and people, the greatest speed and turn. Look at the sheets too: numbers do not see a dull picture.
