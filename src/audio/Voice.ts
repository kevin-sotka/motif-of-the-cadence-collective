/**
 * Spoken dialogue. Story lines play one after another with subtitles;
 * barks come from pools (every line whose id starts with the pool prefix),
 * at most one every 4 seconds, never the same line twice in a row, and hurt
 * or knockout barks always win the slot. Without sound the subtitles still
 * run on each line's measured length, so the story reads the same muted.
 */
import { SCRIPT, type ScriptLine } from '../data/script';
import type { BeatClock } from './BeatClock';

export interface Subtitle { speaker: string; text: string; until: number }

const BARK_GAP_MS = 4000;
const LINE_GAP_MS = 220;

export class Voice {
  subtitle: Subtitle | null = null;
  private buffers = new Map<string, Promise<AudioBuffer | null>>();
  private queue: { id: string; done?: () => void }[] = [];
  private storyActive = false;
  private storyTimer: number | undefined;
  private lastBarkAt = -Infinity;
  private lastPick = new Map<string, string>();
  private playing: AudioBufferSourceNode | null = null;
  private generation = 0;

  constructor(private clock: BeatClock) {
    this.preload();
  }

  /** True while story dialogue is running. */
  get busy(): boolean {
    return this.storyActive;
  }

  /** True while a voiced line is actually sounding (used to duck the music). */
  get speaking(): boolean {
    return this.playing !== null;
  }

  /** Queue story lines. `done` runs after the last one finishes. */
  say(ids: string[], done?: () => void): void {
    const real = ids.filter((id) => SCRIPT[id]);
    if (!real.length) { done?.(); return; }
    real.forEach((id, i) => this.queue.push({ id, done: i === real.length - 1 ? done : undefined }));
    if (!this.storyActive) this.next();
  }

  /**
   * Play one bark from a pool: a prefix such as 'ZO-SW' or an explicit list
   * of ids. Returns false when it was skipped.
   */
  bark(pool: string | string[], priority = false): boolean {
    if (this.storyActive) return false;
    const now = performance.now();
    if (!priority && now - this.lastBarkAt < BARK_GAP_MS) return false;
    const key = Array.isArray(pool) ? pool.join('|') : pool;
    let ids = Array.isArray(pool) ? pool : SCRIPT[pool] ? [pool] : Object.keys(SCRIPT).filter((id) => id.startsWith(`${pool}-`));
    ids = ids.filter((id) => SCRIPT[id]?.voiced);
    if (!ids.length) return false;
    const last = this.lastPick.get(key);
    const choices = ids.length > 1 ? ids.filter((id) => id !== last) : ids;
    const id = choices[Math.floor(Math.random() * choices.length)];
    this.lastPick.set(key, id);
    this.lastBarkAt = now;
    this.speak(id, SCRIPT[id]);
    return true;
  }

  /** Drop everything: the scene is restarting. */
  clear(): void {
    this.generation += 1;
    this.queue = [];
    this.storyActive = false;
    window.clearTimeout(this.storyTimer);
    this.stopAudio();
    this.subtitle = null;
  }

  private next(): void {
    const item = this.queue.shift();
    if (!item) { this.storyActive = false; return; }
    this.storyActive = true;
    const line = SCRIPT[item.id];
    const gen = this.generation;
    const start = () => {
      if (gen !== this.generation) return;
      this.speak(item.id, line);
      this.storyTimer = window.setTimeout(() => {
        if (gen !== this.generation) return;
        item.done?.();
        this.next();
      }, line.dur * 1000 + LINE_GAP_MS);
    };
    // Wait for the audio if it is still loading, but never stall the story on it.
    if (line.voiced && this.clock.audible) {
      let started = false;
      const go = () => { if (!started) { started = true; start(); } };
      void this.load(item.id).then(go);
      window.setTimeout(go, 600);
    } else start();
  }

  private speak(id: string, line: ScriptLine): void {
    this.stopAudio();
    this.subtitle = { speaker: line.speaker, text: line.text, until: performance.now() + line.dur * 1000 + 300 };
    if (!line.voiced || !this.clock.audible) return;
    void this.load(id).then((buf) => {
      if (!buf || this.subtitle?.text !== line.text) return;
      const src = this.clock.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.clock.voiceBus);
      src.start();
      this.playing = src;
      src.onended = () => { if (this.playing === src) this.playing = null; };
    });
  }

  private stopAudio(): void {
    try { this.playing?.stop(); } catch { /* already stopped */ }
    this.playing = null;
  }

  private load(id: string): Promise<AudioBuffer | null> {
    let p = this.buffers.get(id);
    if (!p) {
      p = fetch(`assets/vo/${id}.mp3`)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.statusText))))
        .then((data) => new Promise<AudioBuffer>((resolve, reject) => this.clock.ctx.decodeAudioData(data, resolve, reject)))
        .catch(() => null);
      this.buffers.set(id, p);
    }
    return p;
  }

  /** Fetch every voiced line in the background, story first, a few at a time. */
  private preload(): void {
    const ids = Object.keys(SCRIPT).filter((id) => SCRIPT[id].voiced);
    ids.sort((a, b) => Number(/^[A-Z]{2}-\d/.test(b)) - Number(/^[A-Z]{2}-\d/.test(a)));
    let i = 0;
    const worker = async () => {
      while (i < ids.length) await this.load(ids[i++]);
    };
    for (let k = 0; k < 4; k++) void worker();
  }
}

let shared: Voice | null = null;

export function getVoice(clock: BeatClock): Voice {
  if (!shared) shared = new Voice(clock);
  return shared;
}
