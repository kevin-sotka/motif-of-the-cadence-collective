/**
 * The Deluxxe's music, locked to the beat clock.
 *
 * Tracks come from public/assets/music/manifest.json, which `npm run music`
 * writes from the WAV masters. A track is one or more stems that loop on a
 * bar line. Starts and crossfades land on a beat the clock has already
 * scheduled (bar lines only), so the music is the clock, and the click track
 * only plays while no recorded music covers the current tempo.
 *
 * A track that is not in the manifest yet never plays: `has()` is false and
 * the greybox click carries that part of the game until the lab records it.
 *
 * Cantor Vell's fight is one song in four tracks (see SONGS): they share a
 * place in the song, so a phase change or a tempo change carries on from the
 * same bar instead of starting over. When the beat clock changes tempo, the
 * version of the wanted track at the new tempo (TEMPO_VERSIONS) takes over on
 * that same beat.
 */

/** Track ids, named like the master files. Numbers are the music brief's. */
export type TrackId =
  | 'motif-title-theme' //  1  title screen
  | 'glass-silence' //      2  cold open, game over
  | 'fernmouth-explore' //  3  walking the island
  | 'hollow-fight' //       4  combat in the hollows
  | 'campfire' //           6  the campfire talk
  | 'cantor-vell-sustain' // 7  boss phase 1
  | 'cantor-vell-tone-shield' // 8  boss phase 2
  | 'cantor-vell-rush' //    9a  boss phase 3 at 108: Tone Shield stretched
  | 'cantor-vell-drag' //    9b  boss phase 3 at 84: Tone Shield stretched
  | 'rootbell-rings'; //   10  Vell falls

/** Target level per stem, 0 to 1. A full-mix track has one stem called 'mix'. */
export type Mix = Record<string, number>;

interface TrackInfo {
  bpm: number;
  bars: number;
  loop: boolean;
  seconds: number;
  stems: string[];
  /** Stems borrowed from another track: stem -> '<track>/<stem>' (the MP3 path without .mp3). */
  files?: Record<string, string>;
}

/** Tracks that are one piece of music: they share a place in the song. */
const SONGS: Partial<Record<TrackId, string>> = {
  'cantor-vell-sustain': 'cantor-vell',
  'cantor-vell-tone-shield': 'cantor-vell',
  'cantor-vell-rush': 'cantor-vell',
  'cantor-vell-drag': 'cantor-vell',
};
/** Where to look when the clock's tempo is not the wanted track's own. */
const TEMPO_VERSIONS: Partial<Record<TrackId, TrackId[]>> = {
  'cantor-vell-sustain': ['cantor-vell-rush', 'cantor-vell-drag'],
  'cantor-vell-tone-shield': ['cantor-vell-rush', 'cantor-vell-drag'],
};

interface Playing {
  id: TrackId;
  info: TrackInfo;
  bus: GainNode;
  stems: Map<string, { src: AudioBufferSourceNode; gain: GainNode }>;
  /** Beat index that lines up with bar 1 of the loop. */
  startIndex: number;
  epoch: number;
}

/**
 * Overall level per track. The lab normalized every stem on its own, so the
 * full Explore mix sums to about +4 dBFS; 0.6 brings that to 0 dBFS (about
 * -22 LUFS) and the title theme is matched to it. Tune by ear here.
 */
const TRACK_GAIN: Partial<Record<TrackId, number>> = {
  'motif-title-theme': 0.8,
  'glass-silence': 1,
};
const STEM_TRACK_GAIN = 0.6;
const CROSSFADE = 0.8;
const DUCK = 0.5;

export class Music {
  private readonly out: GainNode;
  private readonly duckGain: GainNode;
  private tracks: Record<string, TrackInfo> | null = null;
  private manifest: Promise<void> | null = null;
  private decoded = new Map<string, AudioBuffer>();
  private loading = new Map<TrackId, Promise<void>>();
  private current: Playing | null = null;
  private wanted: TrackId | null = null;
  private mix: Mix = {};
  private ducked = false;
  /** Per song, the beat index of bar 1. Always a multiple of 8, so two-bar blocks land on (index % 8 === 0). */
  private songStart = new Map<string, number>();

  constructor(private ctx: AudioContext, destination: AudioNode) {
    this.out = ctx.createGain();
    this.duckGain = ctx.createGain();
    // A safety limiter on the music bus: only the Groove stem on top of a full mix should reach it.
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -3;
    limiter.knee.value = 2;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.15;
    this.out.connect(this.duckGain).connect(limiter).connect(destination);
    this.loadManifest();
  }

  /** The lab has delivered this track (false until the manifest has loaded). */
  has(id: TrackId): boolean {
    return !!this.tracks?.[id];
  }

  /** True while recorded music is carrying this tempo, so the click track can rest. */
  covers(bpm: number): boolean {
    return !!this.current && this.current.info.bpm === bpm;
  }

  get playingId(): TrackId | null {
    return this.current?.id ?? null;
  }

  /** Fetch and decode a track ahead of time. Safe to call many times. */
  preload(id: TrackId): void {
    void this.load(id);
  }

  /**
   * Ask for a track. It starts, or crossfades in, on the next bar line once it
   * has loaded and sound is unlocked. Asking for the track already playing
   * only updates the mix. null fades out and hands the beat back to the click.
   */
  play(id: TrackId | null, mix?: Mix): void {
    if (mix) this.setMix(mix);
    if (id === this.wanted) return;
    this.wanted = id;
    if (id) this.preload(id);
    else if (this.current) {
      this.fadeOut(this.current, this.ctx.currentTime, 0.6);
      this.current = null;
    }
  }

  /** Set stem levels; stems left out keep theirs. `ramp` is roughly the fade time in seconds. */
  setMix(mix: Mix, ramp = 0.4): void {
    Object.assign(this.mix, mix);
    const t = this.current;
    if (!t) return;
    for (const [stem, level] of Object.entries(mix)) {
      t.stems.get(stem)?.gain.gain.setTargetAtTime(level, this.ctx.currentTime, ramp / 3);
    }
  }

  /** Pull the music down under dialogue. */
  duck(on: boolean): void {
    if (on === this.ducked) return;
    this.ducked = on;
    this.duckGain.gain.setTargetAtTime(on ? DUCK : 1, this.ctx.currentTime, on ? 0.08 : 0.4);
  }

  /**
   * The beat clock calls this for every beat it schedules on the audio timeline.
   * `time` is that beat's exact AudioContext time. `epoch` changes whenever the
   * clock's timeline was re-anchored (sound unlocked, app came back from the
   * background); anything playing from before has slipped off the grid.
   */
  beat(time: number, index: number, bpm: number, epoch: number): void {
    const cur = this.current;
    const want = this.wanted ? this.atTempo(this.wanted, bpm) : null;
    if (cur && cur.epoch !== epoch) {
      // A new epoch means it is already out of step, so cut it now.
      this.fadeOut(cur, this.ctx.currentTime, 0.03);
      this.current = null;
      // Same track, same tempo: pick it back up mid-loop, in step with the beat.
      if (cur.info.bpm === bpm && want === cur.id) this.start(cur.id, time, index, cur.startIndex, epoch, 0.03);
      return;
    }
    if (cur && cur.info.bpm !== bpm) {
      // A tempo change cuts on its beat. If the wanted track has a version at the
      // new tempo, it takes over on this same beat, from the same place in the song.
      this.fadeOut(cur, time, 0.03);
      this.current = null;
      if (want && this.isReady(want) && SONGS[want] && SONGS[want] === SONGS[cur.id]) this.start(want, time, index, index, epoch, 0.03);
      return;
    }
    if (!want || cur?.id === want || index % 4 !== 0 || !this.isReady(want)) return;
    if (cur) this.fadeOut(cur, time, CROSSFADE);
    this.start(want, time, index, index, epoch, cur ? CROSSFADE : 0.02);
  }

  /** The wanted track, or its version at this tempo; null when there is none. */
  private atTempo(id: TrackId, bpm: number): TrackId | null {
    const info = this.tracks?.[id];
    if (info?.bpm === bpm) return id;
    return TEMPO_VERSIONS[id]?.find((v) => this.tracks?.[v]?.bpm === bpm) ?? null;
  }

  /** Free a decoded track that will not come back soon (the title theme). */
  unload(id: TrackId): void {
    if (this.current?.id === id || this.wanted === id) return;
    // A stem another loaded track borrows stays.
    const keep = new Set<string>();
    for (const other of this.loading.keys()) if (other !== id) this.files(other).forEach((f) => keep.add(f));
    for (const f of this.files(id)) if (!keep.has(f)) this.decoded.delete(f);
    this.loading.delete(id);
  }

  // ------------------------------------------------------------------ internals

  private loadManifest(): Promise<void> {
    this.manifest ??= fetch('assets/music/manifest.json')
      .then((r) => (r.ok ? r.json() : { tracks: {} }))
      .then((m: { tracks?: Record<string, TrackInfo> }) => { this.tracks = m.tracks ?? {}; })
      .catch(() => { this.tracks = {}; });
    return this.manifest;
  }

  /** Where a stem's MP3 lives (without .mp3); also its key in `decoded`, so a borrowed stem decodes once. */
  private file(id: TrackId, stem: string): string {
    return this.tracks?.[id]?.files?.[stem] ?? `${id}/${stem}`;
  }

  private files(id: TrackId): string[] {
    return this.tracks?.[id]?.stems.map((s) => this.file(id, s)) ?? [];
  }

  private isReady(id: TrackId): boolean {
    const info = this.tracks?.[id];
    return !!info && this.files(id).every((f) => this.decoded.has(f));
  }

  private load(id: TrackId): Promise<void> {
    let p = this.loading.get(id);
    if (!p) {
      p = this.loadManifest().then(async () => {
        const info = this.tracks?.[id];
        if (!info) return;
        await Promise.all(info.stems.map(async (stem) => {
          const key = this.file(id, stem);
          if (this.decoded.has(key)) return;
          try {
            const res = await fetch(`assets/music/${key}.mp3`);
            if (!res.ok) return;
            const data = await res.arrayBuffer();
            // Callback form so older iPad Safari can decode too.
            const buf = await new Promise<AudioBuffer>((resolve, reject) => this.ctx.decodeAudioData(data, resolve, reject));
            if (info.loop && Math.abs(buf.duration - info.seconds) > 0.01) {
              console.warn(`[music] ${key} decoded to ${buf.duration.toFixed(3)}s, expected ${info.seconds}s`);
            }
            if (this.loading.has(id)) this.decoded.set(key, buf);
          } catch {
            /* missing or undecodable: the track never becomes ready */
          }
        }));
      });
      this.loading.set(id, p);
    }
    return p;
  }

  private start(id: TrackId, time: number, index: number, startIndex: number, epoch: number, fadeIn: number): void {
    const info = this.tracks![id];
    const song = SONGS[id];
    if (song) {
      // Every track of a song keeps one place in it, counted in beats whatever the tempo.
      if (!this.songStart.has(song)) this.songStart.set(song, index - (((index % 8) + 8) % 8));
      startIndex = this.songStart.get(song)!;
    }
    const loopBeats = info.bars * 4;
    const beatsIn = info.loop ? (((index - startIndex) % loopBeats) + loopBeats) % loopBeats : 0;
    const offset = beatsIn * (60 / info.bpm);
    const bus = this.ctx.createGain();
    const level = TRACK_GAIN[id] ?? (info.stems.length > 1 ? STEM_TRACK_GAIN : 1);
    bus.gain.setValueAtTime(0, time);
    bus.gain.linearRampToValueAtTime(level, time + fadeIn);
    bus.connect(this.out);
    const stems: Playing['stems'] = new Map();
    for (const stem of info.stems) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.decoded.get(this.file(id, stem))!;
      if (info.loop) {
        src.loop = true;
        src.loopStart = 0;
        src.loopEnd = info.seconds;
      }
      const gain = this.ctx.createGain();
      // A stem the game has not named yet (a new one from the lab) plays at full.
      gain.gain.value = this.mix[stem] ?? 1;
      src.connect(gain).connect(bus);
      src.start(time, offset);
      stems.set(stem, { src, gain });
    }
    this.current = { id, info, bus, stems, startIndex, epoch };
  }

  private fadeOut(t: Playing, at: number, fade: number): void {
    const from = Math.max(at, this.ctx.currentTime);
    const g = t.bus.gain;
    g.cancelScheduledValues(from);
    g.setValueAtTime(g.value, from);
    g.linearRampToValueAtTime(0, from + fade);
    t.stems.forEach(({ src }) => {
      try { src.stop(from + fade + 0.05); } catch { /* already stopped */ }
    });
    const last = [...t.stems.values()][0]?.src;
    if (last) last.onended = () => t.bus.disconnect();
  }
}
