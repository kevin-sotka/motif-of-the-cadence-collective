// Make a normal map for a snapped sprite or sheet, so Phaser's Light2D can
// light it (crystals glowing on ferns, spells lighting the stones). This is
// the free stand-in for painting a second image per sprite.
//
//   node tools/normals.mjs art/snapped/zorath-idle.png art/normals/zorath-idle_n.png [--strength 1.2]
//
// Height comes from distance to the sprite's edge (a rounded "pillow")
// plus a little luminance for surface detail.
import sharp from 'sharp';
import { parseArgs } from 'node:util';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { strength: { type: 'string', default: '1.2' }, detail: { type: 'string', default: '0.35' } },
});
const [input, output] = positionals;
if (!input || !output) {
  console.error('Usage: node tools/normals.mjs <sprite.png> <out_n.png> [--strength 1.2]');
  process.exit(1);
}
const strength = Number(values.strength);
const detail = Number(values.detail);
const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height;
const solid = (x, y) => x >= 0 && y >= 0 && x < W && y < H && data[(y * W + x) * 4 + 3] > 127;

// Distance to the nearest empty pixel, capped, by breadth-first search.
const CAP = 4;
const dist = new Float32Array(W * H).fill(CAP);
const queue = [];
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  if (!solid(x, y)) { dist[y * W + x] = 0; queue.push([x, y]); }
}
for (let q = 0; q < queue.length; q++) {
  const [x, y] = queue[q];
  const d = dist[y * W + x];
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
    const ni = ny * W + nx;
    if (dist[ni] > d + 1) { dist[ni] = d + 1; queue.push([nx, ny]); }
  }
}
const height = new Float32Array(W * H);
for (let i = 0; i < W * H; i++) {
  const lum = (0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]) / 255;
  height[i] = Math.sqrt(dist[i] / CAP) + detail * lum * (dist[i] > 0 ? 1 : 0);
}
const h = (x, y) => height[Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))];

const out = Buffer.alloc(W * H * 4);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const o = (y * W + x) * 4;
  if (!solid(x, y)) { out[o] = 128; out[o + 1] = 128; out[o + 2] = 255; out[o + 3] = 0; continue; }
  const dx = (h(x + 1, y - 1) + 2 * h(x + 1, y) + h(x + 1, y + 1)) - (h(x - 1, y - 1) + 2 * h(x - 1, y) + h(x - 1, y + 1));
  const dy = (h(x - 1, y + 1) + 2 * h(x, y + 1) + h(x + 1, y + 1)) - (h(x - 1, y - 1) + 2 * h(x, y - 1) + h(x + 1, y - 1));
  let nx = -dx * strength, ny = dy * strength, nz = 1;
  const len = Math.hypot(nx, ny, nz);
  nx /= len; ny /= len; nz /= len;
  out[o] = Math.round((nx * 0.5 + 0.5) * 255);
  out[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
  out[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
  out[o + 3] = 255;
}
mkdirSync(dirname(output), { recursive: true });
await sharp(out, { raw: { width: W, height: H, channels: 4 } }).png().toFile(output);
console.log(`Wrote ${output}`);
