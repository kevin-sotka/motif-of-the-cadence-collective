import Phaser from 'phaser';

/**
 * Every number that controls how combat feels, in one place.
 * Tweak live in the browser console through `window.motifFeel`.
 */
export const FEEL = {
  /** Frozen frames on impact, in ms. Resonant hits add `resonantBonus`. */
  hitstop: { light: 40, heavy: 75, resonantBonus: 25, kill: 85, playerHurt: 70, shieldCrack: 110, shieldBreak: 220, phase: 320, encore: 160 },
  /** Camera shake as [duration ms, intensity]. Intensity is a fraction of the screen. */
  shake: { light: [70, 0.0025], heavy: [130, 0.006], resonant: [90, 0.004], hurt: [110, 0.007], phase: [420, 0.012] } as Record<string, [number, number]>,
  /** Pixels the camera kicks toward the hit, then springs back. */
  kick: { light: 1.5, heavy: 3.5 },
  /** How long a knocked-back enemy is out of its own control, in ms. */
  knockControl: 220,
  /** Multiplier on every knockback speed. 1.5 pushes a light hit about 15 px, a Stomp about 33 px. */
  knockScale: 1.5,
  /** Press an action this many ms before its cooldown ends and it fires the moment it is ready. */
  buffer: 150,
  /** White flash on the struck target, added on top of the hitstop. */
  flash: 70,
  /** Sparks per hit; resonant hits throw more and gold ones. */
  sparks: { normal: 5, resonant: 9, kill: 12 },
};

(window as unknown as { motifFeel: typeof FEEL }).motifFeel = FEEL;

/** Debug readout of beat timing on every cast: open the game with ?feel in the URL. */
export const SHOW_TIMING = new URLSearchParams(window.location.search).has('feel');

export type Weight = 'light' | 'heavy';

/**
 * Juice for one scene: hitstop, shake, camera kick, sparks, slash arcs and
 * damage numbers. Everything is drawn in flat palette colors so it reads
 * at 640 x 360 and survives the swap to painted art.
 */
export class Feel {
  private freezeUntil = 0;
  private frozen = false;
  private kickTween: Phaser.Tweens.Tween | null = null;

  constructor(private scene: Phaser.Scene) {}

  /** True while the game is in hitstop. The scene skips its logic during it. */
  get isFrozen(): boolean {
    return this.frozen;
  }

  hitstop(ms: number): void {
    const until = this.scene.time.now + ms;
    if (until <= this.freezeUntil) return;
    this.freezeUntil = until;
    if (!this.frozen) {
      this.frozen = true;
      this.scene.physics.world.pause();
      this.scene.anims.pauseAll();
    }
  }

  /** Call first thing every frame. Returns true while frozen. */
  tick(time: number): boolean {
    if (this.frozen && time >= this.freezeUntil) {
      this.frozen = false;
      this.scene.physics.world.resume();
      this.scene.anims.resumeAll();
    }
    return this.frozen;
  }

  shake(kind: keyof typeof FEEL.shake | string): void {
    const s = FEEL.shake[kind];
    if (s) this.scene.cameras.main.shake(s[0], s[1], true);
  }

  /** Nudge the camera along the hit direction and let it spring back. */
  kick(dir: Phaser.Math.Vector2, weight: Weight): void {
    const cam = this.scene.cameras.main;
    const d = FEEL.kick[weight];
    this.kickTween?.stop();
    cam.setFollowOffset(-dir.x * d, -dir.y * d);
    this.kickTween = this.scene.tweens.add({
      targets: cam.followOffset, x: 0, y: 0, duration: 140, ease: 'Quad.easeOut',
    });
  }

  /** Pixel sparks thrown out from a point. */
  sparks(x: number, y: number, count: number, color: number, dir?: Phaser.Math.Vector2): void {
    for (let i = 0; i < count; i++) {
      let a = Math.random() * Math.PI * 2;
      if (dir) a = Math.atan2(dir.y, dir.x) + (Math.random() - 0.5) * 1.8;
      const dist = 8 + Math.random() * 14;
      const size = Math.random() < 0.3 ? 2 : 1;
      const p = this.scene.add.rectangle(x, y, size, size, color).setDepth(5500);
      this.scene.tweens.add({
        targets: p,
        x: x + Math.cos(a) * dist,
        y: y + Math.sin(a) * dist * 0.75,
        alpha: 0,
        duration: 180 + Math.random() * 160,
        ease: 'Quad.easeOut',
        onComplete: () => p.destroy(),
      });
    }
  }

  /** Glass shards that pop up and fall, for kills and shattered glass. */
  shards(x: number, y: number, count: number, color = 0xcfeefc): void {
    for (let i = 0; i < count; i++) {
      const p = this.scene.add.rectangle(x, y - 10, 2, 3, color).setDepth(5500).setAngle(Math.random() * 90);
      const vx = (Math.random() - 0.5) * 50;
      this.scene.tweens.add({ targets: p, x: x + vx, duration: 420, ease: 'Linear' });
      this.scene.tweens.add({
        targets: p, y: y - 22 - Math.random() * 12, duration: 160, ease: 'Quad.easeOut', yoyo: true,
        onComplete: () => this.scene.tweens.add({ targets: p, alpha: 0, duration: 120, onComplete: () => p.destroy() }),
      });
    }
  }

  /** A crescent swipe in front of the attacker, squashed onto the floor. */
  slash(x: number, y: number, dir: Phaser.Math.Vector2, r: number, color: number, resonant: boolean): void {
    const g = this.scene.add.graphics().setDepth(y + 1);
    const base = Math.atan2(dir.y, dir.x);
    const flip = Math.random() < 0.5 ? 1 : -1;
    const draw = (t: number) => {
      g.clear();
      const sweep = 1.9;
      const start = base - (sweep / 2) * flip;
      const steps = 10;
      const shown = Math.ceil(steps * Math.min(1, t * 2.2));
      for (let i = 0; i < shown; i++) {
        const a = start + (sweep * flip * i) / steps;
        const w = (resonant ? 3 : 2) * Math.sin((i / steps) * Math.PI) + 1;
        g.fillStyle(i > shown - 3 ? 0xffffff : color, 1 - t);
        g.fillRect(x + Math.cos(a) * r - w / 2, y - 14 + Math.sin(a) * r * 0.75 - w / 2, w, w);
      }
    };
    const state = { t: 0 };
    draw(0);
    this.scene.tweens.add({ targets: state, t: 1, duration: 170, onUpdate: () => draw(state.t), onComplete: () => g.destroy() });
  }

  /** An expanding floor ring, used for Resonant pops and boss phase changes. */
  ring(x: number, y: number, r: number, color: number, duration = 260, depth = 6): void {
    const c = this.scene.add.ellipse(x, y, r * 2, r * 1.5, color, 0).setStrokeStyle(2, color, 0.9).setDepth(depth).setScale(0.1);
    this.scene.tweens.add({
      targets: c, scale: 1, alpha: 0, duration, ease: 'Quad.easeOut', onComplete: () => c.destroy(),
    });
  }

  /** Squash the target flat for a moment, then spring back. */
  squash(t: Phaser.GameObjects.Components.Transform & Phaser.GameObjects.GameObject, amount = 0.25): void {
    const sx = (t as unknown as { scaleX: number }).scaleX > 0 ? 1 : -1;
    this.scene.tweens.killTweensOf(t);
    t.setScale(sx * (1 + amount), 1 - amount);
    this.scene.tweens.add({ targets: t, scaleX: sx, scaleY: 1, duration: 140, ease: 'Back.easeOut' });
  }

  /** Damage number that hops up from the target. */
  number(x: number, y: number, value: number, resonant: boolean, blocked = false): void {
    const color = blocked ? '#9a86c4' : resonant ? '#f2c14e' : '#f4ecff';
    const t = this.scene.add.text(x + (Math.random() - 0.5) * 8, y, `${Math.max(1, Math.round(value))}`, {
      fontFamily: 'monospace', fontSize: resonant ? '10px' : '8px', color, stroke: '#0b0716', strokeThickness: 2,
    }).setOrigin(0.5).setDepth(6000);
    this.scene.tweens.add({ targets: t, y: y - 10, duration: 160, ease: 'Quad.easeOut' });
    this.scene.tweens.add({ targets: t, alpha: 0, delay: 360, duration: 220, onComplete: () => t.destroy() });
  }
}
