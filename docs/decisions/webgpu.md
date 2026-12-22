# webgpu: stay on WebGL 2 for now

Format: **choice**: why; what was considered instead.

- **Ultra's two gains came to WebGL 2 instead**: bounced light is baked for every tier (`baked-light.md`) and smooth surfaces
  mirror the live picture (`render/ssr.js`). Photo mode gives the path-traced still. A WebGPU version was planned for these.
- **What a port would cost.** three's WebGPURenderer takes node materials (TSL) and ignores `onBeforeCompile`, `ShaderChunk`
  and GLSL `ShaderMaterial`s. The stone, people, sky, fire, rooms, shadows and post passes here are all written that way:
  about 90 places in 37 files, each checked by eye on four tiers. `postprocessing` and `n8ao` have no WebGPU build either.
  The two renderers would have to be kept in step for as long as phones and older machines need WebGL 2.
- **What it would add over today**: live bounced light from doors, torches and moving people, and compute-driven crowds.
- **Consider again when** the site no longer has to run on WebGL 2 alone, or when three can run GLSL chunks under WebGPU.
