/**
 * Beat clock driven by the Web Audio timeline, so the beat never drifts
 * from what the player hears. In the greybox it plays its own click track
 * and a D minor bass pulse; later it will follow The Deluxxe's tracks.
 */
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
  /**
   * The game runs on a virtual timeline: the audio clock when the
   * AudioContext is running, the page clock when it is not. Gamepad presses
   * do not count as a user gesture in Safari or Chrome, so a player who starts
   * with a controller gets a silent but still ticking beat until they tap or
   * press a key. virtual = source time + timeOffset, kept continuous on a switch.
   */
  private source: 'page' | 'audio' = 'page';
  private timeOffset = 0;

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

  /** True once the browser lets us make sound. */
  get audible(): boolean {
    return this.ctx.state === 'running';
  }

  /** Current time on the virtual timeline, in seconds. */
  now(): number {
    const want = this.ctx.state === 'running' ? 'audio' : 'page';
    if (want !== this.source) {
      const v = this.sourceTime(this.source) + this.timeOffset;
      this.source = want;
      this.timeOffset = v - this.sourceTime(want);
    }
    return this.sourceTime(this.source) + this.timeOffset;
  }

  private sourceTime(src: 'page' | 'audio'): number {
    return src === 'audio' ? this.ctx.currentTime : performance.now() / 1000;
  }

  /** Converts a virtual time to the AudioContext clock, or null if we cannot play yet. */
  private audioTime(virtual: number): number | null {
    this.now();
    if (this.source !== 'audio') return null;
    return Math.max(this.ctx.currentTime, virtual - this.timeOffset);
  }

  /** Try to unlock sound. Safe to call from any gesture handler, many times. */
  unlock(): void {
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => undefined);
  }

  /** Must be called from a user gesture (tap, key, button) for iPad Safari. */
  start(): void {
    this.unlock();
    if (this.timer !== undefined) return;
    this.nextBeatTime = this.now() + 0.15;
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
    this.schedule();
    const now = this.now();
    while (this.pending.length && this.pending[0].time <= now) {
      const beat = this.pending.shift()!;
      this.lastBeatTime = beat.time;
      this.lastBeatIndex = beat.index;
      this.listeners.forEach((fn) => fn(beat.index));
    }
  }

  /** Signed seconds to the nearest beat (negative means the beat is ahead). */
  offset(): number {
    const now = this.now();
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
    const p = (this.now() - this.lastBeatTime) / this.interval;
    return Math.min(Math.max(p, 0), 1);
  }

  private schedule(): void {
    if (this.timer === undefined) return;
    const now = this.now();
    // After the page was hidden, skip the missed beats instead of firing them all at once.
    if (this.nextBeatTime < now - this.interval) {
      const missed = Math.floor((now - this.nextBeatTime) / this.interval);
      this.nextBeatTime += missed * this.interval;
      this.nextBeatIndex += missed;
      this.pending = [];
      this.lastBeatTime = this.nextBeatTime - this.interval;
    }
    while (this.nextBeatTime < now + 0.12) {
      const at = this.audioTime(this.nextBeatTime);
      if (at !== null) this.playBeat(at, this.nextBeatIndex);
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

  /** One-shot sound effect on the audio timeline (greybox stand-in for ElevenLabs SFX). */
  sfx(freq: number, duration = 0.08, type: OscillatorType = 'sawtooth', gain = 0.12, slideTo?: number): void {
    if (!this.audible) return;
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
  if (!shared) {
    shared = new BeatClock(bpm);
    installAudioUnlock(shared);
  }
  return shared;
}

/**
 * iPad Safari only starts audio inside a real gesture (touchend, click, key),
 * and suspends it again when the app is backgrounded or a call comes in.
 * These listeners stay on for the whole session so any later tap restores sound.
 */
function installAudioUnlock(clock: BeatClock): void {
  // Play through the iPad's silent switch, like a game, not like a ringtone.
  const nav = navigator as Navigator & { audioSession?: { type: string } };
  if (nav.audioSession) {
    try { nav.audioSession.type = 'playback'; } catch { /* older Safari */ }
  }
  const unlock = () => clock.unlock();
  for (const ev of ['pointerup', 'touchend', 'click', 'keydown']) {
    document.addEventListener(ev, unlock, { capture: true, passive: true });
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') clock.unlock();
  });
}
