import type { SfxKey } from '../audio/sfxList';
import Phaser from 'phaser';
import type { EnemyKind } from '../data/fernmouth';
import { FEEL } from '../combat/Feel';
import { footOf } from '../data/sprites';

/** What an enemy is allowed to ask of the battle scene. */
export interface CombatApi {
  player(): Phaser.Math.Vector2;
  fireBolt(x: number, y: number, dir: Phaser.Math.Vector2, speed: number, damage: number): void;
  hitPlayer(damage: number, from: Phaser.Math.Vector2): void;
  drainEncore(amount: number): void;
  sfx(freq: number, duration?: number, type?: OscillatorType, gain?: number, slideTo?: number): void;
  cue(key: SfxKey, gain?: number, fallback?: [number, number?, OscillatorType?, number?, number?]): void;
  /** Voice hooks: an enemy starts an attack, or first closes in on the band. */
  enemyBark(kind: string): void;
  enemyNoticed(arenaId: string | null): void;
}

/** Wisps float this many game pixels above their shadow. */
const WISP_HOVER = 12;
/** How long the end of an attack holds before the walk takes over again. */
const SWING_MS = 250;
const LOOSE_MS = 220;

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
  private wanderAngle = Math.random() * Math.PI * 2;
  private retreatUntil = 0;
  private flashUntil = 0;
  private knockUntil = 0;
  /** Hushguard: when the windup began. The swing lands on the first beat after the minimum windup. */
  private windupAt = 0;
  /** Archer: has drawn and will loose on the next beat. */
  private drawn = false;
  /** Painted art is loaded for this kind; otherwise it stays a greybox block. */
  private readonly painted: boolean;
  /** A swing or a loose is finishing; the pose holds until then. */
  private actionPoseUntil = 0;
  /** Smoothed velocity, so a guard jostling at the band's feet does not flicker between walks. */
  private stride = new Phaser.Math.Vector2();
  private strideVertical = true;

  constructor(scene: Phaser.Scene, x: number, y: number, kind: EnemyKind) {
    const art = kind === 'wisp' ? 'wisp-float' : `${kind}-sheet`;
    const painted = scene.textures.exists(art);
    super(scene, x, y, painted ? art : `enemy-${kind}`);
    this.kind = kind;
    this.painted = painted;
    const s = STATS[kind];
    this.hp = this.maxHp = s.hp;
    this.speed = s.speed;
    scene.add.existing(this);
    // A thin hostile rim keeps the dark painted armor from sinking into the mud.
    if (this.preFX) { this.preFX.padding = 2; this.preFX.addGlow(0xd8433a, 1.6, 0, false, 0.1, 3); }
    scene.physics.add.existing(this);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setSize(s.size, Math.max(4, Math.round(s.size * 0.6)));
    body.setCollideWorldBounds(true);
    this.fitFeet();
    if (painted && kind === 'wisp') this.play('wisp-float');
    this.setDepth(y);
    this.nextAction = scene.time.now + 800 + Math.random() * 800;
  }

  /**
   * 3/4 view: x, y is where the feet touch the ground and the body is the
   * footprint, whatever the size of the current frame. Wisps hover above theirs.
   */
  private fitFeet(): void {
    const s = STATS[this.kind];
    const body = this.body as Phaser.Physics.Arcade.Body;
    const w = this.frame.width, h = this.frame.height;
    const lift = this.kind === 'wisp' ? -WISP_HOVER : footOf(this.texture.key);
    this.setOrigin(0.5, (h - lift) / h);
    body.setOffset((w - s.size) / 2, h - lift - body.height);
  }

  /** Shows a still frame, or plays an animation without restarting it. */
  private show(key: string, frame: number | null, flip: boolean, anim?: string): void {
    if (anim) {
      if (this.anims.currentAnim?.key !== anim || (!this.anims.isPlaying && this.anims.currentAnim.repeat === -1)) this.play(anim);
    } else {
      if (this.anims.isPlaying) this.anims.stop();
      if (this.texture.key !== key || String(this.frame.name) !== String(frame)) this.setTexture(key, frame ?? undefined);
    }
    this.setFlipX(flip);
    this.fitFeet();
  }

  /**
   * Picks the painted pose: the attack while it lands, the windup or the drawn
   * bow while they wait for the beat, the walk while moving, and the design
   * sheet otherwise (frame 0 faces down, 1 three-quarter left, 2 up). Walks
   * follow the way the feet go, so a retreating archer turns and steps away;
   * a shove or a stun holds the still pose instead of walking.
   */
  private pose(time: number): void {
    if (!this.painted || this.kind === 'wisp') return;
    const f = this.facing;
    const vertical = Math.abs(f.y) >= Math.abs(f.x);
    const sheet = `${this.kind}-sheet`;
    if (this.kind === 'hushguard') {
      if (time < this.actionPoseUntil) return; // the swing is playing out
      if (this.windupAt) { this.show('hushguard-attack-down', 0, f.x < 0); return; }
    } else if (time < this.actionPoseUntil) {
      this.show('archer-draw-left', 3, f.x > 0);
      return;
    } else if (this.drawn) {
      this.show('archer-draw-left', null, f.x > 0, 'archer-draw');
      return;
    }
    const v = this.stride.lerp((this.body as Phaser.Physics.Arcade.Body).velocity, 0.15);
    if (v.lengthSq() > 100 && time >= this.knockUntil && !this.stunned) {
      // Change between an up or down walk and a side walk only once the other axis clearly leads.
      const ax = Math.abs(v.x), ay = Math.abs(v.y);
      const up = this.strideVertical ? ay * 1.3 >= ax : ay > ax * 1.3;
      this.strideVertical = up;
      const walk = `${this.kind}-walk-${up ? (v.y < 0 ? 'up' : 'down') : 'left'}`;
      if (this.scene.textures.exists(walk)) {
        this.show(walk, null, !up && v.x > 0, walk);
        return;
      }
    }
    if (!vertical) this.show(sheet, 1, f.x > 0);
    else this.show(sheet, f.y < 0 ? 2 : 0, false);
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

  flash(extra = 0): void {
    this.flashUntil = this.scene.time.now + FEEL.flash + extra;
    this.setTintFill(0xffffff);
  }

  /** A Resonant hit breaks a windup or a drawn bow. Returns true if it did. */
  interrupt(): boolean {
    const was = !!this.windupAt || this.drawn;
    this.windupAt = 0;
    this.drawn = false;
    if (was) this.nextAction = this.scene.time.now + 900;
    return was;
  }

  /** Shoved: the enemy loses control of its feet for a moment. */
  knock(v: Phaser.Math.Vector2, ms = FEEL.knockControl): void {
    (this.body as Phaser.Physics.Arcade.Body).setVelocity(v.x, v.y);
    this.knockUntil = this.scene.time.now + ms;
  }

  /**
   * Attacks land on the beat, so the music tells the player when to dodge.
   * Called by the scene on every beat.
   */
  onBeat(api: CombatApi): void {
    const time = this.scene.time.now;
    if (this.stunned) return;
    const me = new Phaser.Math.Vector2(this.x, this.y);
    const target = api.player();
    const dist = Phaser.Math.Distance.BetweenPoints(me, target);
    if (this.kind === 'hushguard' && this.windupAt && time - this.windupAt >= 330) {
      this.windupAt = 0;
      this.flashUntil = 0;
      this.clearTint();
      if (this.painted) {
        this.actionPoseUntil = time + SWING_MS;
        this.setTexture('hushguard-attack-down', 1);
        this.play('hushguard-swing');
        this.setFlipX(this.facing.x < 0);
        this.fitFeet();
      }
      const swingTo = me.clone().add(this.facing.clone().scale(14));
      if (Phaser.Math.Distance.BetweenPoints(swingTo, target) < 22) api.hitPlayer(12, me);
      api.cue('hushguard-slam', 0.8, [140, 0.12, 'square', 0.1, 70]);
      this.nextAction = time + 1100;
    } else if (this.kind === 'archer' && this.drawn) {
      this.drawn = false;
      this.clearTint();
      if (this.painted) this.actionPoseUntil = time + LOOSE_MS;
      const dir = target.clone().subtract(me).normalize();
      api.fireBolt(this.x, this.y - 10, dir, 115, 10);
      api.sfx(990, 0.05, 'triangle', 0.06, 660);
      this.nextAction = time + 2200 + Math.random() * 600;
    } else if (this.kind === 'wisp' && dist < 180 && time > this.retreatUntil) {
      // Wisps lunge on the beat.
      const dir = target.clone().subtract(me).normalize().scale(this.speed * 1.8);
      this.knock(dir, 160);
    }
  }

  think(time: number, api: CombatApi): void {
    if (this.flashUntil && time > this.flashUntil) { this.clearTint(); this.flashUntil = 0; }
    this.pose(time);
    const body = this.body as Phaser.Physics.Arcade.Body;
    if (time < this.knockUntil) {
      body.setVelocity(body.velocity.x * 0.88, body.velocity.y * 0.88);
      if (this.kind === 'wisp' && Phaser.Math.Distance.BetweenPoints(this, api.player()) < 12 && time > this.retreatUntil) {
        api.hitPlayer(4, new Phaser.Math.Vector2(this.x, this.y));
        api.drainEncore(12);
        this.retreatUntil = time + 900;
      }
      return;
    }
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
      if (this.windupAt) {
        body.setVelocity(0, 0);
        // Telegraph: the guard glows red, brighter as the beat nears.
        if (!this.flashUntil) this.setTint(Math.floor(time / 80) % 2 ? 0xff4b3e : 0xff8a6e);
        return;
      }
      this.facing.lerp(dir, 0.1).normalize();
      if (dist < 26 && time > this.nextAction) {
        this.windupAt = time;
        api.enemyBark(this.kind);
        body.setVelocity(0, 0);
      } else if (dist < 200) {
        if (dist < 120) api.enemyNoticed(this.arenaId);
        body.setVelocity(dir.x * this.speed, dir.y * this.speed);
      } else {
        body.setVelocity(0, 0);
      }
    } else if (this.kind === 'archer') {
      this.facing.copy(dir);
      if (this.drawn && !this.flashUntil) this.setTint(0xf2a65a);
      let move = new Phaser.Math.Vector2(0, 0);
      if (dist < 100) move = dir.clone().negate();
      else if (dist > 170 && dist < 260) move = dir.clone();
      else move.setToPolar(this.wanderAngle + time / 900, 0.5);
      body.setVelocity(move.x * this.speed, move.y * this.speed);
      if (dist < 240 && time > this.nextAction && !this.drawn) {
        this.drawn = true;
        api.enemyBark(this.kind);
        api.enemyNoticed(this.arenaId);
        if (!this.flashUntil) this.setTint(0xf2a65a);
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
