import Phaser from 'phaser';

/**
 * Cantor Vell, first boss. She fights to a score: every phase is a
 * four-bar pattern (16 beats at 96 BPM), and every move is telegraphed
 * one beat before it lands, so a player who listens can read the fight.
 *
 * 1. Sustain: glass rings walk outward (3, 6, 9 tiles) between aimed fans.
 * 2. Tone Shield: she guards the Rootbell from in front of it. A Resonant
 *    hit on her shield draws her off it for two bars; a shot that reaches the
 *    bell while she is away rings it and shatters the shield, exposing her for
 *    a bar (1.5x damage). Two bars later she sings it back up and goes home.
 * 3. Cracked Voice: two rings at once, spirals, and the tempo lurches between
 *    108 and 84 BPM every two bars, announced a bar ahead.
 */
export type VellMove =
  | { kind: 'ring'; r: number }
  | { kind: 'fan'; count: number; spread: number; speed: number }
  | { kind: 'spiral'; count: number; speed: number }
  | { kind: 'cross' }
  | { kind: 'glide'; to: 'left' | 'right' | 'center' | 'near' }
  | { kind: 'call' };

const ring = (r: number): VellMove => ({ kind: 'ring', r });
const fan = (count: number, spread = 0.32, speed = 115): VellMove => ({ kind: 'fan', count, spread, speed });
const spiral = (count: number, speed = 90): VellMove => ({ kind: 'spiral', count, speed });
const cross: VellMove = { kind: 'cross' };
const call: VellMove = { kind: 'call' };
const glide = (to: 'left' | 'right' | 'center' | 'near'): VellMove => ({ kind: 'glide', to });
const rest: VellMove[] = [];

/** Sixteen steps per phase, one per beat. Each step is a list of moves. */
export const VELL_PATTERNS: Record<1 | 2 | 3, VellMove[][]> = {
  1: [
    [ring(3)], rest, [fan(3)], rest,
    [ring(6)], rest, [fan(3)], rest,
    [ring(9)], rest, [fan(5, 0.28)], rest,
    [cross], rest, [glide('near')], rest,
  ],
  2: [
    [call], rest, [spiral(8)], rest,
    [ring(6)], rest, [fan(3, 0.3, 125)], rest,
    [spiral(8)], rest, [ring(3), ring(9)], rest,
    [fan(5, 0.28, 125)], rest, [glide('left')], rest,
  ],
  3: [
    [ring(3), ring(9)], [fan(3, 0.3, 130)], [spiral(10, 100)], rest,
    [ring(6)], [fan(5, 0.26, 130)], [cross], rest,
    [ring(3), ring(9)], rest, [spiral(10, 100)], [fan(3, 0.3, 130)],
    [ring(6)], [fan(5, 0.26, 130)], [glide('right')], rest,
  ],
};

/** Beats the glass from each phase's rings stays before it shatters back to mud. */
export const VELL_GLASS_BEATS: Record<1 | 2 | 3, number> = { 1: 5, 2: 6, 3: 6 };

export class Vell extends Phaser.Physics.Arcade.Sprite {
  hp = 600;
  readonly maxHp = 600;
  phase: 1 | 2 | 3 = 1;
  shield = 0;
  readonly maxShield = 4;
  stunUntil = 0;
  /** Invulnerable while she changes phase. */
  transitionUntil = 0;
  /** Beats since this phase began; drives the pattern and the shield and tempo timers. */
  step = 0;
  /** Phase 2: the beat (in `step`) when the shield comes back after a break. */
  shieldBackAt = -1;
  /** Phase 2: where she hovers to guard the Rootbell. */
  guard: Phaser.Math.Vector2 | null = null;
  /** Phase 2: she chases whoever drew her off until this beat (in `step`). */
  luredUntil = -1;
  anchor: Phaser.Math.Vector2;
  readonly home: Phaser.Math.Vector2;
  private flashUntil = 0;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'vell-phases', 0);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    const body = this.body as Phaser.Physics.Arcade.Body;
    this.setOrigin(0.5, 1);
    body.setSize(40, 16);
    body.setOffset((this.frame.width - 40) / 2, this.frame.height - 16);
    body.setImmovable(true);
    this.setDepth(y);
    this.home = new Phaser.Math.Vector2(x, y);
    this.anchor = this.home.clone();
  }

  get stunned(): boolean {
    return this.scene.time.now < this.stunUntil;
  }

  get transitioning(): boolean {
    return this.scene.time.now < this.transitionUntil;
  }

  /** Drawn off the bell by a Resonant hit, and still chasing. */
  get lured(): boolean {
    return this.phase === 2 && this.shield > 0 && this.step < this.luredUntil;
  }

  /** Exposed after her shield breaks: hits do 1.5x. */
  get exposed(): boolean {
    return this.phase === 2 && this.shield === 0 && this.stunned;
  }

  flash(ms: number): void {
    this.flashUntil = this.scene.time.now + ms;
    this.setTintFill(0xffffff);
  }

  /** Moves for this beat; advances the pattern. */
  take(): VellMove[] {
    const moves = VELL_PATTERNS[this.phase][this.step % 16];
    this.step += 1;
    return moves;
  }

  /** Moves for the coming beat, for the telegraph. */
  peek(): VellMove[] {
    return VELL_PATTERNS[this.phase][this.step % 16];
  }

  /**
   * Applies damage, holding HP at each phase line so one big hit can never
   * skip a phase. Returns the new phase if one began.
   */
  applyDamage(dmg: number): 2 | 3 | null {
    const floor = this.phase === 1 ? this.maxHp * 0.66 : this.phase === 2 ? this.maxHp * 0.33 : 0;
    this.hp = Math.max(floor, this.hp - dmg);
    if (this.hp > floor || floor === 0) return null;
    this.phase = this.phase === 1 ? 2 : 3;
    this.step = 0;
    this.shield = this.phase === 2 ? this.maxShield : 0;
    this.shieldBackAt = -1;
    this.luredUntil = -1;
    this.stunUntil = 0;
    return this.phase;
  }

  drift(time: number): void {
    if (this.flashUntil && time > this.flashUntil) { this.clearTint(); this.flashUntil = 0; }
    if (!this.flashUntil) this.clearTint();
    // One painted pose per phase; with her shield broken she drops into the sheet's combat stance.
    const [key, frame] = this.phase === 1 ? ['vell-phases', 0]
      : this.phase === 3 ? ['vell-phases', 2]
        : this.shield > 0 ? ['vell-phases', 1] : ['vell', 3];
    if (this.texture.key !== key || String(this.frame.name) !== String(frame)) {
      this.setTexture(key, frame);
      (this.body as Phaser.Physics.Arcade.Body).setOffset((this.frame.width - 40) / 2, this.frame.height - 16);
    }
    const body = this.body as Phaser.Physics.Arcade.Body;
    if (this.stunned) {
      body.setVelocity(0, 0);
      this.setAlpha(0.6 + 0.4 * Math.sin(time / 50));
      return;
    }
    this.setAlpha(1);
    // Hover at her anchor with a slow bob; glides move the anchor.
    const target = this.anchor.clone().add(new Phaser.Math.Vector2(Math.sin(time / 900) * 10, Math.sin(time / 450) * 4));
    const v = target.subtract(new Phaser.Math.Vector2(this.x, this.y)).scale(4);
    body.setVelocity(v.x, v.y);
  }
}
