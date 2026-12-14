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
 * Two kinds of track are built rather than recorded (see DERIVED):
 *   - a track that borrows another's stems: Cantor Vell II (Tone Shield) is
 *     Vell I's stems plus its own (stomps, choir pads). The borrowed stems are
 *     not copied; the manifest points at the other track's MP3s.
 *   - a tempo version: Vell III's Rush (108) and Drag (84) are the whole Tone
 *     Shield set, time-stretched with the pitch kept. The game hands between
 *     them on the beat the tempo changes, at the same place in the song.
 *
 * Stretching uses Rubber Band (`brew install rubberband`) and falls back to
 * ffmpeg's atempo, which smears drum hits, with a note when it does.
 *
 * Masters are kept out of git (see .gitignore); the MP3s and manifest are committed.
 */
import { readdirSync, readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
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
/**
 * Tracks built from other tracks. `borrow`: this track's own masters plus
 * every stem of the named track it does not have itself (only when it has
 * masters of its own). `stretch`: every stem of the first of these tracks that
 * exists, time-stretched to `bpm`.
 */
const DERIVED = [
  { id: 'cantor-vell-tone-shield', borrow: 'cantor-vell-sustain' },
  { id: 'cantor-vell-rush', stretch: ['cantor-vell-tone-shield', 'cantor-vell-sustain'], bpm: 108 },
  { id: 'cantor-vell-drag', stretch: ['cantor-vell-tone-shield', 'cantor-vell-sustain'], bpm: 84 },
];
/** Other spellings of a track name the lab has used, mapped to the game's track id. */
const TRACK_ALIASES = { 'cantor-vell-toneshield': 'cantor-vell-tone-shield' };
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
const peakOf = (ch) => ch.reduce((m, y) => y.reduce((a, v) => Math.max(a, Math.abs(v)), m), 0);

const files = readdirSync(MASTERS).filter((f) => f.toLowerCase().endsWith('.wav')).sort();
if (!files.length) {
  console.log(`No masters in ${MASTERS}.`);
  process.exit(0);
}
const work = mkdtempSync(path.join(os.tmpdir(), 'bake-music-'));
const tmp = path.join(work, 'in.wav');
const today = new Date();
const manifest = { generated: `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`, gainDb: GAIN_DB, tracks: {} };
const offSpec = [];
const warnings = [];
/** The baked loop of every stem, kept for derived tracks: track -> stem -> { rate, ch }. */
const loops = new Map();

function encode(rate, ch, track, stem) {
  writeFloatWav(tmp, rate, ch);
  mkdirSync(path.join(OUT, track), { recursive: true });
  const dst = path.join(OUT, track, `${stem}.mp3`);
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-c:a', 'libmp3lame', '-q:a', '3', dst]);
  if (r.status !== 0) throw new Error(`ffmpeg failed on ${track}/${stem}: ${r.stderr}`);
}

/** Scale down anything that would clip, with a note. */
function guard(ch, what) {
  const peak = peakOf(ch);
  if (peak > 0.98) {
    const s = 0.98 / peak;
    ch.forEach((y) => y.forEach((v, i) => { y[i] = v * s; }));
    warnings.push(`${what}: peaked ${db(peak)} dBFS, scaled down ${db(s)} dB`);
  }
  return peakOf(ch);
}

for (const file of files) {
  const m = NAME.exec(file);
  if (!m) { warnings.push(`${file}: name does not match <track>_<bpm>bpm_<bars>bars[_<stem>].wav, skipped`); continue; }
  const [, trackName, bpmText, barsText, stemName] = m;
  const track = TRACK_ALIASES[trackName.toLowerCase()] ?? trackName;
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
  const out = src.map((x) => {
    const y = new Float32Array(len);
    for (let i = 0; i < frames; i++) {
      const j = i < len ? i : (i - L) % L; // fold the tail back onto the top of the loop
      y[j] += x[i] * gain;
    }
    return y;
  });
  const peak = guard(out, `${file} after the fold`);
  encode(wav.rate, out, track, stem);
  if (!oneShot) {
    if (!loops.has(track)) loops.set(track, new Map());
    loops.get(track).set(stem, { rate: wav.rate, ch: out });
  }

  const t = (manifest.tracks[track] ??= { bpm, bars, loop: !oneShot, seconds: Number(loopSec.toFixed(4)), stems: [] });
  if (t.bpm !== bpm || t.bars !== bars) warnings.push(`${file}: ${bpm} BPM / ${bars} bars does not match the rest of ${track} (${t.bpm} / ${t.bars})`);
  t.stems.push(stem);

  const tailSec = Math.max(0, frames - L) / wav.rate;
  const shortSec = Math.max(0, L - frames) / wav.rate;
  if (wav.rate !== 48000 || wav.bits !== 24) offSpec.push(`${wav.rate} Hz / ${wav.bits}-bit`);
  console.log(`${track}/${stem}.mp3  ${bars} bars @ ${bpm}  ${mono ? 'mono  ' : 'stereo'}  ${tailSec ? `tail ${tailSec.toFixed(2)}s ${oneShot ? 'kept' : 'folded'}` : shortSec ? `padded ${shortSec.toFixed(2)}s` : 'exact'}  peak ${db(peak)} dBFS${fromAligned ? '  (aligned copy)' : ''}`);
}

// ------------------------------------------------------------ derived tracks

const hasRubberBand = spawnSync('rubberband', ['--version']).status === 0;
let stretchedWithAtempo = false;

/** Stretch `ch` (one loop, tiled three times) and return the middle copy, newLen frames long. */
function stretchTiled(rate, ch, newLen, what) {
  const L = ch[0].length;
  const ratio = newLen / L;
  const tiled = ch.map((y) => { const t = new Float32Array(L * 3); t.set(y, 0); t.set(y, L); t.set(y, 2 * L); return t; });
  writeFloatWav(tmp, rate, tiled);
  const outFile = path.join(work, 'out.wav');
  let r;
  if (hasRubberBand) {
    r = spawnSync('rubberband', ['-q', '--fine', '-t', String(ratio), tmp, outFile]);
  } else {
    stretchedWithAtempo = true;
    r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-filter:a', `atempo=${1 / ratio}`, '-c:a', 'pcm_f32le', outFile]);
  }
  if (r.status !== 0) throw new Error(`stretch failed on ${what}: ${r.stderr}`);
  return readWav(outFile).ch.map((y) => {
    const out = new Float32Array(newLen);
    for (let i = 0; i < newLen; i++) out[i] = y[newLen + i] ?? 0;
    return out;
  });
}

/**
 * How late the stretcher puts a beat, in samples: stretch a loop of one click
 * per beat and see where the clicks land. It is the same for any audio at the
 * same ratio, so every stem of a tempo version gets the same correction and
 * the stems stay locked to each other.
 */
function stretcherDelay(rate, L, newLen, beats) {
  const click = new Float32Array(L);
  for (let b = 0; b < beats; b++) {
    const at = Math.round((b * L) / beats);
    for (let i = 0; i < 64; i++) click[at + i] = (1 - i / 64) * (i % 2 ? -0.5 : 0.5);
  }
  const [y] = stretchTiled(rate, [click], newLen, 'click probe');
  const offsets = [];
  const win = Math.round(0.08 * rate);
  for (let b = 1; b < beats - 1; b++) {
    const want = Math.round((b * newLen) / beats);
    let best = 0;
    let bestV = 0;
    for (let i = -win; i <= win; i++) { const v = Math.abs(y[want + i]); if (v > bestV) { bestV = v; best = i; } }
    offsets.push(best);
  }
  offsets.sort((p, q) => p - q);
  return offsets[Math.floor(offsets.length / 2)];
}

/** Rotate a loop earlier by `shift` samples (later when negative). */
const rotate = (ch, shift) => (shift ? ch.map((y) => { const n = y.length; const s = new Float32Array(n); for (let i = 0; i < n; i++) s[i] = y[(((i + shift) % n) + n) % n]; return s; }) : ch);

for (const d of DERIVED) {
  if (d.borrow) {
    const own = manifest.tracks[d.id];
    const from = manifest.tracks[d.borrow];
    if (!own || !from) continue;
    if (own.bpm !== from.bpm || own.bars !== from.bars) { warnings.push(`${d.id}: ${own.bpm} BPM / ${own.bars} bars does not match ${d.borrow} (${from.bpm} / ${from.bars}), nothing borrowed`); continue; }
    own.files = {};
    for (const stem of from.stems) {
      if (own.stems.includes(stem)) continue;
      own.stems.push(stem);
      own.files[stem] = `${d.borrow}/${stem}`;
      loops.get(d.id)?.set(stem, loops.get(d.borrow).get(stem));
    }
    own.stems.sort();
    console.log(`${d.id}: own stems plus ${Object.keys(own.files).join(', ')} from ${d.borrow}`);
  }
  if (d.stretch) {
    const src = d.stretch.find((id) => manifest.tracks[id] && loops.has(id));
    if (!src) continue;
    const info = manifest.tracks[src];
    const seconds = (info.bars * 4 * 60) / d.bpm;
    const t = (manifest.tracks[d.id] = { bpm: d.bpm, bars: info.bars, loop: true, seconds: Number(seconds.toFixed(4)), stems: [], from: src });
    const delays = new Map();
    for (const stem of info.stems) {
      const loop = loops.get(src).get(stem);
      const L = loop.ch[0].length;
      const newLen = Math.round(seconds * loop.rate);
      if (!delays.has(loop.rate)) {
        const delay = stretcherDelay(loop.rate, L, newLen, info.bars * 4);
        delays.set(loop.rate, delay);
        console.log(`${d.id}: stretcher delay ${((delay / loop.rate) * 1000).toFixed(1)} ms at ${loop.rate} Hz, taken out of every stem`);
      }
      const ch = rotate(stretchTiled(loop.rate, loop.ch, newLen, `${d.id}/${stem}`), delays.get(loop.rate));
      const peak = guard(ch, `${d.id}/${stem} after the stretch`);
      encode(loop.rate, ch, d.id, stem);
      t.stems.push(stem);
      console.log(`${d.id}/${stem}.mp3  ${info.bars} bars @ ${d.bpm}  from ${src} @ ${info.bpm}  ${ch.length === 1 ? 'mono  ' : 'stereo'}  peak ${db(peak)} dBFS`);
    }
  }
}

rmSync(work, { recursive: true, force: true });
writeFileSync(path.join(OUT, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`\nWrote ${OUT}/manifest.json (${Object.keys(manifest.tracks).length} tracks).`);
if (stretchedWithAtempo) warnings.push('Tempo versions were stretched with ffmpeg atempo, which smears drum hits. `brew install rubberband` and bake again for clean ones');
if (offSpec.length) warnings.push(`${offSpec.length} of ${files.length - files.filter((f) => /_fullband\.wav$/i.test(f)).length} masters are ${[...new Set(offSpec)].join(', ')} (the brief asks for 48000 Hz / 24-bit); baked anyway`);
if (warnings.length) console.log(`\nNotes:\n- ${[...new Set(warnings)].join('\n- ')}`);
