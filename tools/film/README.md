# Films of the Mikdash

These scripts turn the walk-through into narrated films, frame by frame, at the `ultra` tier. They need no GPU: the app's
clock is stepped by hand, so a slow computer gives the same film, later.

| Film | Folder | Length | Days shown |
| --- | --- | --- | --- |
| A Day in the Mikdash | `weekday/` | 3:16 | 22 Marcheshvan 5787 (2026-11-02) |
| Shabbat in the Mikdash | `shabbat/` | 3:08 | 26–27 Marcheshvan 5787 (2026-11-06 and 07) |

## Make a film

You need Node, Chromium, `ffmpeg`, `fluidsynth` with the FluidR3 sound font, and Python with `numpy`, `scipy`,
`soundfile`, `mido`, `Pillow` and `kokoro_onnx`. The outputs aren't committed.

1. Start the app's server: `node tools/film/studio.mjs`.
2. Start Chromium with `--remote-debugging-port=9301 --enable-unsafe-swiftshader --headless=new`, then load the app in it:
   `node tools/film/boot.mjs 9301 1920 804`. Repeat with other ports to share the work.
3. Go to the film's folder (`cd tools/film/shabbat`). The next steps run there.
4. Look at a shot before you render it: `node ../look.mjs 9301 edl.mjs out r06 --at 0.3,0.9`.
5. Render every shot nobody has taken: `WARM=8 node ../render.mjs 9301`. Run it once for each port.
6. Check the frames: `python3 ../strip.py sheet r06 r07` (contact sheet) and `python3 ../flick.py r06` (jumps in light).
   Smooth a jump with `python3 ../calm.py r02 52,117`: the app renews the gold's reflections at once, which a film shows.
7. Put the times in `edl.json`: `node clocks.mjs`.
8. Make the sound:
   - `node ../sounds.mjs snd` writes the Temple's own sounds. The background recordings come from `public/assets/audio/`,
     as WAV files with the names used in `mix.py`.
   - `python3 ../narrate.py geolew vo` speaks `lines.json` (put the Kokoro model files in this folder).
   - `mkdir -p mus && python3 score.py mus && python3 mix.py` writes `mix.wav`.
9. Grade, title and join: `mkdir -p fin ttl && python3 finish.py all && python3 finish.py join`. The titles use Cinzel,
   Cormorant Garamond and Frank Ruhl Libre from `fonts/`.

## Reference: a shot in `edl.mjs`

Points are site amot (X east, Y north, Z up).

| Field | Meaning |
| --- | --- |
| `t`, `date`, `speed` | When it starts (`sunrise+71.6`, `d4.98`), on which date, and how fast the clock runs |
| `len`, `fov`, `ev` | Seconds, field of view, exposure factor |
| `cam`, `look` | Paths of the camera and of the point it looks at: `[[part of the shot, X, Y, Z], …]` |
| `dof` | Focus pull: the points in focus, blur (`bokeh`) and depth (`range`) |
| `extras`, `hide` | People added for the shot, and regions where the simulation's standing bystanders aren't drawn |
| `props`, `hit`, `jolt` | A thing moved by hand along keys, and the camera's jolt when it lands |
| `vo`, `title` | Narration line and its start in the shot; the title's second line |

`scan.mjs DATE FROM TO STEP OUT.json` lists every figure's pose, place and minutes, without a browser. Use it to find the
second in which something happens.

## Why it's made this way

- Titles give *sha'ot zmaniyot* and the Hebrew date, never clock times. The sources give the order of the service; the
  minutes are the project's reconstruction, and the closing card says so.
- The simulation keeps most of its worshippers standing during the prostrations. The films add people who bow and leave the
  standing ones out (Tamid 7:3).
- The shovel's flight in the weekday film's magrefah shot is animated for the film.
- The music follows the melody of *Sheyibaneh Beit HaMikdash* by Israel Schorr (1886–1935). *Uva'u Ha'ovdim* was left out
  because it is credited to Shlomo Carlebach (d. 1994), so it's probably still in copyright.
- After a jump in time, the first frame can carry the last scene's exposure. `WARM` draws and `settle()` in `finish.py`
  deal with it.
