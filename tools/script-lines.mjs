// Turns docs/script/fernmouth.md into a CSV for the voicing pass.
// Usage: node tools/script-lines.mjs [script.md] [out.csv]
import { readFileSync, writeFileSync } from 'node:fs';

const src = process.argv[2] ?? 'docs/script/fernmouth.md';
const out = process.argv[3] ?? src.replace(/\.md$/, '-lines.csv');
const LINE = /^- \*\*([A-Z0-9-]+)\*\* · ([A-Z ]+) · (VO|BARK|TEXT) · (.+)$/;

const rows = [];
const seen = new Set();
let scene = '';
for (const raw of readFileSync(src, 'utf8').split('\n')) {
  if (raw.startsWith('## ') || raw.startsWith('### ')) scene = raw.replace(/^#+ /, '');
  const m = raw.match(LINE);
  if (!m) continue;
  const [, id, speaker, kind, body] = m;
  if (seen.has(id)) throw new Error(`Duplicate line id ${id}`);
  seen.add(id);
  const kevin = body.includes("*Kevin's line*");
  const voiceText = body.replace(/\s*\*Kevin's line\*\s*$/, '').trim(); // with [tags], for ElevenLabs
  const screenText = voiceText.replace(/\[[^\]]*\]\s*/g, '').trim(); // tags stripped, for the game
  if (/[\u2013\u2014]/.test(voiceText)) throw new Error(`${id} has an en or em dash`);
  rows.push({ id, scene, speaker, kind, voiced: kind === 'TEXT' ? 'no' : 'yes', kevin: kevin ? 'yes' : '', voiceText, screenText });
}

const cols = ['id', 'scene', 'speaker', 'kind', 'voiced', 'kevin', 'voiceText', 'screenText'];
const esc = (v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
writeFileSync(out, [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n') + '\n');

const by = (k) => rows.reduce((a, r) => ((a[r[k]] = (a[r[k]] ?? 0) + 1), a), {});
console.log(`${rows.length} lines -> ${out}`);
console.log('by kind', by('kind'));
console.log('lines by speaker', by('speaker'));
