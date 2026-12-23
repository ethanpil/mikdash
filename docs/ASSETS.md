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
| `fire/wood-*`, `wood2-*` (the altar's firewood, also the wood chamber's stacks and the hearths: bark of three trees, riven faces fresh and weathered, sawn and axe-hewn ends; 870 KB, or 1.8 MB on the finer tiers) | Poly Haven japanese_zelkova_bark, bark_willow_02, pine_bark; ambientCG Wood059, Wood061, Wood046, TreeEnd001–005; put together, split, cracked and toned by us (`firewood.py`) | CC0 1.0; ours |
| `fire/flame.webp` (48 frames of a wood fire; 104 KB) | Our own fluid simulation (`flame.cpp` on `smoke.cpp`'s solver, `flame.py`) | ours |
| `limbs/` (the parts of a lamb; 332 KB) | Modelled by our script (`limbs.py`), no photographs or scans | ours |
| `room/kodesh` | Our own scene (`room-mirror.mjs`, `room-mirror-pack.py`) | ours |

To rebuild the clouds (g++, Python 3 with numpy and Pillow; about 8 minutes on 4 cores, 4 GB of RAM):

    python3 tools/bake/clouds.py

To rebuild the smoke (same needs; about 10 minutes on 4 cores, 1 GB of RAM; `--preview out.png` draws the column without
the app):

    python3 tools/bake/smoke.py

## Sounds

`audio/` (12 files, 1.45 MB; `tools/bake/sounds.py`; choice and treatment: docs/decisions/sound-recordings.md). Every licence was
read on the item's archive.org page on 2026-12-22. All other sounds are synthesised by our own code.

| File | Recording | By, recorded | Page | Licence |
| --- | --- | --- | --- | --- |
| `wind` | Wind, Monte La Noce, Sant'Antioco, Sardinia | sardegnasonora, 2023-03-09 | <https://archive.org/details/aporee_59775_68620> | [Public Domain Mark 1.0](https://creativecommons.org/publicdomain/mark/1.0/) |
| `crowd-court` | Museum Fridericianum, Kassel, art audience | Frank Schulte, 2012-09-13 | <https://archive.org/details/aporee_14837_17301> | [Public Domain Mark 1.0](https://creativecommons.org/publicdomain/mark/1.0/) |
| `crowd-far` | Audience Leaving, Tewkesbury Abbey | David Pitt, 2024-08-27 | <https://archive.org/details/aporee_65095_75187> | [Public Domain Mark 1.0](https://creativecommons.org/publicdomain/mark/1.0/) |
| `insects` | Night sounds in the field, Aminteo, Greece | alexadros_97, 2021-08-28 | <https://archive.org/details/aporee_54277_62057> | [Public Domain Mark 1.0](https://creativecommons.org/publicdomain/mark/1.0/) |
| `sparrows` | Morning birds, Ramat Gan, Israel | meir.daniel, 2016-03-19 | <https://archive.org/details/aporee_31475_36165> | [Public Domain Mark 1.0](https://creativecommons.org/publicdomain/mark/1.0/) |
| `songbird`, `dove` | Birds, Hebrew University, Mount Scopus, Jerusalem | Elad Horenstein (uploaded by meir.daniel), 2019-03-25 | <https://archive.org/details/aporee_43305_49340> | [Public Domain Mark 1.0](https://creativecommons.org/publicdomain/mark/1.0/) |
| `swift` | Swallows buzz the bell-tower, Topolò, Italy | abyssence, 2019-07-21 | <https://archive.org/details/aporee_45588_51770> | [Public Domain Mark 1.0](https://creativecommons.org/publicdomain/mark/1.0/) |
| `swift` | Common swifts, Staré Mesto, Slovakia | LOCAL ACT, 2013-07-17 | <https://archive.org/details/aporee_19015_22056> | [Public Domain Mark 1.0](https://creativecommons.org/publicdomain/mark/1.0/) |
| `fire`, `campfire` | Campfire 01 (freesound 729395) | HECKFRICKER | <https://archive.org/details/soundica-fs-729395-campfire-01> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `fire` | Red Library: Fire, R27-25 | USC sound effects archive | <https://archive.org/details/Red_Library_Fire> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `water` | Water stream (freesound 550756) | chrov_ | <https://archive.org/details/soundica-fs-550756-water-stream> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `sheep` | Red Library: Animals Farm, R01-05, R01-29, R01-43 | USC sound effects archive | <https://archive.org/details/Red_Library_Animals_Farm> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |

To rebuild them (Python 3 with numpy, ffmpeg; the sources are fetched into a folder outside the repository):

    python3 -I tools/bake/sounds.py --src /path/to/recordings --fetch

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
| `public/assets/welcome/wide.webp`, `tall.webp` | The picture behind the loading bar and the first screen: a path-traced still of the built Temple and its people with a city and hills made for it (`tools/bake/welcome/`; docs/decisions/welcome-picture.md) | the project's own; sky photograph [CC0](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) by Greg Zaal and Jarod Guest, Poly Haven |
| `public/assets/ui/*.webp` | Pictures of the scene itself, for the cards of places, tours and moments, made by `node tools/bake/ui-pictures.mjs` | the project's own |
