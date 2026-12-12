// Render the Fernmouth layout plan (src/data/fernmouth.ts) as color-coded
// images for fal to paint over, one 8 x 8 tile section at a time.
//
//   node tools/plan.mjs
//     -> art/plan/fernmouth-plan.png        the whole island, 8 px per tile (for reference)
//     -> art/plan/sections/rR-cC.png        1024 x 1024 plan sections, 128 px per tile
//     -> art/plan/sections.json             which sections have land (the ones worth painting)
//
// Needs Node 22.18 or newer (it imports the TypeScript layout directly).
// On an older Node, run: node --experimental-strip-types tools/plan.mjs
import sharp from 'sharp';
import { mkdirSync, writeFileSync } from 'node:fs';
import { buildFernmouth, T, MAP_W, MAP_H } from '../src/data/fernmouth.ts';

export const SECTION = 8; // tiles per side
const TILE = 128; // image px per tile in a section (8 image px per game px)

// Legend colors. Keep in sync with tools/prompts/fernmouth-tiles.md.
const COLOR = {
  [T.WATER]: '#0b1a3a', // dark navy
  [T.BANK]: '#3a2a3a',  // dark blue-brown: the island's front face
  [T.MUD]: '#5a5a5a',   // dark grey
  [T.WALK]: '#a0683c',  // warm brown, with plank stripes
  [T.ROOT]: '#2e8b3a',  // green block
  [T.FERN]: '#5a5a5a',  // mud, with a teal plus mark
  [T.GLASS]: '#cfeefc', // pale blue
  [T.GATE]: '#c0303a',  // red block
};

function tileSvg(t, x, y, s) {
  const base = `<rect x="${x}" y="${y}" width="${s}" height="${s}" fill="${COLOR[t] ?? COLOR[T.WATER]}"/>`;
  if (t === T.WALK) {
    let stripes = '';
    for (let i = 1; i < 4; i++) stripes += `<rect x="${x}" y="${y + (i * s) / 4 - s / 32}" width="${s}" height="${s / 16}" fill="#6e4426"/>`;
    return base + stripes;
  }
  if (t === T.FERN) {
    const c = s / 2, w = s / 8, l = s * 0.6;
    return base + `<rect x="${x + c - w / 2}" y="${y + c - l / 2}" width="${w}" height="${l}" fill="#2fe0c0"/>` +
      `<rect x="${x + c - l / 2}" y="${y + c - w / 2}" width="${l}" height="${w}" fill="#2fe0c0"/>`;
  }
  return base;
}

function render(grid, x0, y0, w, h, s) {
  let body = '';
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const t = grid[y0 + y]?.[x0 + x] ?? T.WATER;
    body += tileSvg(t, x * s, y * s, s);
  }
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w * s}" height="${h * s}">${body}</svg>`)).png();
}

const { grid } = buildFernmouth();
mkdirSync('art/plan/sections', { recursive: true });
await render(grid, 0, 0, MAP_W, MAP_H, 8).toFile('art/plan/fernmouth-plan.png');

const sections = [];
for (let r = 0; r * SECTION < MAP_H; r++) {
  for (let c = 0; c * SECTION < MAP_W; c++) {
    let land = 0;
    for (let y = r * SECTION; y < Math.min(MAP_H, (r + 1) * SECTION); y++)
      for (let x = c * SECTION; x < Math.min(MAP_W, (c + 1) * SECTION); x++)
        if (grid[y][x] !== T.WATER) land++;
    const name = `r${r}-c${c}`;
    sections.push({ name, row: r, col: c, tileX: c * SECTION, tileY: r * SECTION, land });
    if (land) await render(grid, c * SECTION, r * SECTION, SECTION, SECTION, TILE).toFile(`art/plan/sections/${name}.png`);
  }
}
writeFileSync('art/plan/sections.json', JSON.stringify(sections, null, 2) + '\n');
const painted = sections.filter((s) => s.land);
console.log(`Wrote art/plan/fernmouth-plan.png and ${painted.length} land sections (of ${sections.length}); open water uses the tiling water texture instead.`);
console.log(painted.map((s) => s.name).join(' '));
