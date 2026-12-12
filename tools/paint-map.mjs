// Paint Fernmouth section by section over the layout plan, then stitch it.
//
//   node tools/plan.mjs                         first: writes art/plan/sections/*.png
//   node tools/paint-map.mjs --dry-run          list the order and the refs, spend nothing
//   node tools/paint-map.mjs --limit 2          paint the next 2 unpainted sections
//   node tools/paint-map.mjs --only r2-c1       repaint one section (delete its raw file first to redo it)
//   node tools/paint-map.mjs --stitch           snap every painted section and build the full map
//
// Sections are painted outward from the village (r2-c1), so each new one has
// at least one finished neighbor attached and its edges line up. Every paint
// goes through tools/fal-generate.mjs, so the style key, the spend log and the
// budget stop all apply.
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import sharp from 'sharp';

const { values } = parseArgs({
  options: {
    limit: { type: 'string', default: '1' },
    only: { type: 'string' },
    'dry-run': { type: 'boolean', default: false },
    stitch: { type: 'boolean', default: false },
    start: { type: 'string', default: 'r2-c1' },
  },
});

const SECTION_PX = 128; // 8 tiles x 16 game px
const RAW = 'art/raw/sections';
const SNAPPED = 'art/snapped/sections';
const sections = JSON.parse(readFileSync('art/plan/sections.json', 'utf8'));
const byName = Object.fromEntries(sections.map((s) => [s.name, s]));
const land = sections.filter((s) => s.land > 0);
const neighbors = (s) => [[-1, 0], [0, -1], [0, 1], [1, 0]]
  .map(([dr, dc]) => byName[`r${s.row + dr}-c${s.col + dc}`])
  .filter((n) => n && n.land > 0);

// Breadth-first from the start section.
const order = [];
const seen = new Set([values.start]);
const queue = [byName[values.start]];
while (queue.length) {
  const s = queue.shift();
  order.push(s);
  for (const n of neighbors(s)) if (!seen.has(n.name)) { seen.add(n.name); queue.push(n); }
}
for (const s of land) if (!seen.has(s.name)) order.push(s); // islands not linked to the start

if (values.stitch) {
  mkdirSync(SNAPPED, { recursive: true });
  const cols = Math.max(...sections.map((s) => s.col)) + 1;
  const rows = Math.max(...sections.map((s) => s.row)) + 1;
  const layers = [];
  const water = 'art/snapped/fernmouth-water.png';
  for (const s of sections) {
    const raw = `${RAW}/${s.name}.png`;
    let tile = null;
    if (existsSync(raw)) {
      tile = `${SNAPPED}/${s.name}.png`;
      execFileSync('node', ['tools/snap.mjs', raw, tile, '--size', `${SECTION_PX}x${SECTION_PX}`, '--alpha', '0'], { stdio: 'inherit' });
    } else if (existsSync(water)) tile = water;
    if (tile) layers.push({ input: tile, left: s.col * SECTION_PX, top: s.row * SECTION_PX });
  }
  mkdirSync('public/assets/maps', { recursive: true });
  const out = 'public/assets/maps/fernmouth.png';
  await sharp({ create: { width: cols * SECTION_PX, height: rows * SECTION_PX, channels: 4, background: '#14233f' } })
    .composite(layers).png().toFile(out);
  console.log(`Stitched ${layers.length} sections into ${out}. Crop to 1344 x 640 in game (84 x 40 tiles).`);
  process.exit(0);
}

const todo = values.only ? [byName[values.only]] : order.filter((s) => !existsSync(`${RAW}/${s.name}.png`)).slice(0, Number(values.limit));
if (!todo[0]) { console.log('Nothing left to paint.'); process.exit(0); }
for (const s of todo) {
  const refs = [`art/plan/sections/${s.name}.png`, ...neighbors(s).map((n) => `${RAW}/${n.name}.png`).filter(existsSync)];
  const args = ['tools/fal-generate.mjs', '--prompt', 'tools/prompts/fernmouth-tiles.md', '--aspect', '1:1', '--out', `${RAW}/${s.name}.png`, ...refs.flatMap((r) => ['--ref', r])];
  console.log(`${s.name}: ${refs.length - 1} finished neighbor(s)`);
  if (values['dry-run']) continue;
  execFileSync('node', args, { stdio: 'inherit' });
}
if (values['dry-run']) console.log(`Order: ${order.map((s) => s.name).join(' ')}`);
