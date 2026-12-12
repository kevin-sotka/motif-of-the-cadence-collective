/**
 * Voice-over player for the Fernmouth script. Every line is
 * public/assets/vo/<LINE-ID>.mp3 (ElevenLabs, see docs/vo.md), with its
 * subtitle in src/data/voLines.ts.
 *
 * Two kinds of playback, one voice at a time:
 * - say([...ids]): a story conversation. Lines play in order with subtitles.
 *   It cuts off any bark, and barks wait until it ends.
 * - bark(group): a short combat line, picked at random from its group, never
 *   the same as last time, and at most one every few seconds. `force` barks
 *   (hurt, knocked out, encore) skip the spacing rule but never cut a story line.
 *
 * Missing files never break the game: the subtitle still shows for about as
 * long as the line would take to say.
 */
import { VO_LINES } from '../data/voLines';
import type { BeatClock } from './BeatClock';

export interface Caption {
  speaker: string;
  text: string;
  story: boolean;
}

/** Seconds between barks, so they never pile up. */
const BARK_GAP = 4;
/** How many decoded lines stay in memory (iPad friendly); the mp3 bytes all stay. */
const DECODED_CACHE = 40;
const VOICE_GAIN = 1.5;
/** Enemy voices go through a helm: muffled, with a short metallic ring. */
const HELMED = new Set(['HUSHGUARD', 'ARCHER']);

export class Voice {
  caption: Caption | null = null;
  private bytes = new Map<string, Promise<ArrayBuffer | null>>();
  private decoded = new Map<string, AudioBuffer>();
  private playing: { src: AudioBufferSourceNode | null; story: boolean; done: () => void; timer: number } | null = null;
  private storyToken = 0;
  private storyRunning = false;
  private lastBarkAt = -Infinity;
  private lastInGroup = new Map<string, string>();
  private bus: GainNode;
  private helm: AudioNode;

  constructor(private clock: BeatClock) {
    const ctx = clock.ctx;
    this.bus = ctx.createGain();
    this.bus.gain.value = VOICE_GAIN;
    this.bus.connect(clock.output);
    // Helm filter: low-pass plus a short feedback comb for the metal ring.
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1800;
    lp.Q.value = 2;
    const delay = ctx.createDelay(0.05);
    delay.delayTime.value = 0.011;
    const fb = ctx.createGain();
    fb.gain.value = 0.45;
    lp.connect(this.bus);
    lp.connect(delay);
    delay.connect(fb).connect(delay);
    delay.connect(this.bus);
    this.helm = lp;
  }

  /** True while a story conversation is running. */
  get busy(): boolean {
    return this.storyRunning;
  }

  /** Fetch the mp3 bytes for these lines ahead of time (cheap: about 35 KB each). */
  preload(ids: string[]): void {
    ids.forEach((id) => this.fetchBytes(id));
  }

  /** Every voiced line id that starts with one of these prefixes. */
  static group(...prefixes: string[]): string[] {
    return Object.keys(VO_LINES).filter((id) => prefixes.some((p) => id.startsWith(p)));
  }

  /**
   * Play a conversation. Resolves when the last line ends or the conversation
   * is replaced by another one or stopped.
   */
  async say(ids: string[]): Promise<void> {
    const token = ++this.storyToken;
    this.storyRunning = true;
    this.preload(ids);
    for (const id of ids) {
      if (token !== this.storyToken) return;
      this.cut();
      await this.play(id, true);
      if (token !== this.storyToken) return;
      await new Promise((r) => window.setTimeout(r, 250));
    }
    if (token === this.storyToken) {
      this.storyRunning = false;
      this.caption = null;
    }
  }

  /** Skip to the next line of the running conversation. */
  skipLine(): void {
    if (this.playing?.story) this.finish();
  }

  /**
   * A combat bark from a group of line ids. Returns true if it played.
   * `chance` lets frequent events bark only some of the time.
   */
  bark(ids: string[], opts: { force?: boolean; chance?: number } = {}): boolean {
    if (!ids.length || this.storyRunning) return false;
    if (opts.chance !== undefined && Math.random() > opts.chance) return false;
    const now = performance.now() / 1000;
    if (!opts.force && (now - this.lastBarkAt < BARK_GAP || this.playing)) return false;
    const key = ids.join(',');
    const last = this.lastInGroup.get(key);
    const pool = ids.length > 1 ? ids.filter((i) => i !== last) : ids;
    const id = pool[Math.floor(Math.random() * pool.length)];
    this.lastInGroup.set(key, id);
    this.lastBarkAt = now;
    this.cut();
    void this.play(id, false);
    return true;
  }

  /** Stop everything (scene restart). */
  stop(): void {
    this.storyToken++;
    this.storyRunning = false;
    this.cut();
    this.caption = null;
  }

  private fetchBytes(id: string): Promise<ArrayBuffer | null> {
    let p = this.bytes.get(id);
    if (!p) {
      p = fetch(`assets/vo/${id}.mp3`)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .catch(() => null);
      this.bytes.set(id, p);
    }
    return p;
  }

  private async buffer(id: string): Promise<AudioBuffer | null> {
    const hit = this.decoded.get(id);
    if (hit) {
      this.decoded.delete(id);
      this.decoded.set(id, hit);
      return hit;
    }
    const bytes = await this.fetchBytes(id);
    if (!bytes) return null;
    try {
      // decodeAudioData detaches its input, so decode a copy; callback form for older iPad Safari.
      const buf = await new Promise<AudioBuffer>((res, rej) => this.clock.ctx.decodeAudioData(bytes.slice(0), res, rej));
      this.decoded.set(id, buf);
      if (this.decoded.size > DECODED_CACHE) this.decoded.delete(this.decoded.keys().next().value as string);
      return buf;
    } catch {
      return null;
    }
  }

  private async play(id: string, story: boolean): Promise<void> {
    const line = VO_LINES[id];
    if (!line) return;
    const buf = this.clock.audible ? await this.buffer(id) : null;
    // A story line may have started while this bark was loading.
    if (!story && this.storyRunning) return;
    return new Promise<void>((resolve) => {
      this.caption = { speaker: line.speaker, text: line.text, story };
      let src: AudioBufferSourceNode | null = null;
      // Subtitle-only fallback length: roughly reading speed.
      let seconds = 0.9 + line.text.length * 0.055;
      if (buf && this.clock.audible) {
        src = this.clock.ctx.createBufferSource();
        src.buffer = buf;
        src.connect(HELMED.has(line.speaker) ? this.helm : this.bus);
        src.start();
        seconds = buf.duration + 0.1;
      }
      const timer = window.setTimeout(() => this.finish(), seconds * 1000);
      this.playing = { src, story, done: resolve, timer };
    });
  }

  /** End the current line normally. */
  private finish(): void {
    const p = this.playing;
    if (!p) return;
    this.playing = null;
    window.clearTimeout(p.timer);
    try { p.src?.stop(); } catch { /* already ended */ }
    if (!p.story || !this.storyRunning) this.caption = null;
    p.done();
  }

  /** Cut whatever is playing without waiting. */
  private cut(): void {
    this.finish();
  }
}

let shared: Voice | null = null;

export function getVoice(clock: BeatClock): Voice {
  if (!shared) shared = new Voice(clock);
  return shared;
}
