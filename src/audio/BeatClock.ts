/**
 * Beat clock driven by the Web Audio timeline, so the beat never drifts
 * from what the player hears. The Deluxxe's tracks (see Music.ts) start on
 * beats this clock schedules; wherever no recorded track covers the tempo,
 * it plays its own greybox click and a D minor bass pulse instead.
 */
import { Music } from './Music';
import { SFX_KEYS, type SfxKey } from './sfxList';

type BeatListener = (index: number) => void;

// One bar per chord: Dm, Bb, F, C (roots in Hz).
const BASS_ROOTS = [73.42, 58.27, 87.31, 65.41];

export class BeatClock {
  readonly ctx: AudioContext;
  private master: GainNode;
  /** Dialogue goes on its own bus so it sits above the click track and SFX. */
  readonly voiceBus: GainNode;
  /** Music has its own bus so muting and levels stay separate from SFX. */
  private musicBus: GainNode;
  readonly music: Music;
  private bpm: number;
  /** A tempo change booked for a coming beat (see setBpmAt). */
  private tempoChange: { index: number; bpm: number } | null = null;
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
  /**
   * The game runs on a virtual timeline: the audio clock when the
   * AudioContext is running, the page clock when it is not. Gamepad presses
   * do not count as a user gesture in Safari or Chrome, so a player who starts
   * with a controller gets a silent but still ticking beat until they tap or
   * press a key. virtual = source time + timeOffset, kept continuous on a switch.
   */
  private source: 'page' | 'audio' = 'page';
  private timeOffset = 0;
  /** Bumped every time the timeline is re-anchored; music playing from before is off the grid. */
  private epoch = 0;

  constructor(bpm: number) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.45;
    this.master.connect(this.ctx.destination);
    this.voiceBus = this.ctx.createGain();
    this.voiceBus.gain.value = 0.9;
    this.voiceBus.connect(this.ctx.destination);
    this.musicBus = this.ctx.createGain();
    this.musicBus.connect(this.ctx.destination);
    this.music = new Music(this.ctx, this.musicBus);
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
      this.epoch += 1;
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
    this.loadSamples();
    if (this.timer !== undefined) return;
    this.nextBeatTime = this.now() + 0.15;
    this.lastBeatTime = this.nextBeatTime - this.interval;
    this.timer = window.setInterval(() => this.schedule(), 25);
  }

  /** Change tempo now. Cancels a change booked with setBpmAt. */
  setBpm(bpm: number): void {
    this.bpm = bpm;
    this.tempoChange = null;
  }

  /**
   * Change tempo on a coming beat: the gap before beat `index` keeps the old
   * tempo and every gap after it has the new one. Book it at least a beat
   * ahead; the music hands over to a track at the new tempo on that same beat.
   */
  setBpmAt(index: number, bpm: number): void {
    this.tempoChange = { index, bpm };
  }

  /** The tempo booked for a coming beat, if any. */
  get pendingTempo(): number | null {
    return this.tempoChange?.bpm ?? null;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    this.master.gain.value = this.muted ? 0 : 0.45;
    this.voiceBus.gain.value = this.muted ? 0 : 0.9;
    this.musicBus.gain.value = this.muted ? 0 : 1;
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
      if (this.tempoChange && this.nextBeatIndex >= this.tempoChange.index) {
        this.bpm = this.tempoChange.bpm;
        this.tempoChange = null;
      }
      const at = this.audioTime(this.nextBeatTime);
      if (at !== null) {
        // Music only starts on a beat it can hit exactly, never on one that is already late.
        const exact = this.nextBeatTime - this.timeOffset;
        if (exact >= this.ctx.currentTime) this.music.beat(exact, this.nextBeatIndex, this.bpm, this.epoch);
        if (!this.music.covers(this.bpm)) this.playBeat(at, this.nextBeatIndex);
      }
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
    if (!this.audible) return;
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
    // Like window.motif: `motifClock.music` in the console is handy for checking and tuning the mix.
    (window as unknown as { motifClock: BeatClock }).motifClock = shared;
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
