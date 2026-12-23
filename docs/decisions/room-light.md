# Rooms by day: the same light from outside and from within

The user's report (the well room): "dark as night until I walk in, during the day, and suddenly it's daylight; when I walk
out again it goes dark again." Every roofed room did it: one exposure serves the whole picture, a room lit by its door is
30 to 100 times darker than the sunlit court, so from the court it was a black hole; one step in, the exposure rose by as
much, and the court burnt out behind you. A camera does that. An eye adapts locally, and sees into a dim room from outside.

**The rule** (`env/interiors.js` `liftOf`): a room whose own light is under `LIFT_FROM` (0.5) of the court's level has that
light lifted toward it, in log, by 1 − `LIFT_KEEP` (0.8) of what is missing, at most `LIFT_MAX` (16). The well room (1/30)
shows at about a quarter of the court, the Kodesh through its gate the same: still clearly in shade, and to be seen.

- The lift belongs to the room, not to the viewer: it is the same from anywhere, so nothing jumps at the door.
- `env/index.js` divides the exposure of an eye inside by the same factor (`api.roomLift`): the room looks from within as it
  did before (compared on low, d3: the well room, the Kodesh looking west), and the view out through its door is that much less
  burnt out: from the Kodesh one now sees the sky and the altar's smoke.
- Per fragment: G / (1 + (G − 1) V), V the sky it sees: the whole lift in the depth of the room, none on the open threshold,
  so there is no edge where the room begins. `mkVolF.z` holds G − 1; no new uniform, sampler or program.
- It multiplies the room's image-based light and its lamps, not the sun's patch on the floor (that is the court's own light)
  and not a reflection probe's capture (it would compound).
- By day only: it fades out between 30 and 0.3 cd/m² outdoors; at night a lamp-lit room is brighter than the court anyway,
  and a dark one is dark. Colonnades (the stoas) are metered through their open side and take no part.

`?roomlift=0` shows the old picture for comparison. The photo mode brings a room to the walk's own brightness and needs nothing.
