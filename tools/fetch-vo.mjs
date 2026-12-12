#!/usr/bin/env node
/**
 * Download the ElevenLabs voice takes for the Fernmouth script and install them.
 *
 *   node tools/fetch-vo.mjs <manifest.txt>   download every line, then install
 *   node tools/fetch-vo.mjs                  install from art/vo/takes only
 *
 * The manifest has one line per take: <LINE-ID> <session>/<generation>/<expires>/<signature>
 * (or a full URL). Takes land in art/vo/takes/<LINE-ID>.mp3 (gitignored; one take per line).
 * Installed files are public/assets/vo/<LINE-ID>.mp3, trimmed and re-encoded to
 * 96 kbps mono when ffmpeg is on PATH. Lines that reuse another line's audio are
 * copied, see SHARED below.
 */
import { mkdir, writeFile, copyFile, readFile, readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const TAKES = 'art/vo/takes';
const OUT = 'public/assets/vo';
const BASE = `https://elevenlabsusercontent.com/database/workspace/${process.env.ELEVENLABS_WORKSPACE}/content_generation/`;
/** Lines whose words match another line exactly, so they share its take. */
const SHARED = { 'CF-33': 'CF-23', 'TA-SW-01': 'CO-06' };
const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;

const expand = (t) => {
  if (t.startsWith('http')) return t;
  const [sid, gid, exp, sig] = t.split('/');
  return `${BASE}${sid}/${gid}/content.mp3?Expires=${exp}&KeyName=assets-cdn-key-1&Signature=${sig}`;
};

await mkdir(TAKES, { recursive: true });
await mkdir(OUT, { recursive: true });

const manifestPath = process.argv[2];
if (manifestPath) {
  const lines = (await readFile(manifestPath, 'utf8')).trim().split('\n');
  const failed = [];
  for (const l of lines) {
    const [id, take] = l.trim().split(/\s+/);
    const res = await fetch(expand(take));
    if (!res.ok) { failed.push(id); continue; }
    await writeFile(path.join(TAKES, `${id}.mp3`), Buffer.from(await res.arrayBuffer()));
  }
  console.log(`downloaded ${lines.length - failed.length} of ${lines.length}`);
  if (failed.length) console.error(`failed (links expire about two hours after they are made): ${failed.join(' ')}`);
}

// Trim silence at both ends, keep a 30 ms lead-in so consonants are not clipped.
const FILTER = 'silenceremove=start_periods=1:start_threshold=-50dB,adelay=30,areverse,silenceremove=start_periods=1:start_threshold=-50dB,afade=t=in:d=0.03,areverse';
let n = 0;
for (const f of (await readdir(TAKES)).filter((x) => x.endsWith('.mp3')).sort()) {
  const src = path.join(TAKES, f);
  const dst = path.join(OUT, f);
  const r = hasFfmpeg ? spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', src, '-af', FILTER, '-ac', '1', '-b:a', '96k', '-map_metadata', '-1', dst]) : { status: 1 };
  if (r.status !== 0) await copyFile(src, dst);
  n++;
}
for (const [id, from] of Object.entries(SHARED)) await copyFile(path.join(OUT, `${from}.mp3`), path.join(OUT, `${id}.mp3`));
console.log(`installed ${n} takes${hasFfmpeg ? ' (trimmed)' : ''} plus ${Object.keys(SHARED).length} shared lines into ${OUT}`);
