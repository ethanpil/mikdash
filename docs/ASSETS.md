# Prepared assets

Everything under `public/assets/` is made by the scripts in `tools/bake/` from the sources below.

## The world

| Files | Made from | Licence |
| --- | --- | --- |
| `gi/` | Our own geometry, path-traced (`gi.cpp`, `gi-pack.py`) | ours |
| `scan/hewn` | ambientCG Rock018 | CC0 1.0 |
| `scan/dressed` | ambientCG Rock054 | CC0 1.0 |
| `scan/cream`, `veined`, `bedded` | ambientCG Marble014, Marble012, Travertine009 | CC0 1.0 |
| `scan/plaster`, `rock`, `soil` | Poly Haven plastered_wall_04, aerial_rocks_02, rocky_terrain_02 | CC0 1.0 |
| `people/people-a…f.bin` | MakeHuman core base mesh, targets and default weights (heads, hands, feet; `tools/bake/people`); garments, headgear, hair and animals modelled by our scripts | CC0 1.0 (MakeHuman's assets); ours |
| `people/skin-*.webp`, `people/cloth-*.webp` | Painted, simulated and baked by our scripts, no photographs (`tools/bake/people`) | ours |
| `clouds/` (three skies, 1024 and 2048 px; 3.9 MB in all, one sky of one size loaded) | Our own renderer (`clouds.py`, `clouds.cpp`) | ours |
| `smoke/` (the plume's 24 frames; 226 KB) | Our own fluid simulation and renderer (`smoke.py`, `smoke.cpp`) | ours |
| `fire/wood-*` (the altar's firewood: bark of three trees, riven faces, ringed ends; 320 KB) | Poly Haven japanese_zelkova_bark, bark_willow_02, pine_bark; ambientCG TreeEnd002–005; the riven faces are ours (`firewood.py`) | CC0 1.0; ours |
| `fire/flame.webp` (48 frames of a wood fire; 104 KB) | Our own fluid simulation (`flame.cpp` on `smoke.cpp`'s solver, `flame.py`) | ours |
| `limbs/` (the parts of a lamb; 332 KB) | Modelled by our script (`limbs.py`), no photographs or scans | ours |
| `room/kodesh` | Our own scene (`room-mirror.mjs`, `room-mirror-pack.py`) | ours |

To rebuild the clouds (g++, Python 3 with numpy and Pillow; about 8 minutes on 4 cores, 4 GB of RAM):

    python3 tools/bake/clouds.py

To rebuild the smoke (same needs; about 10 minutes on 4 cores, 1 GB of RAM; `--preview out.png` draws the column without
the app):

    python3 tools/bake/smoke.py

To rebuild the flames (the same needs; about 12 minutes), the firewood (the source pictures downloaded into DIR first), the
limbs (a Python with numpy and Blender's `bpy`; 1 minute), and to stack the altar's three piles again (seconds; after the
piles in `site.js` or the logs' shapes change):

    python3 tools/bake/flame.py
    python3 tools/bake/firewood.py DIR
    python tools/bake/limbs.py
    node tools/bake/woodpile.mjs

## Interface

| Files | Source | Licence |
| --- | --- | --- |
| `public/fonts/assistant-*-wght-normal.woff2` | The Assistant typeface by Ben Nathan (Hebrew) and Paul D. Hunt (Latin, from Source Sans), variable weight; the Hebrew, Latin and Latin Extended subsets of the npm package `@fontsource-variable/assistant` | SIL Open Font License 1.1 (`public/fonts/Assistant-OFL.txt`) |
| `public/icons/mark.svg`, `public/brand/logo.svg` | The logo, "The front at sunrise": drawn for this project from Middot 3:7 and 4:6–7 | the project's own |
| `public/icons/*.png` | Made from `mark.svg` by `node tools/bake/icons.mjs` | the project's own |
| `public/assets/welcome/wide.webp`, `tall.webp` | One daylight picture of the scene itself, behind the loading bar and the first screen, made by `node tools/bake/welcome.mjs` | the project's own |
| `public/assets/ui/*.webp` | Pictures of the scene itself, for the cards of places, tours and moments, made by `node tools/bake/ui-pictures.mjs` | the project's own |
