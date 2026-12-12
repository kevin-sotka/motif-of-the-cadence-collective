import type { SfxKey } from '../audio/sfxList';
import Phaser from 'phaser';
import type { EnemyKind } from '../data/fernmouth';

/** What an enemy is allowed to ask of the battle scene. */
export interface CombatApi {
  player(): Phaser.Math.Vector2;
  fireBolt(x: number, y: number, dir: Phaser.Math.Vector2, speed: number, damage: number): void;
  hitPlayer(damage: number, from: Phaser.Math.Vector2): void;
  drainEncore(amount: number): void;
  sfx(freq: number, duration?: number, type?: OscillatorType, gain?: number, slideTo?: number): void;
  cue(key: SfxKey, gain?: number, fallback?: [number, number?, OscillatorType?, number?, number?]): void;
}

const STATS: Record<EnemyKind, { hp: number; speed: number; size: number }> = {
  hushguard: { hp: 40, speed: 46, size: 16 },
  archer: { hp: 25, speed: 56, size: 14 },
  wisp: { hp: 12, speed: 100, size: 8 },
};

export class Enemy extends Phaser.Physics.Arcade.Sprite {
  readonly kind: EnemyKind;
  hp: number;
  readonly maxHp: number;
  readonly speed: number;
  arenaId: string | null = null;
  facing = new Phaser.Math.Vector2(0, 1);
  stunUntil = 0;
  private nextAction = 0;
  private windupUntil = 0;
  private wanderAngle = Math.random() * Math.PI * 2;
  private retreatUntil = 0;
  private flashUntil = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, kind: EnemyKind) {
    super(scene, x, y, `enemy-${kind}`);
    this.kind = kind;
    const s = STATS[kind];
    this.hp = this.maxHp = s.hp;
    this.speed = s.speed;
    scene.add.existing(this);
    scene.physics.add.existing(this);
    // 3/4 view: x, y is where the feet touch the ground; the body is the footprint.
    this.setOrigin(0.5, kind === 'wisp' ? 2.2 : 1);
    const body = this.body as Phaser.Physics.Arcade.Body;
    const footH = Math.max(4, Math.round(s.size * 0.6));
    body.setSize(s.size, footH);
    if (kind === 'wisp') body.setOffset((this.width - s.size) / 2, this.height * 2.2 - footH);
    else body.setOffset((this.width - s.size) / 2, this.height - footH);
    body.setCollideWorldBounds(true);
    this.setDepth(y);
    this.nextAction = scene.time.now + 800 + Math.random() * 800;
  }

  get stunned(): boolean {
    return this.scene.time.now < this.stunUntil;
  }

  /** Returns true if a frontal guard absorbed most of the hit. */
  isGuarding(from: Phaser.Math.Vector2): boolean {
    if (this.kind !== 'hushguard' || this.stunned) return false;
    const toSource = from.clone().subtract(new Phaser.Math.Vector2(this.x, this.y)).normalize();
    return toSource.dot(this.facing) > 0.5;
  }

  flash(): void {
    this.flashUntil = this.scene.time.now + 90;
    this.setTintFill(0xffffff);
  }

  think(time: number, api: CombatApi): void {
    if (this.flashUntil && time > this.flashUntil) { this.clearTint(); this.flashUntil = 0; }
    const body = this.body as Phaser.Physics.Arcade.Body;
    if (this.stunned) {
      body.setVelocity(body.velocity.x * 0.9, body.velocity.y * 0.9);
      this.setAlpha(0.6 + 0.4 * Math.sin(time / 50));
      return;
    }
    this.setAlpha(1);
    const me = new Phaser.Math.Vector2(this.x, this.y);
    const target = api.player();
    const toPlayer = target.clone().subtract(me);
    const dist = toPlayer.length();
    const dir = dist > 0 ? toPlayer.clone().scale(1 / dist) : new Phaser.Math.Vector2(0, 1);

    if (this.kind === 'hushguard') {
      if (this.windupUntil) {
        body.setVelocity(0, 0);
        if (time >= this.windupUntil) {
          this.windupUntil = 0;
          this.clearTint();
          if (dist < 30) api.hitPlayer(12, me);
          api.cue('hushguard-slam', 0.8, [140, 0.12, 'square', 0.1, 70]);
          this.nextAction = time + 1100;
        }
        return;
      }
      this.facing.lerp(dir, 0.1).normalize();
      if (dist < 24 && time > this.nextAction) {
        this.windupUntil = time + 420;
        this.setTint(0xff4b3e);
        body.setVelocity(0, 0);
      } else if (dist < 200) {
        body.setVelocity(dir.x * this.speed, dir.y * this.speed);
      } else {
        body.setVelocity(0, 0);
      }
    } else if (this.kind === 'archer') {
      this.facing.copy(dir);
      let move = new Phaser.Math.Vector2(0, 0);
      if (dist < 100) move = dir.clone().negate();
      else if (dist > 170 && dist < 260) move = dir.clone();
      else move.setToPolar(this.wanderAngle + time / 900, 0.5);
      body.setVelocity(move.x * this.speed, move.y * this.speed);
      if (dist < 240 && time > this.nextAction) {
        api.fireBolt(this.x, this.y, dir, 110, 10);
        this.nextAction = time + 2400 + Math.random() * 600;
      }
    } else {
      // Glass Wisp: darts in, drains the Encore meter, then scatters.
      if (time < this.retreatUntil) {
        body.setVelocity(-dir.x * this.speed, -dir.y * this.speed);
        return;
      }
      if (dist < 180) {
        const wobble = new Phaser.Math.Vector2().setToPolar(time / 120 + this.wanderAngle, 0.6);
        const v = dir.clone().add(wobble).normalize().scale(this.speed);
        body.setVelocity(v.x, v.y);
        if (dist < 12) {
          api.hitPlayer(4, me);
          api.drainEncore(12);
          this.retreatUntil = time + 900;
        }
      } else {
        body.setVelocity(Math.cos(time / 700 + this.wanderAngle) * 20, Math.sin(time / 500 + this.wanderAngle) * 20);
      }
    }
  }
}
