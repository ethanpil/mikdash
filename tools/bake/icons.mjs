// Rebuilds the PNG icons from the logo's small form, public/icons/mark.svg (a blue tile with rounded corners):
//   node tools/bake/icons.mjs
// favicon-32, icon-192, icon-512: the tile as drawn. maskable-512 and apple-180: the system cuts the corners itself, so
// the blue fills the square; the front stands inside the maskable icon's safe circle.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { launchBrowser } from '../browser.mjs';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/icons');
const svg = fs.readFileSync(path.join(dir, 'mark.svg'), 'utf8');
const bg = /<rect[^>]*fill="(#[0-9a-f]+)"/.exec(svg)[1];
const { browser } = await launchBrowser(chromium);
const page = await browser.newPage();
const front = svg.replace(/<rect[^>]*\/>/, ''); // the drawing without its tile
for (const [name, size, scale] of [['favicon-32', 32, 0], ['icon-192', 192, 0], ['icon-512', 512, 0], ['maskable-512', 512, 0.72], ['apple-180', 180, 0.9]]) {
  await page.setViewportSize({ width: size, height: size });
  const px = size * (scale || 1);
  await page.setContent(`<style>html,body{margin:0;background:transparent}div{width:${size}px;height:${size}px;${scale ? `background:${bg};` : ''}display:grid;place-items:center}svg{width:${px}px;height:${px}px;display:block}</style><div>${scale ? front : svg}</div>`);
  await page.screenshot({ path: path.join(dir, `${name}.png`), omitBackground: true });
  console.log(`${name}.png ${fs.statSync(path.join(dir, `${name}.png`)).size} bytes`);
}
await browser.close();
