// Draw rough stick-figure pose guides for animation strips. The model paints
// the character over these, which keeps every frame on the same baseline.
//   node tools/poses.mjs   -> art/poses/{walk-down,walk-up,walk-left,attack-down}.png
//   (4 frames of 256 x 384 image pixels each, one 32 x 48 game frame)
// Optional per-pose fields: dip (body drop), hx (head and torso shift in x),
// face ('left' draws a nose tick so the model reads a profile, 'back' draws a
// hair cross-hatch so it reads the back of the head), g (guitar as a thick
// orange bar from [x, y] to [x, y]).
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

// Walking up, away from the camera: same footfalls as walking down, seen from behind.
const WALK_UP = WALK_DOWN.map((p) => ({ ...p, face: 'back' }));

// Walking left in profile: legs scissor front and back, arms counter-swing.
const WALK_LEFT = [
  { lh: [16, 19], rh: [8, 18], lf: [7, 31], rf: [17, 31], face: 'left' },            // contact
  { lh: [14, 20], rh: [10, 20], lf: [9, 31], rf: [15, 30], dip: 1, face: 'left' },   // down
  { lh: [12, 21], rh: [12, 21], lf: [12, 31], rf: [13, 29], face: 'left' },          // passing
  { lh: [8, 18], rh: [16, 19], lf: [17, 31], rf: [7, 31], face: 'left' },            // up (mirror of contact)
];

// Guitar chord slash toward the camera: windup over the right shoulder,
// swing across, impact low in front, recover.
const ATTACK_DOWN = [
  { lh: [17, 9], rh: [19, 12], lf: [8, 31], rf: [16, 31], hx: 1, g: [[16, 12], [21, 1]] },          // windup
  { lh: [15, 13], rh: [11, 12], lf: [7, 31], rf: [16, 31], g: [[14, 15], [4, 6]] },                   // swing
  { lh: [9, 20], rh: [14, 18], lf: [6, 31], rf: [17, 31], dip: 2, hx: -1, g: [[15, 17], [3, 26]] },  // impact
  { lh: [7, 17], rh: [17, 17], lf: [8, 31], rf: [16, 31], g: [[6, 20], [18, 14]] },                   // recover
];

function figure(p, ox) {
  const s = FH / 32;
  ox += (FW - 24 * s) / 2;
  const dip = p.dip ?? 0, hx = p.hx ?? 0;
  const X = (x) => ox + x * s, Y = (y) => y * s;
  const head = [12 + hx, 6 + dip], neck = [12 + hx, 11 + dip], hip = [12, 21 + dip];
  const line = (a, b) => `<line x1="${X(a[0])}" y1="${Y(a[1])}" x2="${X(b[0])}" y2="${Y(b[1])}" />`;
  let extra = '';
  if (p.face === 'left') extra += line([head[0] - 4, head[1]], [head[0] - 6, head[1] + 1]);
  if (p.face === 'back') extra += line([head[0] - 2, head[1] - 2], [head[0] + 2, head[1] + 2]) + line([head[0] + 2, head[1] - 2], [head[0] - 2, head[1] + 2]);
  const guitar = p.g ? `<line x1="${X(p.g[0][0])}" y1="${Y(p.g[0][1])}" x2="${X(p.g[1][0])}" y2="${Y(p.g[1][1])}" stroke="#e06a1a" stroke-width="22" />` : '';
  return `${guitar}
    <circle cx="${X(head[0])}" cy="${Y(head[1])}" r="${4 * s}" />
    ${line(neck, hip)} ${line(neck, p.lh)} ${line(neck, p.rh)} ${line(hip, p.lf)} ${line(hip, p.rf)} ${extra}`;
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
await strip('walk-up', WALK_UP);
await strip('walk-left', WALK_LEFT);
await strip('attack-down', ATTACK_DOWN);
