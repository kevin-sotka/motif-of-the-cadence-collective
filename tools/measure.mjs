// Measure the painted bounds of each frame in a raw strip, to pick a --scale
// for snap.mjs that keeps a character the same height across strips.
//
//   node tools/measure.mjs art/raw/liora-walk-up.png --frames 4 [--height 46] [--frame 0]
//
// Prints each frame's painted width and height in source pixels. With
// --height, also prints the scale that makes --frame (default: the tallest)
// that many game pixels tall. For attack and ability strips, measure a
// standing frame (usually the last one), since effects make others taller.
// Paint below alpha 32 (soft shadows) is ignored.
import sharp from 'sharp';
import { parseArgs } from 'node:util';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { frames: { type: 'string', default: '1' }, height: { type: 'string' }, frame: { type: 'string' } },
});
const [input] = positionals;
const frames = Number(values.frames);
const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height, cw = W / frames;
const sizes = [];
for (let f = 0; f < frames; f++) {
  const x0 = Math.round(f * cw), x1 = Math.round((f + 1) * cw);
  let minX = x1, maxX = x0, minY = H, maxY = 0;
  for (let y = 0; y < H; y++) for (let x = x0; x < x1; x++) {
    if (data[(y * W + x) * 4 + 3] > 32) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  }
  sizes.push({ w: maxX - minX + 1, h: maxY - minY + 1 });
  console.log(`frame ${f}: ${sizes[f].w} x ${sizes[f].h} px`);
}
if (values.height) {
  const pick = values.frame !== undefined ? sizes[Number(values.frame)] : sizes.reduce((a, b) => (b.h > a.h ? b : a));
  console.log(`scale ${(pick.h / Number(values.height)).toFixed(3)}`);
}
