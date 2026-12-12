import Phaser from 'phaser';

/**
 * Cantor Vell, first boss. Three phases:
 * 1. Her sustained note glasses the floor in rings.
 * 2. She shields herself and calls Hushguard; only Resonant hits crack the shield.
 * 3. Her voice cracks: the tempo wavers and the rings come faster.
 */
export class Vell extends Phaser.Physics.Arcade.Sprite {
  hp = 600;
  readonly maxHp = 600;
  phase: 1 | 2 | 3 = 1;
  shield = 0;
  readonly maxShield = 6;
  shieldBroken = false;
  stunUntil = 0;
  private home: Phaser.Math.Vector2;
  private flashUntil = 0;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'boss-vell');
    scene.add.existing(this);
    scene.physics.add.existing(this);
    const body = this.body as Phaser.Physics.Arcade.Body;
    this.setOrigin(0.5, 1);
    body.setSize(40, 16);
    body.setOffset(12, 80);
    body.setImmovable(true);
    this.setDepth(y);
    this.home = new Phaser.Math.Vector2(x, y);
  }

  get stunned(): boolean {
    return this.scene.time.now < this.stunUntil;
  }

  flash(): void {
    this.flashUntil = this.scene.time.now + 90;
    this.setTintFill(0xffffff);
  }

  /** Recomputes the phase from HP. Returns the new phase if it changed. */
  updatePhase(): 2 | 3 | null {
    const pct = this.hp / this.maxHp;
    if (this.phase === 1 && pct <= 0.66) {
      this.phase = 2;
      this.shield = this.maxShield;
      return 2;
    }
    if (this.phase === 2 && pct <= 0.33) {
      this.phase = 3;
      this.shield = 0;
      return 3;
    }
    return null;
  }

  drift(time: number, player: Phaser.Math.Vector2): void {
    if (this.flashUntil && time > this.flashUntil) { this.clearTint(); this.flashUntil = 0; }
    if (this.shield > 0) this.setTint(0x9fe8ff);
    const body = this.body as Phaser.Physics.Arcade.Body;
    if (this.stunned) {
      body.setVelocity(0, 0);
      this.setAlpha(0.6 + 0.4 * Math.sin(time / 50));
      return;
    }
    this.setAlpha(1);
    // Hover in a slow figure eight around home, leaning toward the player.
    const t = time / 1600;
    const target = this.home.clone().add(new Phaser.Math.Vector2(Math.sin(t) * 80, Math.sin(t * 2) * 40));
    target.lerp(player, 0.15);
    const v = target.subtract(new Phaser.Math.Vector2(this.x, this.y)).scale(1.2);
    body.setVelocity(v.x, v.y);
  }
}
