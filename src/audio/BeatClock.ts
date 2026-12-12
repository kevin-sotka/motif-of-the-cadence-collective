/**
 * Beat clock driven by the Web Audio timeline, so the beat never drifts
 * from what the player hears. In the greybox it plays its own click track
 * and a D minor bass pulse; later it will follow The Deluxxe's tracks.
 */
import { SFX_KEYS, type SfxKey } from './sfxList';

type BeatListener = (index: number) => void;

// One bar per chord: Dm, Bb, F, C (roots in Hz).
const BASS_ROOTS = [73.42, 58.27, 87.31, 65.41];

export class BeatClock {
  readonly ctx: AudioContext;
  private master: GainNode;
  private bpm: number;
  private nextBeatTime = 0;
  private nextBeatIndex = 0;
  private lastBeatTime = 0;
  private lastBeatIndex = -1;
  private pending: { time: number; index: number }[] = [];
  private timer: number | undefined;
  private listeners = new Set<BeatListener>();
  private muted = false;
  private samples = new Map<SfxKey, AudioBuffer>();
  private samplesRequested = false;

  constructor(bpm: number) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.45;
    this.master.connect(this.ctx.destination);
    this.bpm = bpm;
  }

  get interval(): number {
    return 60 / this.bpm;
  }

  get tempo(): number {
    return this.bpm;
  }

  get beatIndex(): number {
    return this.lastBeatIndex;
  }

  /** Must be called from a user gesture (tap, key, button) for iPad Safari. */
  start(): void {
    void this.ctx.resume();
    this.loadSamples();
    if (this.timer !== undefined) return;
    this.nextBeatTime = this.ctx.currentTime + 0.15;
    this.lastBeatTime = this.nextBeatTime - this.interval;
    this.timer = window.setInterval(() => this.schedule(), 25);
  }

  setBpm(bpm: number): void {
    this.bpm = bpm;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    this.master.gain.value = this.muted ? 0 : 0.45;
    return this.muted;
  }

  onBeat(fn: BeatListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Call once per frame; fires beat listeners in sync with the audio. */
  update(): void {
    const now = this.ctx.currentTime;
    while (this.pending.length && this.pending[0].time <= now) {
      const beat = this.pending.shift()!;
      this.lastBeatTime = beat.time;
      this.lastBeatIndex = beat.index;
      this.listeners.forEach((fn) => fn(beat.index));
    }
  }

  /** Signed seconds to the nearest beat (negative means the beat is ahead). */
  offset(): number {
    const now = this.ctx.currentTime;
    const next = this.pending.length ? this.pending[0].time : this.lastBeatTime + this.interval;
    const sincePrev = now - this.lastBeatTime;
    const untilNext = next - now;
    return sincePrev < untilNext ? sincePrev : -untilNext;
  }

  isOnBeat(window: number): boolean {
    return Math.abs(this.offset()) <= window;
  }

  /** 0 right on the beat, rising to 1 just before the next one. */
  phase(): number {
    const p = (this.ctx.currentTime - this.lastBeatTime) / this.interval;
    return Math.min(Math.max(p, 0), 1);
  }

  private schedule(): void {
    while (this.nextBeatTime < this.ctx.currentTime + 0.12) {
      this.playBeat(this.nextBeatTime, this.nextBeatIndex);
      this.pending.push({ time: this.nextBeatTime, index: this.nextBeatIndex });
      this.nextBeatTime += this.interval;
      this.nextBeatIndex += 1;
    }
  }

  private playBeat(time: number, index: number): void {
    const accent = index % 4 === 0;
    this.blip(time, accent ? 1760 : 1320, accent ? 0.22 : 0.12, 0.035, 'square');
    if (accent) {
      const root = BASS_ROOTS[Math.floor(index / 4) % BASS_ROOTS.length];
      this.blip(time, root, 0.5, this.interval * 1.8, 'triangle');
    } else if (index % 2 === 0) {
      const root = BASS_ROOTS[Math.floor(index / 4) % BASS_ROOTS.length];
      this.blip(time, root * 2, 0.18, this.interval * 0.6, 'triangle');
    }
  }

  /** Fetch and decode every ElevenLabs SFX file. Missing files are skipped quietly. */
  loadSamples(): void {
    if (this.samplesRequested) return;
    this.samplesRequested = true;
    SFX_KEYS.forEach(async (key) => {
      try {
        const res = await fetch(`assets/sfx/${key}.mp3`);
        if (!res.ok) return;
        const data = await res.arrayBuffer();
        // Callback form so older iPad Safari can decode too.
        const buf = await new Promise<AudioBuffer>((resolve, reject) => this.ctx.decodeAudioData(data, resolve, reject));
        this.samples.set(key, buf);
      } catch {
        /* no file yet: the oscillator fallback plays instead */
      }
    });
  }

  /** True once the sample for this key has loaded. */
  hasSample(key: SfxKey): boolean {
    return this.samples.has(key);
  }

  /**
   * Play an ElevenLabs sample. With no sample loaded, play the greybox beep
   * described by the fallback arguments (same as sfx()), or nothing if none.
   */
  cue(key: SfxKey, gain = 0.8, fallback?: Parameters<BeatClock['sfx']>, rate = 1): void {
    const buf = this.samples.get(key);
    if (!buf) {
      if (fallback) this.sfx(...fallback);
      return;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(g).connect(this.master);
    src.start();
  }

  /** One-shot sound effect on the audio timeline (greybox stand-in for ElevenLabs SFX). */
  sfx(freq: number, duration = 0.08, type: OscillatorType = 'sawtooth', gain = 0.12, slideTo?: number): void {
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + duration);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  private blip(time: number, freq: number, gain: number, duration: number, type: OscillatorType): void {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    osc.connect(g).connect(this.master);
    osc.start(time);
    osc.stop(time + duration + 0.02);
  }
}

let shared: BeatClock | null = null;

export function getClock(bpm: number): BeatClock {
  if (!shared) shared = new BeatClock(bpm);
  return shared;
}
