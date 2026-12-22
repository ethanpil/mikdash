// Can a 2D canvas be read back truly? Browsers that guard against fingerprinting hand back noise or blanks without an error,
// and data decoded from an image that way (light, clouds) would be noise. Throws then: the callers have a fallback. No DOM.
export function assertReadable(g) {
  for (const v of [40, 200]) {
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(0, 0, 8, 8);
    if (g.getImageData(0, 0, 8, 8).data.some((x, i) => Math.abs(x - (i % 4 === 3 ? 255 : v)) > 2)) throw new Error('canvas cannot be read');
  }
  g.clearRect(0, 0, 8, 8);
}
