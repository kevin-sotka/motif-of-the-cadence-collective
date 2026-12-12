#!/usr/bin/env node
/**
 * Download ElevenLabs SFX takes and install the picked take of each sound.
 *
 *   node tools/fetch-sfx.mjs <manifest.json>     download every take, install take 1
 *   node tools/fetch-sfx.mjs --pick dash=3 encore=2   install a different take
 *
 * The manifest is either JSON { "<sfx key>": ["<take 1 url>", ...], ... } or a
 * text file with one sound per line: <key> <take> <take> ..., where a take is
 * a full URL or the short form <session>/<generation>/<expires>/<signature>.
 * Takes land in art/sfx/takes/<key>-<n>.mp3 (kept for re-picking).
 * The installed file is public/assets/sfx/<key>.mp3. If ffmpeg is on PATH the
 * installed copy gets leading/trailing silence trimmed and a short fade-out.
 */
import { mkdir, writeFile, copyFile, readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const TAKES = 'art/sfx/takes';
const OUT = 'public/assets/sfx';
const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;

async function install(key, take) {
  const src = path.join(TAKES, `${key}-${take}.mp3`);
  const dst = path.join(OUT, `${key}.mp3`);
  if (hasFfmpeg) {
    const filter = 'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,afade=t=in:d=0.02,areverse';
    const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', src, '-af', filter, '-ac', '1', '-b:a', '96k', dst]);
    if (r.status === 0) return console.log(`installed ${key} (take ${take}, trimmed)`);
  }
  await copyFile(src, dst);
  console.log(`installed ${key} (take ${take})`);
}

/** The ElevenLabs workspace ID, from the environment or .env.local (never committed). */
function workspaceId() {
  if (process.env.ELEVENLABS_WORKSPACE) return process.env.ELEVENLABS_WORKSPACE;
  try {
    const line = readFileSync('.env.local', 'utf8').split('\n').find((l) => l.startsWith('ELEVENLABS_WORKSPACE='));
    if (line) return line.slice('ELEVENLABS_WORKSPACE='.length).trim();
  } catch { /* no .env.local */ }
  console.error('No ELEVENLABS_WORKSPACE. Put ELEVENLABS_WORKSPACE=... in .env.local (it is git-ignored) or export it.');
  process.exit(1);
}

const args = process.argv.slice(2);
await mkdir(TAKES, { recursive: true });
await mkdir(OUT, { recursive: true });

if (args[0] === '--pick') {
  for (const pair of args.slice(1)) {
    const [key, take] = pair.split('=');
    await install(key, Number(take));
  }
} else if (args[0]) {
  const raw = await readFile(args[0], 'utf8');
  const BASE = `https://elevenlabsusercontent.com/database/workspace/${workspaceId()}/content_generation/`;
  const expand = (t) => {
    if (t.startsWith('http')) return t;
    const [sid, gid, exp, sig] = t.split('/');
    return `${BASE}${sid}/${gid}/content.mp3?Expires=${exp}&KeyName=assets-cdn-key-1&Signature=${sig}`;
  };
  const manifest = args[0].endsWith('.json')
    ? JSON.parse(raw)
    : Object.fromEntries(raw.trim().split('\n').map((l) => { const [k, ...t] = l.trim().split(/\s+/); return [k, t.map(expand)]; }));
  for (const [key, urls] of Object.entries(manifest)) {
    for (let i = 0; i < urls.length; i++) {
      const res = await fetch(urls[i]);
      if (!res.ok) {
        console.error(`${key} take ${i + 1}: HTTP ${res.status} (links expire about two hours after they are made)`);
        continue;
      }
      await writeFile(path.join(TAKES, `${key}-${i + 1}.mp3`), Buffer.from(await res.arrayBuffer()));
    }
    await install(key, 1);
  }
} else {
  console.log('usage: node tools/fetch-sfx.mjs <manifest.json> | --pick key=n ...');
}
