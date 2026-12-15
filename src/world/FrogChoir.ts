import Phaser from 'phaser';
import type { BeatClock } from '../audio/BeatClock';
import type { Feel } from '../combat/Feel';

/**
 * A frog choir in one of Fernmouth's hollows: glassed by the Hushguard until
 * the hollow is cleared, then woken on the beat and singing for the rest of
 * the run.
 *
 * The wake: the glass cracks on three beats in a row, each crack ringing one
 * note of a D minor chord (D, F, A), and shatters on the fourth beat. Shards,
 * a white flash, a short hitstop and shake, then the frogs burst out singing
 * the full chord while light ripples out across the hollow. About two and a
 * half seconds at 96 BPM.
 *
 * Singing: the frogs breathe in, puff and open their mouths on every beat
 * (frames 2 to 4 of frog-choir.png), the fern pulses, teal notes rise from
 * whichever frogs croak, and a soft chorus of croaks in D minor plays on the
 * beat, louder the closer the hero stands and silent from across the island.
 */

const FRAME_W = 104;
const FRAME_H = 56;
const F = { glass: 0, rest: 1, inhale: 2, sing: 3 };
/** Head of each frog, left to right, in frame pixels. */
const FROGS = [
  { x: 27, y: 20 }, { x: 38, y: 17 }, { x: 50, y: 10 }, { x: 62, y: 18 }, { x: 72, y: 16 },
];
const FERN = { x: 91, y: 34 };
/** The note each frog croaks: D minor, the big middle frog lowest. */
const FROG_NOTE = [293.66, 220.0, 146.83, 349.23, 440.0];
/** Which frogs croak on each beat of a two-bar loop. */
const PATTERN = [[2, 1], [3], [4], [0], [2, 3], [1], [4, 0], [3]];
/** Cracks ring up the chord, then the glass shatters on the next beat. */
const CRACK_NOTES = [1174.66, 1396.91, 1760.0];
const CHORD = [293.66, 349.23, 440.0, 587.33];
/** Chorus loudness: full within NEAR px of the hero, silent past FAR. */
const CHORUS = { gain: 0.05, near: 48, far: 280 };
const TEAL = 0x6ff2d6;
/** The fern's glow at rest; it swells on every beat. */
const FERN_SCALE = 0.75;
/** The hollow's light once the choir sings, and its swell on each bar. */
const LIGHT = { rest: 0.11, pulse: 0.17 };
const GLASS = 0xcfeefc;

type State = 'glassed' | 'waking' | 'singing';

interface Crack { pts: { x: number; y: number }[]; from: number }

export interface FrogChoirOpts {
  feel: Feel;
  clock: BeatClock;
  /** The hollow in world px: the light spreads through it and stops at its edges. */
  area: { x: number; y: number; w: number; h: number };
  /** Depth above the hollow's dark shade, for cracks and the flash, which shine through it. */
  overDepth: number;
}

export class FrogChoir {
  readonly sprite: Phaser.GameObjects.Sprite;
  private state: State = 'glassed';
  private step = 0;
  private onSing: (() => void) | null = null;
  private crackGfx: Phaser.GameObjects.Graphics;
  private cracks: Crack[];
  private fern: Phaser.GameObjects.Image;
  private light: Phaser.GameObjects.Image;
  private lightScale: { x: number; y: number };
  private mask: Phaser.Display.Masks.GeometryMask;
  private baseY: number;

  constructor(private scene: Phaser.Scene, x: number, y: number, depth: number, private opts: FrogChoirOpts) {
    makeTextures(scene);
    this.baseY = y;
    this.sprite = scene.add.sprite(x, y, 'frog-choir', F.glass).setOrigin(0.5, 1).setDepth(depth);
    this.crackGfx = scene.add.graphics().setPosition(this.left, this.top).setDepth(opts.overDepth);
    this.cracks = this.planCracks();
    this.fern = scene.add.image(this.left + FERN.x, this.top + FERN.y, 'choir-glow')
      .setTint(TEAL).setBlendMode(Phaser.BlendModes.ADD).setDepth(depth + 1).setAlpha(0).setScale(FERN_SCALE);
    // The light reaches most of the way across the hollow from the choir, and is clipped to it.
    const a = opts.area;
    const reachX = Math.max(x - a.x, a.x + a.w - x), reachY = Math.max(y - a.y, a.y + a.h - y);
    this.lightScale = { x: (reachX * 1.8) / 96, y: (reachY * 1.8) / 64 };
    this.mask = scene.make.graphics({ x: 0, y: 0 }, false).fillStyle(0xffffff).fillRect(a.x, a.y, a.w, a.h).createGeometryMask();
    this.light = scene.add.image(x, y - 8, 'choir-light')
      .setTint(TEAL).setBlendMode(Phaser.BlendModes.ADD).setDepth(4).setAlpha(0).setScale(0).setMask(this.mask);
  }

  private get left(): number { return Math.round(this.sprite.x - FRAME_W / 2); }
  private get top(): number { return this.baseY - FRAME_H; }

  /** Start the wake: cracks on the next three beats, the shatter on the fourth. */
  wake(onSing: () => void): void {
    if (this.state !== 'glassed') return;
    this.state = 'waking';
    this.step = 0;
    this.onSing = onSing;
    // The glass rings once at the last kill so the clear is felt before the first crack.
    this.opts.clock.sfx(CRACK_NOTES[0] * 2, 0.25, 'sine', 0.03);
    this.opts.feel.ring(this.sprite.x, this.baseY - 6, 40, GLASS, 300);
  }

  /** Already free (a checkpoint start): straight to singing, no wake. */
  singNow(): void {
    this.state = 'singing';
    this.crackGfx.clear();
    this.sprite.setFrame(F.rest);
    this.fern.setAlpha(0.35);
    this.light.setScale(this.lightScale.x, this.lightScale.y).setAlpha(LIGHT.rest);
  }

  /** Per beat, from the scene's beat listener. */
  onBeat(index: number, heroX: number, heroY: number): void {
    if (this.state === 'waking') {
      this.step += 1;
      if (this.step <= CRACK_NOTES.length) this.crack(this.step);
      else this.shatter();
      return;
    }
    if (this.state !== 'singing') return;

    // Bob on the beat: up a pixel, then settle.
    this.sprite.y = this.baseY - 1;
    this.scene.time.delayedCall(this.opts.clock.interval * 400, () => { this.sprite.y = this.baseY; });
    this.scene.tweens.killTweensOf(this.fern);
    this.fern.setAlpha(0.75).setScale(FERN_SCALE * 1.3);
    this.scene.tweens.add({ targets: this.fern, alpha: 0.35, scale: FERN_SCALE, duration: this.opts.clock.interval * 900, ease: 'Quad.easeOut' });
    if (index % 4 === 0 && !this.scene.tweens.isTweening(this.light)) {
      this.scene.tweens.add({ targets: this.light, alpha: { from: LIGHT.pulse, to: LIGHT.rest }, duration: this.opts.clock.interval * 1800, ease: 'Sine.easeOut' });
    }

    const frogs = PATTERN[((index % PATTERN.length) + PATTERN.length) % PATTERN.length];
    frogs.forEach((f) => this.note(f));
    this.chorus(frogs, heroX, heroY);
  }

  /** Per frame: the breathing cycle follows the beat phase. */
  update(): void {
    if (this.state !== 'singing') return;
    const p = this.opts.clock.phase();
    const frame = p < 0.45 ? F.sing : p < 0.72 ? F.rest : F.inhale;
    if (Number(this.sprite.frame.name) !== frame) this.sprite.setFrame(frame);
  }

  // ---------------------------------------------------------------- wake

  private crack(step: number): void {
    const { clock, feel } = this.opts;
    this.drawCracks(step);
    // Each crack rings the next chord tone, with a dry glass tick on top.
    clock.sfx(CRACK_NOTES[step - 1], 0.4, 'sine', 0.07);
    clock.sfx(5200, 0.025, 'square', 0.035);
    clock.cue('shield-crack', 0.25 + step * 0.1, undefined, 1.2 + step * 0.15);
    // The glass shivers and sheds a few slivers.
    const x0 = this.sprite.x;
    this.scene.tweens.killTweensOf(this.sprite);
    this.sprite.x = x0 + (step % 2 ? 1 : -1);
    this.scene.tweens.add({ targets: this.sprite, x: x0, duration: 90, ease: 'Stepped' });
    const left = Math.round(x0 - FRAME_W / 2);
    this.cracks.filter((c) => c.from === step).forEach((c) => {
      feel.sparks(left + c.pts[0].x, this.top + c.pts[0].y, 3, 0xffffff);
    });
    feel.shards(x0 + (Math.random() - 0.5) * 40, this.baseY - 14, 1 + step);
    // The glass rings visibly on the beat: a pale flash over the hollow's dark.
    const ring = this.scene.add.sprite(x0, this.baseY, 'frog-choir', F.glass).setOrigin(0.5, 1)
      .setDepth(this.opts.overDepth - 1).setTintFill(0xe8fbff).setAlpha(0.25 + step * 0.12);
    this.scene.tweens.add({ targets: ring, alpha: 0, duration: this.opts.clock.interval * 700, ease: 'Quad.easeOut', onComplete: () => ring.destroy() });
  }

  private shatter(): void {
    const { clock, feel } = this.opts;
    const s = this.scene;
    this.state = 'singing';
    this.crackGfx.clear();
    this.sprite.setFrame(F.sing);

    feel.hitstop(90);
    feel.shake('heavy');
    FROGS.forEach((f) => {
      feel.shards(this.left + f.x, this.top + f.y + 16, 7);
      feel.sparks(this.left + f.x, this.top + f.y + 4, 5, GLASS);
    });
    feel.shards(this.left + FERN.x, this.top + FERN.y + 10, 5);

    // White flash: the freed frogs burn white for a moment, with a bloom behind them.
    const flash = s.add.sprite(this.sprite.x, this.baseY, 'frog-choir', F.sing).setOrigin(0.5, 1)
      .setDepth(this.opts.overDepth).setTintFill(0xffffff);
    s.tweens.add({ targets: flash, alpha: 0, duration: 320, ease: 'Quad.easeIn', onComplete: () => flash.destroy() });
    const bloom = s.add.image(this.sprite.x, this.baseY - 20, 'choir-glow').setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0xe8fff8).setDepth(this.opts.overDepth + 1).setScale(1);
    s.tweens.add({ targets: bloom, scale: 4.5, alpha: 0, duration: 480, ease: 'Quad.easeOut', onComplete: () => bloom.destroy() });

    // The chord: the recorded choir plus a strummed D minor triad, so it lands even without the sample.
    const sample = clock.hasSample('choir-freed');
    if (sample) clock.cue('choir-freed', 0.8);
    clock.cue('enemy-shatter', 0.5, [1800, 0.18, 'square', 0.05, 400], 0.8);
    CHORD.forEach((f, i) => s.time.delayedCall(i * 45, () => {
      clock.sfx(f, 1.8, 'triangle', sample ? 0.04 : 0.08);
      clock.sfx(f * 2, 1.1, 'sine', sample ? 0.015 : 0.03);
    }));

    // Light spreads out through the hollow from the choir.
    [0, 180, 380].forEach((d, i) => s.time.delayedCall(d, () => this.ripple(i)));
    this.light.setAlpha(0.5).setScale(this.lightScale.x * 0.2, this.lightScale.y * 0.2);
    s.tweens.add({ targets: this.light, scaleX: this.lightScale.x, scaleY: this.lightScale.y, duration: 900, ease: 'Quad.easeOut' });
    s.tweens.add({ targets: this.light, alpha: LIGHT.rest, delay: 500, duration: 1400, ease: 'Sine.easeInOut' });
    this.fern.setAlpha(1).setScale(FERN_SCALE * 2);
    s.tweens.add({ targets: this.fern, alpha: 0.35, scale: FERN_SCALE, duration: 900 });
    FROGS.forEach((_, i) => s.time.delayedCall(i * 70, () => this.note(i)));

    const cb = this.onSing;
    this.onSing = null;
    cb?.();
  }

  private ripple(i: number): void {
    const r = Math.max(this.opts.area.w, 120) * (1.1 + i * 0.25);
    const c = this.scene.add.ellipse(this.sprite.x, this.baseY - 6, r, r * 0.75, TEAL, 0)
      .setStrokeStyle(i === 0 ? 3 : 2, i === 0 ? 0xe8fff8 : TEAL, 0.9).setDepth(6).setScale(0.08)
      .setBlendMode(Phaser.BlendModes.ADD).setMask(this.mask);
    this.scene.tweens.add({ targets: c, scale: 1, alpha: 0, duration: 1100, ease: 'Cubic.easeOut', onComplete: () => c.destroy() });
  }

  /** Crack paths over the glass, planned once so they grow rather than jump. */
  private planCracks(): Crack[] {
    const out: Crack[] = [];
    const seeds = [
      { x: 50, y: 16, from: 1 }, { x: 38, y: 24, from: 1 },
      { x: 62, y: 22, from: 2 }, { x: 27, y: 26, from: 2 }, { x: 45, y: 34, from: 2 },
      { x: 72, y: 20, from: 3 }, { x: 84, y: 34, from: 3 }, { x: 20, y: 40, from: 3 }, { x: 58, y: 38, from: 3 },
    ];
    seeds.forEach((sd, n) => {
      const pts: { x: number; y: number }[] = [];
      // Two arms from each seed, running in opposite directions.
      for (const arm of [0, 1]) {
        let a = (n * 2.39 + arm * Math.PI) + (Math.random() - 0.5) * 0.8;
        let x = sd.x, y = sd.y;
        for (let seg = 0; seg < 3; seg++) {
          const len = 3 + Math.floor(Math.random() * 4);
          for (let k = 0; k < len; k++) {
            x += Math.cos(a); y += Math.sin(a) * 0.8;
            const p = { x: Math.round(x), y: Math.round(y) };
            if (this.opaque(p.x, p.y)) pts.push(p);
          }
          a += (Math.random() - 0.5) * 1.3;
        }
      }
      // Interleave the arms so both grow at once.
      pts.sort((p, q) => Math.hypot(p.x - sd.x, p.y - sd.y) - Math.hypot(q.x - sd.x, q.y - sd.y));
      out.push({ pts: [{ x: sd.x, y: sd.y }, ...pts], from: sd.from });
    });
    return out;
  }

  private opaque(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= FRAME_W || y >= FRAME_H) return false;
    return (this.scene.textures.getPixelAlpha(x, y, 'frog-choir', F.glass) ?? 0) > 0;
  }

  private drawCracks(step: number): void {
    const g = this.crackGfx;
    g.clear();
    this.cracks.forEach((c) => {
      if (c.from > step) return;
      const grown = Math.min(1, (step - c.from + 1) / 2);
      const n = Math.max(2, Math.ceil(c.pts.length * grown));
      const pts = c.pts.slice(0, n);
      g.fillStyle(0x1d3a5c, 0.85);
      pts.forEach((p) => { if (this.opaque(p.x, p.y + 1)) g.fillRect(p.x, p.y + 1, 1, 1); });
      g.fillStyle(0xffffff, 1);
      pts.forEach((p) => g.fillRect(p.x, p.y, 1, 1));
      // A bright chip where each crack started.
      g.fillRect(pts[0].x - 1, pts[0].y, 3, 1).fillRect(pts[0].x, pts[0].y - 1, 1, 3);
    });
  }

  // ---------------------------------------------------------------- singing

  /** A teal note rising from one frog's head. */
  private note(frog: number): void {
    const f = FROGS[frog];
    const x = this.left + f.x + Math.round((Math.random() - 0.5) * 4);
    const y = this.top + f.y - 2;
    const n = this.scene.add.image(x, y, Math.random() < 0.5 ? 'choir-note' : 'choir-note2')
      .setOrigin(0.5, 1).setTint(Math.random() < 0.3 ? 0xb8fff0 : TEAL).setDepth(this.sprite.depth + 2);
    const drift = (Math.random() < 0.5 ? -1 : 1) * (3 + Math.random() * 5);
    const rise = 18 + Math.random() * 10;
    const t = { k: 0 };
    this.scene.tweens.add({
      targets: t, k: 1, duration: 1300 + Math.random() * 400, ease: 'Linear',
      onUpdate: () => {
        n.setPosition(Math.round(x + Math.sin(t.k * Math.PI * 1.5) * drift), Math.round(y - rise * Math.sqrt(t.k)));
        n.setAlpha(t.k < 0.6 ? 1 : 1 - (t.k - 0.6) / 0.4);
      },
      onComplete: () => n.destroy(),
    });
  }

  /** Croaks on the beat, quieter with distance from the hero, silent far away. */
  private chorus(frogs: number[], hx: number, hy: number): void {
    const { clock } = this.opts;
    const d = Math.hypot(hx - this.sprite.x, (hy - (this.baseY - 8)) / 0.75);
    if (d >= CHORUS.far) return;
    const t = Math.min(1, Math.max(0, (d - CHORUS.near) / (CHORUS.far - CHORUS.near)));
    const gain = CHORUS.gain * (1 - t) * (1 - t);
    if (gain < 0.002) return;
    frogs.forEach((f, i) => {
      const hz = FROG_NOTE[f];
      const g = gain * (f === 2 ? 1.2 : 0.9);
      this.scene.time.delayedCall(i * 25, () => {
        // "Rib": a short dropping triangle. "Bit": a second, softer one. High frogs add a chirp.
        clock.sfx(hz, 0.08, 'triangle', g, hz * 0.84);
        this.scene.time.delayedCall(85, () => clock.sfx(hz, 0.13, 'triangle', g * 0.75, hz * 0.8));
        if (hz > 300) clock.sfx(hz * 2, 0.05, 'sine', g * 0.35, hz * 2.3);
      });
    });
  }
}

/** Notes and glows drawn in code, once per game. */
function makeTextures(scene: Phaser.Scene): void {
  if (scene.textures.exists('choir-note')) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const glyph = (rows: string[], key: string) => {
    g.clear();
    const h = rows.length, w = rows[0].length;
    const on = (x: number, y: number) => y >= 0 && y < h && x >= 0 && x < w && rows[y][x] === '#';
    // Dark 1-pixel outline, then the white glyph (tinted teal in game).
    g.fillStyle(0x0b0716, 1);
    for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) {
      if (on(x, y)) continue;
      if (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1)) g.fillRect(x + 1, y + 1, 1, 1);
    }
    g.fillStyle(0xffffff, 1);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on(x, y)) g.fillRect(x + 1, y + 1, 1, 1);
    g.generateTexture(key, w + 2, h + 2);
  };
  glyph([
    '..##.',
    '..#.#',
    '..#..',
    '..#..',
    '###..',
    '###..',
  ], 'choir-note');
  glyph([
    '.#####',
    '.#...#',
    '.#...#',
    '##..##',
    '##..##',
  ], 'choir-note2');

  // Banded glows: a few hard steps of alpha, so they stay pixel art when scaled.
  g.clear();
  [[16, 0.18], [12, 0.22], [8, 0.3], [4, 0.4]].forEach(([r, a]) => g.fillStyle(0xffffff, a).fillCircle(16, 16, r));
  g.generateTexture('choir-glow', 32, 32);
  g.clear();
  [[1, 0.2], [0.78, 0.22], [0.55, 0.26], [0.32, 0.3]].forEach(([k, a]) => g.fillStyle(0xffffff, a).fillEllipse(48, 32, 96 * k, 64 * k));
  g.generateTexture('choir-light', 96, 64);
  g.destroy();
}
