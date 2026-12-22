// The atlases for the app: <stage>/{skinCol,skinNrm,cloth}.png → <out>/*.webp at 2048² and 1024² (sharp, a build tool only).
//   SHARP=<dir with node_modules/sharp> node tools/bake/people/images.mjs <stage dir> <out dir>
// Blender's PNGs hold v = 0 in the last row; the app's textures have it in the first.
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { statSync } from 'node:fs';

const sharp = createRequire(join(process.env.SHARP || process.cwd(), 'x.js'))('sharp');
const [stage, out] = process.argv.slice(2);
const jobs = { skinCol: ['skin-col', { quality: 84, alphaQuality: 60, effort: 6, smartSubsample: true }], skinNrm: ['skin-nrm', { quality: 82, effort: 6, smartSubsample: true }], cloth: ['cloth', { quality: 86, alphaQuality: 80, effort: 6, smartSubsample: true }] };
for (const [src, [name, o]] of Object.entries(jobs)) {
  for (const s of [2, 1]) {
    if (s === 1 && src === 'skinNrm') continue;
    const f = join(out, `${name}-${s}k.webp`);
    // (colour and alpha are two pictures here, resized apart: sharp would darken the colour where the alpha is 0)
    const half = async (im) => (s === 1 ? sharp(await im.png().toBuffer()).resize(1024, 1024, { kernel: 'cubic' }) : im);
    let im = await half(sharp(join(stage, `${src}.png`)).flip().removeAlpha());
    if (src !== 'skinNrm') im = sharp(await im.png().toBuffer()).joinChannel(await (await half(sharp(join(stage, `${src}.png`)).flip().extractChannel(3))).png().toBuffer());
    await im.webp({ exact: true, ...o }).toFile(f);
    console.log(f, (statSync(f).size / 1024).toFixed(0), 'KB');
  }
}
