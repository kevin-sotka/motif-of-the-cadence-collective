// Paint one image with Nano Banana 3 on fal, always carrying the style key.
//
//   node tools/fal-generate.mjs --prompt tools/prompts/zorath-sheet.md --out art/raw/zorath-sheet.png \
//     [--ref art/refs/style-key.png --ref art/refs/zorath-seed.png] [--aspect 3:2] [--resolution 1K] [--transparent]
//
// Reads FAL_KEY from the environment or from .env.local (never committed).
// Every call is logged to art/spend.json, and the script refuses to run once
// the logged total reaches the budget (default $20, override with --budget).
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, extname } from 'node:path';
import { parseArgs } from 'node:util';

const ENDPOINT = 'https://fal.run/google/nano-banana-3/edit';
const TEXT_ONLY_ENDPOINT = 'https://fal.run/google/nano-banana-3';
const STYLE_KEY = 'art/refs/style-key.png';
const SPEND_LOG = 'art/spend.json';

const { values } = parseArgs({
  options: {
    prompt: { type: 'string' },
    out: { type: 'string' },
    ref: { type: 'string', multiple: true, default: [] },
    aspect: { type: 'string', default: 'auto' },
    resolution: { type: 'string', default: '1K' },
    transparent: { type: 'boolean', default: false },
    'no-style-key': { type: 'boolean', default: false },
    count: { type: 'string', default: '1' },
    budget: { type: 'string', default: '20' },
    seed: { type: 'string' },
  },
});

function fail(msg) {
  console.error(msg);
  process.exit(1);
}

function loadKey() {
  if (process.env.FAL_KEY) return process.env.FAL_KEY;
  if (existsSync('.env.local')) {
    const line = readFileSync('.env.local', 'utf8').split('\n').find((l) => l.startsWith('FAL_KEY='));
    if (line) return line.slice('FAL_KEY='.length).trim();
  }
  fail('No FAL_KEY. Put FAL_KEY=... in .env.local (it is git-ignored) or export it.');
}

function dataUri(path) {
  const mime = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' }[extname(path).toLowerCase()];
  if (!mime) fail(`Unsupported reference type: ${path}`);
  return `data:${mime};base64,${readFileSync(path).toString('base64')}`;
}

if (!values.prompt || !values.out) fail('Usage: --prompt <file or text> --out <png path> [--ref <png>]...');

const prompt = existsSync(values.prompt) ? readFileSync(values.prompt, 'utf8') : values.prompt;
const refs = [...values.ref];
if (!values['no-style-key']) {
  if (existsSync(STYLE_KEY)) refs.unshift(STYLE_KEY);
  else console.warn(`Note: ${STYLE_KEY} does not exist yet, so this request has no style key.`);
}

const spend = existsSync(SPEND_LOG) ? JSON.parse(readFileSync(SPEND_LOG, 'utf8')) : { total: 0, calls: [] };
const budget = Number(values.budget);
if (spend.total >= budget) fail(`Budget reached: $${spend.total.toFixed(2)} of $${budget}. Raise --budget to continue.`);

const body = {
  prompt,
  resolution: values.resolution,
  aspect_ratio: values.aspect,
  num_images: Number(values.count),
  output_format: 'png',
  background: values.transparent ? 'transparent' : 'auto',
  ...(values.seed ? { seed: Number(values.seed) } : {}),
  ...(refs.length ? { image_urls: refs.map(dataUri) } : {}),
};

console.log(`Painting ${values.out} with ${refs.length} reference image(s)...`);
const res = await fetch(refs.length ? ENDPOINT : TEXT_ONLY_ENDPOINT, {
  method: 'POST',
  headers: { Authorization: `Key ${loadKey()}`, 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});
if (!res.ok) fail(`fal returned ${res.status}: ${await res.text()}`);
const json = await res.json();

mkdirSync(dirname(values.out), { recursive: true });
const outs = [];
for (const [i, img] of (json.images ?? []).entries()) {
  const path = json.images.length > 1 ? values.out.replace(/\.png$/, `-${i + 1}.png`) : values.out;
  const bytes = img.url.startsWith('data:')
    ? Buffer.from(img.url.split(',')[1], 'base64')
    : Buffer.from(await (await fetch(img.url)).arrayBuffer());
  writeFileSync(path, bytes);
  outs.push(path);
}

const cost = Number(json.usage?.cost ?? 0.05 * outs.length);
// Re-read the log right before writing so parallel runs don't drop each other's entries.
if (existsSync(SPEND_LOG)) Object.assign(spend, JSON.parse(readFileSync(SPEND_LOG, 'utf8')));
spend.total = Math.round((spend.total + cost) * 10000) / 10000;
spend.calls.push({ at: new Date().toISOString(), out: values.out, refs: refs.length, cost });
writeFileSync(SPEND_LOG, JSON.stringify(spend, null, 2) + '\n');
console.log(`Saved ${outs.join(', ')}. Cost $${cost.toFixed(4)}, running total $${spend.total.toFixed(2)} of $${budget}.`);
