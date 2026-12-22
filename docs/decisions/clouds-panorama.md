# clouds-panorama — photographic cumulus on every tier

Scope: `src/env/clouds*.js`, `tools/bake/clouds.{cpp,py}`, `public/assets/clouds/`. Format: **Choice** — why —
alternative. ⚙ = reconstruction / art direction. This replaces the cumulus of sky-smoke-fire.md §1 (the flat layer of
low / medium read as blurred polygons, the march of high / ultra showed banded slices); the cirrus is unchanged.

## What is drawn

- **The cumulus are prepared offline and stored as maps of the whole sky.** A real cumulus needs a volume with fine
  structure, self-shadowing and many orders of scattering: minutes of CPU, not a sky shader on an HD 4600. From the ground,
  with clouds kilometres away and the visitor moving at most hundreds of metres, a map of the sky by direction shows no
  parallax worth having. — Alternatives: ray marching in the dome (the cost that limited the old march), billboard
  sprites (popping, sorting, light baked for one Sun).
- **Projection: azimuthal equidistant about the zenith**, `uv = 0.5 + 0.5 · normalize(dir.xz) · zenithAngle / 92°` (2°
  below the horizon). No singularity, so plain implicit derivatives pick the mip level, and a drift of the whole sky is a
  rotation of the coordinates. At 2048² a texel is ≈ 0.09° (≈ 2 m at the cloud base overhead).
- **Channels** (per texel): opacity; sky light reaching the cloud; sunlight scattered toward the viewer with the light at
  the zenith and 15° up in the E, S, W and N. Scattering is isotropic in the bake; the forward lobe and the silver lining
  through thin edges are added at run time. The dome weighs the five by the light's direction (cos² in azimuth, the zenith
  from 15° to 75°), once for the Sun and once for the Moon: no switch between them, and no change of textures as they move.
  Two RGBA8 textures; three cloud fetches a sky pixel with the cirrus, as many as the old low tier; no loop, no branch.
- **Three skies (few, scattered, broken), one loaded at a time.** The date's cloud amount (as before: seasonal chance,
  6–16 %) picks the sky: under 10 % few, under 14.5 % scattered, else broken; none on clear days. The amount's thresholds
  are chosen so that the default date (2026-11-02) is scattered ⚙. The sky's ground cover (8.5 / 19 / 36 % under the
  clouds' footprints) is what looks right, not the old amount. Each date starts the map at its own turn.
- **Drift: the map turns about the zenith by 0.5° a sim minute ⚙**, a pure function of the sim's time. It is not a wind (a
  wind would slide clouds overhead and change their size), but at these rates it reads as one. The clouds do not change
  shape. At speeds over 60× opacity is lowered as before.
- **By night the thin edges wear away** (opacity − 0.18 rescaled, following the day's heating) ⚙, in place of the old
  smaller cover. `?cumulus=` shows the sky whole.

## The renderer (`tools/bake/clouds.cpp`)

- **Shape ⚙**: each cloud is a heap of spheres with towers over an off-centre middle and knobs on both, drawn out along
  the wind, cut by a common flat base at 1.1 km above the viewer (the lifting condensation level), warped and swelled by
  cellular billows (230 and 105 m in the 30 m distance grid; 46, 22 and 10 m added while marching); patches ≈ 6 km across,
  and thin shreds beside the clouds. A dome of 33 km with the Earth's curvature. Explicit clouds gave separate, credible
  cumulus where a thresholded Perlin–Worley field gave one connected blanket or blobs.
- **Light**: the depth toward each light is swept into a 60 m volume; four fine steps add each billow's own shadow; four
  octaves of weaker attenuation stand in for multiple scattering; a "powder" term darkens creases seen with the light
  behind; bases are mottled by 190 and 75 m noise (a real base is not one grey) ⚙.
- **Files**: greyscale lossy WebP, two atlases a sky and size; colour channels dilated past the edges; sunlight stored as
  its square root. Compression error ≈ 1 / 255 rms in opacity, 3–5 / 255 in the light.

## Runtime

- Light on the clouds: the Sun's beam at 1.35 km up (transmittance, Earth's shadow), the Moon's with the Purkinje tint the
  ground gets, sky light from above, ground light on what sees little sky, a little diffuse sunlight through the cloud,
  warm undersides when the Sun is low; aerial perspective as before. Stars and the Sun's and Moon's discs are hidden by
  the same opacity.
- **Sizes**: 1024² maps and a 512² cirrus tile where `ao === 'volume'` or there is no post (≈ 11.5 MB of GPU memory, a
  0.3 MB download); 2048² and 1024² elsewhere (≈ 46 MB, ≈ 1.1 MB). A quality switch at run time keeps the first size.
- A worker fetches and decodes (main thread if it cannot); in play after 'firstFrame', fading in over 4 s; a screenshot
  waits. After a change of date the old sky is dropped and the new one fades in once loaded (a few seconds).
- The cirrus bake now makes only its own channel (one byte a texel; its texels are identical to before, checked in Node).

## Verification and limits

- Looked at in the app at 1280 × 720 on low and high (SwiftShader), from 300 amot over the Mount: sunrise + 20, sunrise +
  180, noon, sunset − 15 and a full-moon night, looking 15°, 35° and 80° up; the three skies and a clear date; a
  production build in play mode (nothing fetched before the first view, then the date's sky only).
- Not measured: frame time and upload hitch on the HD 4600, a phone, or any real GPU.
- The clouds still light nothing and cast no shadow; they neither grow nor dissolve; with one map per sky, days of the
  same kind show the same clouds turned differently.
