// Snap a big painted image down to true pixel art on the locked palette.
//
//   node tools/snap.mjs art/raw/zorath-idle.png art/snapped/zorath-idle.png --size 32x48 [--trim] [--frames 4]
//
// --size   game-pixel size of ONE frame (e.g. 32x48 for a character)
// --frames how many frames sit side by side in the source strip (default 1)
// --trim   crop each frame to its painted content before scaling (one shared
//          scale for all frames, so a character stays the same size across a strip)
// Each game pixel becomes the average of its source cell, then the nearest
// palette color (OKLab). Transparency is kept where most of the cell is empty.
import sharp from 'sharp';
import { parseArgs } from 'node:util';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { nearest } from './palette.mjs';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    size: { type: 'string', default: '32x48' },
    frames: { type: 'string', default: '1' },
    trim: { type: 'boolean', default: false },
    alpha: { type: 'string', default: '0.5' },
    'key-color': { type: 'string' },
  },
});
const [input, output] = positionals;
if (!input || !output) {
  console.error('Usage: node tools/snap.mjs <in.png> <out.png> --size WxH [--frames N] [--trim]');
  process.exit(1);
}
const [fw, fh] = values.size.split('x').map(Number);
const frames = Number(values.frames);
const alphaCut = Number(values.alpha);
const key = values['key-color'] ? values['key-color'].replace('#', '') : null;
const keyRgb = key ? [0, 2, 4].map((i) => parseInt(key.slice(i, i + 2), 16)) : null;

const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height;
const at = (x, y) => (y * W + x) * 4;

// Treat a flat key color (e.g. a green screen) as transparent if asked.
if (keyRgb) {
  for (let i = 0; i < data.length; i += 4) {
    const d = Math.abs(data[i] - keyRgb[0]) + Math.abs(data[i + 1] - keyRgb[1]) + Math.abs(data[i + 2] - keyRgb[2]);
    if (d < 60) data[i + 3] = 0;
  }
}

const out = Buffer.alloc(fw * frames * fh * 4);
const srcFrameW = W / frames;

// Find each frame's painted bounds, then one scale that fits the largest.
const bounds = [];
for (let f = 0; f < frames; f++) {
  const fx0 = Math.round(f * srcFrameW), fx1 = Math.round((f + 1) * srcFrameW);
  let minX = fx1, maxX = fx0, minY = H, maxY = 0;
  for (let y = 0; y < H; y++) for (let x = fx0; x < fx1; x++) {
    if (data[at(x, y) + 3] > 32) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  }
  bounds.push({ fx0, fx1, minX, maxX, minY, maxY });
}
const sharedScale = Math.max(...bounds.filter((b) => b.maxX > b.minX)
  .map((b) => Math.max((b.maxX - b.minX + 1) / fw, (b.maxY - b.minY + 1) / fh)));

for (let f = 0; f < frames; f++) {
  const bb = bounds[f];
  let x0 = bb.fx0, x1 = bb.fx1, y0 = 0, y1 = H;
  if (values.trim && bb.maxX > bb.minX) {
    // Center each figure and stand it on the bottom edge.
    const bw = fw * sharedScale, bh = fh * sharedScale;
    x0 = Math.round((bb.minX + bb.maxX) / 2 - bw / 2); x1 = Math.round(x0 + bw);
    y1 = bb.maxY + 1; y0 = Math.round(y1 - bh);
  }
  const cellW = (x1 - x0) / fw, cellH = (y1 - y0) / fh;
  for (let ty = 0; ty < fh; ty++) for (let tx = 0; tx < fw; tx++) {
    let r = 0, g = 0, b = 0, n = 0, total = 0;
    const sx0 = Math.floor(x0 + tx * cellW), sx1 = Math.max(sx0 + 1, Math.floor(x0 + (tx + 1) * cellW));
    const sy0 = Math.floor(y0 + ty * cellH), sy1 = Math.max(sy0 + 1, Math.floor(y0 + (ty + 1) * cellH));
    for (let y = sy0; y < sy1; y++) for (let x = sx0; x < sx1; x++) {
      total++;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const i = at(x, y);
      if (data[i + 3] < 128) continue;
      r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
    }
    const o = (ty * fw * frames + f * fw + tx) * 4;
    if (n / total < alphaCut) continue;
    const [pr, pg, pb] = nearest([r / n, g / n, b / n]);
    out[o] = pr; out[o + 1] = pg; out[o + 2] = pb; out[o + 3] = 255;
  }
}

mkdirSync(dirname(output), { recursive: true });
await sharp(out, { raw: { width: fw * frames, height: fh, channels: 4 } }).png().toFile(output);
console.log(`Snapped ${input} to ${output} (${frames} frame(s) of ${fw}x${fh}).`);
