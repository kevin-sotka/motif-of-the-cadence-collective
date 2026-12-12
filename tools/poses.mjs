// Draw rough stick-figure pose guides for animation strips. The model paints
// the character over these, which keeps every frame on the same baseline.
//   node tools/poses.mjs   -> art/poses/walk-down.png (4 frames of 192 x 256)
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

const FW = 256, FH = 384;
// Each pose: [head, neck, hip, left hand, right hand, left foot, right foot] as [x, y] in a 24 x 32 pose grid, scaled up to fill each 32 x 48 frame (256 x 384 image pixels).
const WALK_DOWN = [
  { lh: [5, 17], rh: [19, 15], lf: [8, 31], rf: [16, 29] },  // contact
  { lh: [6, 18], rh: [18, 17], lf: [9, 31], rf: [15, 30], dip: 1 }, // down
  { lh: [7, 17], rh: [17, 17], lf: [10, 31], rf: [14, 31] }, // passing
  { lh: [19, 15], rh: [5, 17], lf: [16, 29], rf: [8, 31] },  // up (mirror of contact)
];

function figure(p, ox) {
  const s = FH / 32;
  ox += (FW - 24 * s) / 2;
  const dip = p.dip ?? 0;
  const P = ([x, y]) => `${ox + x * s},${y * s}`;
  const head = [12, 6 + dip], neck = [12, 11 + dip], hip = [12, 21 + dip];
  const line = (a, b) => `<line x1="${P(a).split(',')[0]}" y1="${P(a).split(',')[1]}" x2="${P(b).split(',')[0]}" y2="${P(b).split(',')[1]}" />`;
  return `
    <circle cx="${ox + head[0] * s}" cy="${head[1] * s}" r="${4 * s}" />
    ${line(neck, hip)} ${line(neck, p.lh)} ${line(neck, p.rh)} ${line(hip, p.lf)} ${line(hip, p.rf)}`;
}

async function strip(name, poses) {
  const w = FW * poses.length;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${FH}">
    <rect width="100%" height="100%" fill="white"/>
    <line x1="0" y1="${FH - 4}" x2="${w}" y2="${FH - 4}" stroke="#ccc" stroke-width="2"/>
    <g fill="none" stroke="black" stroke-width="10" stroke-linecap="round">${poses.map((p, i) => figure(p, i * FW)).join('')}</g>
  </svg>`;
  mkdirSync('art/poses', { recursive: true });
  await sharp(Buffer.from(svg)).png().toFile(`art/poses/${name}.png`);
  console.log(`Wrote art/poses/${name}.png`);
}

await strip('walk-down', WALK_DOWN);
