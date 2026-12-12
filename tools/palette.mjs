// The locked 52-color Cadence Isles dusk palette. Every sprite, tile and
// effect is snapped to these colors so the whole game reads as one piece.
// Run `node tools/palette.mjs` to write art/palette.png (a swatch) and art/palette.gpl (for Aseprite).
import sharp from 'sharp';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const PALETTE_GROUPS = {
  night: ['#0b0716', '#160e29', '#241640', '#33205a', '#463075', '#5b3a8c', '#7a55ad', '#9d7fcc'],
  rose: ['#5e1f3e', '#8a2e4f', '#b8475e', '#e06c6c', '#ff9a8a', '#ff4b3e'],
  amber: ['#6b3420', '#9a4f22', '#c9752e', '#ff7a2e', '#f2a65a', '#ffc983', '#fff0b0'],
  glow: ['#0f2a2e', '#134447', '#1a6360', '#23877c', '#2fb39a', '#6ff2d6', '#c4fff0'],
  water: ['#14233f', '#1f3a5e', '#2c5680', '#4479a3'],
  leaf: ['#12211a', '#1d3524', '#2a4b33', '#36613f', '#4d7f45', '#74a64f'],
  earth: ['#2a1a14', '#3b2a22', '#5c3d2b', '#8a5a3c', '#c48a5f', '#f0c8a0'],
  glass: ['#4a4752', '#8e8a99', '#cfeefc', '#f4ecff'],
  // Cool neutral greys for the Unison Choir's armor (Hushguard plate, archer mail). Added 2026-12-12;
  // without them dark charcoal snapped to teal.
  iron: ['#17161c', '#25242c', '#363540', '#5f5c69'],
};

export const PALETTE = Object.values(PALETTE_GROUPS).flat();

export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// OKLab gives perceptually even color distances, so snapping picks the
// color a person would call closest, not just the numerically closest.
function srgbToLinear(c) {
  c /= 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}
export function toOklab([r, g, b]) {
  const lr = srgbToLinear(r), lg = srgbToLinear(g), lb = srgbToLinear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

const PAL_RGB = PALETTE.map(hexToRgb);
const PAL_LAB = PAL_RGB.map(toOklab);

export function nearest(rgb) {
  const lab = toOklab(rgb);
  let best = 0, bestD = Infinity;
  for (let i = 0; i < PAL_LAB.length; i++) {
    const p = PAL_LAB[i];
    const d = (lab[0] - p[0]) ** 2 + (lab[1] - p[1]) ** 2 + (lab[2] - p[2]) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  return PAL_RGB[best];
}

async function writeSwatch() {
  mkdirSync('art', { recursive: true });
  const cell = 32;
  const groups = Object.entries(PALETTE_GROUPS);
  const w = 8 * cell, h = groups.length * cell;
  const buf = Buffer.alloc(w * h * 4);
  groups.forEach(([, colors], row) => {
    colors.forEach((hex, col) => {
      const [r, g, b] = hexToRgb(hex);
      for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) {
        const i = ((row * cell + y) * w + col * cell + x) * 4;
        const edge = x === 0 || y === 0;
        buf[i] = edge ? 0 : r; buf[i + 1] = edge ? 0 : g; buf[i + 2] = edge ? 0 : b; buf[i + 3] = 255;
      }
    });
  });
  await sharp(buf, { raw: { width: w, height: h, channels: 4 } }).png().toFile('art/palette.png');
  const gpl = ['GIMP Palette', 'Name: Cadence Isles Dusk', 'Columns: 8', '#',
    ...groups.flatMap(([name, colors]) => colors.map((hex, i) => `${hexToRgb(hex).map((v) => String(v).padStart(3)).join(' ')}\t${name}-${i + 1}`))];
  writeFileSync('art/palette.gpl', gpl.join('\n') + '\n');
  console.log(`Wrote art/palette.png and art/palette.gpl (${PALETTE.length} colors)`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await writeSwatch();
