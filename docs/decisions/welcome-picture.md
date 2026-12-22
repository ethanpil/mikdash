# The welcome picture

The picture behind the loading bar and the first screen is a still, path-traced offline (Blender Cycles), from the same eye as
the first one: site (410, 460, 92), heading 241°, two hours after sunrise. The owner asked for that exact view, "looking
great": lush hills, a detailed city with shops, washing and people, and the Temple on a busy day.

## What is real and what is made for it

| Part | From |
| --- | --- |
| The Temple, the Mount, its gates and stairs | the built scene itself (`export-world.js`): not one stone is moved |
| Kohanim, Levites and visitors at work | the site's own people at that hour (`export-people.js`), and more of the same figures (`export-figures.js`) in the courts |
| The lie of the land | the site's height field; the ranges to the west and north are raised beyond 900 m so that they show ("Jerusalem, hills enfold it", Tehillim 125:2) |
| The city, its lanes, market, wall and towers, the fields and trees | made for the picture (`city.py`, `layout.py`, `scene.py`): a reconstruction, seen nowhere in the walk-through |
| The sky | CC0 photograph (Poly Haven `kloofendal_48d_partly_cloudy_puresky`), its sun cut out and set where the hour puts it |

## Rules kept

- No gardens or orchards inside the city (Bava Kamma 82b): trees and fields begin outside its wall; pots on the sills only.
- Nothing stands out over the ways: no balconies, no awnings on the houses. Booths stand free in the market.
- Flat roofs with a parapet of ten handbreadths (Devarim 22:8). No kilns, dunghills or chickens; no goats kept in courts (Bava Kamma 7:7).
- On the Mount: no trees, everyone barefoot, the round by the right (Middot 2:2), so north of the Temple people walk west.
  Animals only as offerings, led to the northern gates. Women in the women's court and on the Mount, not in the Azarah.
- The altar's smoke is a straight column (Avot 5:5).

## Making it again

    node tools/bake/welcome/export.mjs tmp/welcome          # the app's geometry and people, about 10 minutes
    python3 -m venv tmp/bpy && tmp/bpy/bin/pip install bpy numpy pillow OpenEXR
    # the sky: https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky (4K EXR) → tmp/welcome/ph/<name>/<name>.exr
    export WELCOME=tmp/welcome
    tmp/bpy/bin/python tools/bake/welcome/scene.py low=1 save=f3 hf=37 env=.85
    tmp/bpy/bin/python tools/bake/welcome/rend.py scene=f3 out=W1 w=2560 h=1440 spp=32 thr=.035
    tmp/bpy/bin/python tools/bake/welcome/rend.py scene=f3 out=ZW w=2560 h=1440 spp=1 depth=1
    tmp/bpy/bin/python tools/bake/welcome/post.py tmp/welcome/W1.exr wide.png ev=-.6 z=tmp/welcome/ZW.exr sky=1.14 sat=1.24 con=.2 smoke=.379,.421

The tall one: `w=1080 h=1920 cam=196.8,220.8,44.16,241,-17,66`. About 6 GB of memory; no GPU needed.

## Lessons

- Faces that share a plane (crossing copings above all) render black in Cycles: every face is set out by up to a centimetre.
- The depth pass is noise inside a volume: haze and sky mask use a second render without smoke and fire.
- Sunlight is two suns, one of which the smoke does not hinder: otherwise its shadow is a black bar on the Sanctuary's front.
- Smoke: eddies in units of the column's radius, hard-edged noise, and 14 volume bounces, or it renders as grey mist.
