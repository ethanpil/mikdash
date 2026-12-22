# Photo mode (`src/photo/`)

The visitor stops the moment; the view is drawn again by following light paths, sharper by the second; they save a PNG
or go back to the walk. `ctx.photo.open()` (`main.js`) loads `src/photo/` on demand and resolves when the visitor is
back. `?photo=1` opens it after the first frame.

- **Our own tracer over `three-mesh-bvh`, not `three-gpu-pathtracer`** — the library reads `material.map`, `color`,
  `roughness`. Here stone, terrain, robes and animals get their look inside `onBeforeCompile` (analytic joints, macro tint,
  wear, people's patterns), so it would trace a different building: no joints, no wear, wrong tints. It also wants every
  figure skinned on the CPU and every texture resampled into one array of one size, and its newer releases want a newer
  three than r186. — Alternative: bake each patched material to plain maps
  first: minutes of work and gigabytes at this scale.
- **The first surface is drawn by the live materials' own shaders** (`snapshot.js surfaceMaterial`) — a twin of each
  material keeps its whole shader up to `#include <lights_physical_fragment>` and then writes down position, normal,
  colour, roughness, metal, glow and small-scale occlusion instead of lighting them. Hue and pattern are the walk's by
  construction. A twin shares the live material's textures and uniforms; disposing it frees only its programs.
- **The world light travels through comes from the same twins drawn as points** (`capture`) — one pixel a vertex, read back:
  instancing, GPU skinning, door and curtain poses are already applied. So nothing in `src/photo` knows how figures are
  built. What it relies on is listed at the head of `snapshot.js` (stock three: a lit Mesh or InstancedMesh with a
  MeshStandardMaterial, `mvPosition`, the `lights_physical_fragment` include).
- **Light** — the Sun or Moon is `env.keyLight` with a disc of its true width; the sky is env's own dome shader rendered to
  a small cube without discs and clouds (the clouds light nothing in the walk either); fires are the 48 strongest of
  `ctx.fx.fires`, at fx's candela and colour, as small balls; the air is env's fog chunk. Up to five bounces.
- **The picture goes back through the live post chain** (`tracer.js hook`) — it takes the place of the scene's pass, with
  depth, so flames, smoke, bloom, exposure, white balance, AgX and the anti-aliasing are the live ones, not copies. AO,
  screen reflections and fx's painted firelight on floors are switched off meanwhile: the paths carry them.
- **Inside a room the picture is brought to the walk's brightness** (`tracer.js adapt`) — see "Rooms" below.
- **Grain** — an edge-stopping filter works on the light divided by the surface's colour, as wide as each pixel's own scatter
  says is noise, so it fades as passes add up and never touches the stones' pattern. Single samples are capped at
  24 × display white, which loses a little light in very bright caustics.
- **Small pieces of work** — one draw call is one tile (32–512 px) × one bounce; calls are handed over in groups held near
  24 ms by a fence, and the tile shrinks on a slow GPU, so the driver's watchdog has nothing to stop.
- **Fires in the eye's own room are sampled apart from the rest** — chosen together, the altar's pyre outside (20 000 cd)
  took nearly every sample in the Kodesh from the Menorah's lamps (3 cd), though the walls hide it.
- **Offered by `quality.photo`** — high and ultra, not on phones: it needs the post chain, and medium is the tier of weak
  integrated graphics (`?photo=1` opens it there all the same). On top of that the card must
  have float render targets, 4 draw buffers and 16 texture units, else the visitor is told which of the two is missing.
- **The tree is built only in a worker** — a fallback on the main thread made the bundler split `three-mesh-bvh` out of the
  player's chunk, i.e. changed every boot.

## Rooms

Outdoors the paths and the walk agree without any help. In the gilded Kodesh at night they do not: the walk estimates what
gold walls pass to one another (`env/interiors.js` FILL_GAIN, the probe's two or three passes), the paths carry all of it,
and give three to four times the light, redder. Exposure and white balance are set for the walk's estimate, so the
unadapted picture came out bright orange. So in a room the finished light is multiplied by one colour that brings the
picture's mean brightness and tint to those of the live frame, measured once from the live scene (`METER`). Of the difference in tint only
half is taken back (all of it turned sky-lit corners navy), and a room that has to be brightened has its rare bright samples cut
that much lower. Where the light
falls stays the paths' own: walls far from the lamps are relatively brighter than in the walk. — Alternative: raise env's
estimate; that changes every tier's night Kodesh, which was calibrated by eye and probe.


## Limits

- 1.5 M triangles (0.75 M where the device reports under 8 GB): the smallest as seen from the camera go first. At most
  2560 × 1440 pixels, ≈ 125 bytes a pixel of buffers, ≈ 65 MB for the triangles and about as much for the tree.
- What a ray meets after the first surface has one flat colour a triangle: a mirror-like surface shows no joints or
  patterns, and flames are not seen in it, only their light.
- Figures behind the camera that the people system has culled cast no shadow and show in no reflection.
- Cloth sheen, skin's translucency and thin cloth letting light through are left out; the live metal tricks too.
- Smoke is the live one: it neither shades the ground nor is lit by the paths.
- Opened again, it starts from nothing: it keeps no memory of the last picture.

## Checked, on a software renderer (no GPU was at hand)

- `node src/photo/dev/check.mjs`: scenes with known answers. White, grey and metal balls under an even sky keep its light;
  Sun and lamp on a plane give the computed value; a closed box is black; the sky's direction; a resize; a material
  rewritten by `onBeforeCompile`, an instanced and a textured one; nothing left on the card afterwards.
- The Azarah at the third hour, medium, 480 × 270, 16 passes: means over a 4 × 3 grid within 14 of 255 of the live
  frame, but for two blocks of shaded wall and pavement on the left, 25 and 34 darker than the walk has them. The Kodesh at night, medium, facing the
  Menorah, 22 passes, and looking west.
- Leaving by Esc after two passes, before the first pass, and three times over: geometries, textures and programs return to
  the same counts, and the walk runs on. Saving, a resize, Hebrew, the low tier's message, a lost context.

**Not checked:** any real GPU: speed, the D3D11 compile time of the two tracing shaders (they hold a loop with a stack,
which ANGLE may take seconds over), and how the 24 ms groups behave there. High and ultra were not run (same path, other
post passes). Nothing was run at full size or to the full 512 passes.
