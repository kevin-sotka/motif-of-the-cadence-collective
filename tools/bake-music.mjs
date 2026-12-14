#!/usr/bin/env node
/**
 * Turn The Deluxxe's WAV masters into the game's web music.
 *
 *   npm run music            bake every master in art/music/masters/
 *
 * Masters are named the way the music brief asks:
 *   <track>_<bpm>bpm_<bars>bars.wav            a full mix
 *   <track>_<bpm>bpm_<bars>bars_<stem>.wav     one stem of a track
 *
 * For each file this:
 *   1. cuts it to exactly <bars> bars at <bpm> (padding short stems with silence),
 *   2. folds anything past the last bar line (the reverb tail) back onto bar 1,
 *      so the loop is seamless (skipped for one-shots, see ONE_SHOTS),
 *   3. drops it 6 dB so stems can be summed in game without clipping,
 *   4. encodes MP3 (mono when the master is mono) to public/assets/music/<track>/<stem or mix>.mp3,
 * then writes public/assets/music/manifest.json, which the game reads at run time.
 *
 * Masters are kept out of git (see .gitignore); the MP3s and manifest are committed.
 */
import { readdirSync, readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

/** Override with MUSIC_MASTERS=<dir> to bake from another folder. */
const MASTERS = process.env.MUSIC_MASTERS ?? 'art/music/masters';
/**
 * Sample-exact pad/trim copies of masters that did not start on beat 1 (see
 * docs/music-tracker.md). A file here is baked in place of the master of the same name.
 */
const ALIGNED = 'art/music/aligned';
const OUT = 'public/assets/music';
const GAIN_DB = -6;
/** Tracks that play once and keep their natural tail. Stingers are matched by name. */
const ONE_SHOTS = new Set(['rootbell-rings', 'harmonia-vision', 'credits']);
/** Stem names that are reference bounces, skipped by the bake. */
const REFERENCE_STEMS = new Set(['fullband']);
const NAME = /^(.+?)_(\d+(?:\.\d+)?)bpm_(\d+)bars(?:_([a-z0-9-]+))?\.wav$/i;

function readWav(file) {
  const b = readFileSync(file);
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE') throw new Error('not a WAV');
  let p = 12;
  let fmt = null;
  let data = null;
  while (p + 8 <= b.length) {
    const id = b.toString('ascii', p, p + 4);
    const size = b.readUInt32LE(p + 4);
    if (id === 'fmt ') {
      fmt = { format: b.readUInt16LE(p + 8), channels: b.readUInt16LE(p + 10), rate: b.readUInt32LE(p + 12), bits: b.readUInt16LE(p + 22) };
      if (fmt.format === 0xfffe) fmt.format = b.readUInt16LE(p + 32); // WAVE_FORMAT_EXTENSIBLE
    } else if (id === 'data') {
      data = b.subarray(p + 8, p + 8 + size);
    }
    p += 8 + size + (size & 1);
  }
  if (!fmt || !data) throw new Error('missing fmt or data chunk');
  const { channels, bits, format } = fmt;
  const bytes = bits / 8;
  const frames = Math.floor(data.length / (bytes * channels));
  const ch = Array.from({ length: channels }, () => new Float32Array(frames));
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < channels; c++) {
      const o = (i * channels + c) * bytes;
      let v;
      if (format === 3 && bits === 32) v = data.readFloatLE(o);
      else if (bits === 16) v = data.readInt16LE(o) / 32768;
      else if (bits === 24) v = data.readIntLE(o, 3) / 8388608;
      else if (bits === 32) v = data.readInt32LE(o) / 2147483648;
      else throw new Error(`${bits}-bit WAV not supported`);
      ch[c][i] = v;
    }
  }
  return { rate: fmt.rate, bits, ch };
}

function writeFloatWav(file, rate, ch) {
  const frames = ch[0].length;
  const n = ch.length;
  const b = Buffer.alloc(44 + frames * n * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + frames * n * 4, 4); b.write('WAVE', 8);
  b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(3, 20); b.writeUInt16LE(n, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * n * 4, 28); b.writeUInt16LE(n * 4, 32); b.writeUInt16LE(32, 34);
  b.write('data', 36); b.writeUInt32LE(frames * n * 4, 40);
  for (let i = 0; i < frames; i++) for (let c = 0; c < n; c++) b.writeFloatLE(ch[c][i], 44 + (i * n + c) * 4);
  writeFileSync(file, b);
}

const db = (v) => (v > 0 ? (20 * Math.log10(v)).toFixed(1) : '-inf');

const files = readdirSync(MASTERS).filter((f) => f.toLowerCase().endsWith('.wav')).sort();
if (!files.length) {
  console.log(`No masters in ${MASTERS}.`);
  process.exit(0);
}
const tmp = path.join(os.tmpdir(), `bake-music-${process.pid}.wav`);
const today = new Date();
const manifest = { generated: `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`, gainDb: GAIN_DB, tracks: {} };
const offSpec = [];
const warnings = [];

for (const file of files) {
  const m = NAME.exec(file);
  if (!m) { warnings.push(`${file}: name does not match <track>_<bpm>bpm_<bars>bars[_<stem>].wav, skipped`); continue; }
  const [, track, bpmText, barsText, stemName] = m;
  const bpm = Number(bpmText);
  const bars = Number(barsText);
  const stem = stemName?.toLowerCase() ?? 'mix';
  // The lab's full band bounce is a reference for checking stems against, not a stem to play.
  if (REFERENCE_STEMS.has(stem)) { console.log(`${file}  reference mix, not baked`); continue; }
  const oneShot = ONE_SHOTS.has(track) || track.includes('stinger');

  const alignedPath = path.join(ALIGNED, file);
  const fromAligned = MASTERS !== ALIGNED && existsSync(alignedPath);
  const wav = readWav(fromAligned ? alignedPath : path.join(MASTERS, file));
  const loopSec = (bars * 4 * 60) / bpm;
  const L = Math.round(loopSec * wav.rate);
  const frames = wav.ch[0].length;
  const len = oneShot ? Math.max(frames, L) : L;
  const gain = 10 ** (GAIN_DB / 20);
  const mono = wav.ch.length === 1 || wav.ch[0].every((v, i) => v === wav.ch[1][i]);
  const src = mono ? [wav.ch[0]] : wav.ch.slice(0, 2);
  let peak = 0;
  const out = src.map((x) => {
    const y = new Float32Array(len);
    for (let i = 0; i < frames; i++) {
      const j = i < len ? i : (i - L) % L; // fold the tail back onto the top of the loop
      y[j] += x[i] * gain;
    }
    for (const v of y) peak = Math.max(peak, Math.abs(v));
    return y;
  });
  if (peak > 0.98) {
    const s = 0.98 / peak;
    out.forEach((y) => y.forEach((v, i) => { y[i] = v * s; }));
    warnings.push(`${file}: peaked ${db(peak)} dBFS after the fold, scaled down ${db(s)} dB`);
  }

  writeFloatWav(tmp, wav.rate, out);
  mkdirSync(path.join(OUT, track), { recursive: true });
  const dst = path.join(OUT, track, `${stem}.mp3`);
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-c:a', 'libmp3lame', '-q:a', '3', dst]);
  if (r.status !== 0) throw new Error(`ffmpeg failed on ${file}: ${r.stderr}`);

  const t = (manifest.tracks[track] ??= { bpm, bars, loop: !oneShot, seconds: Number(loopSec.toFixed(4)), stems: [] });
  if (t.bpm !== bpm || t.bars !== bars) warnings.push(`${file}: ${bpm} BPM / ${bars} bars does not match the rest of ${track} (${t.bpm} / ${t.bars})`);
  t.stems.push(stem);

  const tailSec = Math.max(0, frames - L) / wav.rate;
  const shortSec = Math.max(0, L - frames) / wav.rate;
  if (wav.rate !== 48000 || wav.bits !== 24) offSpec.push(`${wav.rate} Hz / ${wav.bits}-bit`);
  console.log(`${track}/${stem}.mp3  ${bars} bars @ ${bpm}  ${mono ? 'mono  ' : 'stereo'}  ${tailSec ? `tail ${tailSec.toFixed(2)}s ${oneShot ? 'kept' : 'folded'}` : shortSec ? `padded ${shortSec.toFixed(2)}s` : 'exact'}  peak ${db(peak)} dBFS${fromAligned ? '  (aligned copy)' : ''}`);
}
rmSync(tmp, { force: true });
writeFileSync(path.join(OUT, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`\nWrote ${OUT}/manifest.json (${Object.keys(manifest.tracks).length} tracks).`);
if (offSpec.length) warnings.push(`${offSpec.length} of ${Object.values(manifest.tracks).reduce((n, t) => n + t.stems.length, 0)} baked masters are ${[...new Set(offSpec)].join(', ')} (the brief asks for 48000 Hz / 24-bit); baked anyway`);
if (warnings.length) console.log(`\nNotes:\n- ${[...new Set(warnings)].join('\n- ')}`);
