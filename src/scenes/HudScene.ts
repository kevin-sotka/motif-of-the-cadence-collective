import Phaser from 'phaser';
import { GAME_H, GAME_W } from '../config';
import { touchState } from '../input/Controls';
import type { FernmouthScene } from './FernmouthScene';

interface TouchButton {
  id: string;
  x: number;
  y: number;
  r: number;
  label: string;
}

const TEXT = { fontFamily: 'monospace', fontSize: '8px', color: '#f4ecff' };

/** HUD plus the iPad touch overlay. Reads game state every frame. */
export class HudScene extends Phaser.Scene {
  private g!: Phaser.GameObjects.Graphics;
  private game$!: FernmouthScene;
  private toastText!: Phaser.GameObjects.Text;
  private toastUntil = 0;
  private labels: Phaser.GameObjects.Text[] = [];
  private bossLabel!: Phaser.GameObjects.Text;
  private centerText!: Phaser.GameObjects.Text;
  private hintText!: Phaser.GameObjects.Text;
  private buttons: TouchButton[] = [];
  private stickPointer: number | null = null;
  private stickOrigin = new Phaser.Math.Vector2();
  private stickNow = new Phaser.Math.Vector2();
  private paused = false;

  constructor() {
    super('Hud');
  }

  create(): void {
    this.game$ = this.scene.get('Fernmouth') as FernmouthScene;
    this.g = this.add.graphics();
    this.toastText = this.add.text(GAME_W / 2, 64, '', { ...TEXT, align: 'center', wordWrap: { width: 420 } })
      .setOrigin(0.5, 0).setAlpha(0);
    this.bossLabel = this.add.text(GAME_W / 2, 30, 'CANTOR VELL', TEXT).setOrigin(0.5, 0).setVisible(false);
    this.centerText = this.add.text(GAME_W / 2, GAME_H / 2, '', { ...TEXT, fontSize: '10px', align: 'center' })
      .setOrigin(0.5).setVisible(false);
    this.hintText = this.add.text(GAME_W / 2, GAME_H - 30, '', { ...TEXT, color: '#f2c14e', align: 'center' })
      .setOrigin(0.5).setVisible(false);
    this.labels = this.game$.members.map((m, i) =>
      this.add.text(8 + i * 44, 4, `${i + 1} ${m.def.name}`, { ...TEXT, fontSize: '7px' }));

    this.paused = false;
    this.data.set('touchLabels', false);
    this.events.off('paused');
    this.events.on('paused', () => {
      this.paused = true;
      this.centerText.setText('Paused\nPress Esc, Start, or tap to resume').setVisible(true);
    });
    this.input.keyboard?.on('keydown-ESC', () => this.resume());
    this.input.gamepad?.on('down', (_pad: unknown, button: Phaser.Input.Gamepad.Button) => {
      if (button.index === 9) this.resume();
    });

    this.setupTouch();
  }

  private resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.centerText.setVisible(false);
    this.scene.resume('Fernmouth');
  }

  // ---------------------------------------------------------------- touch

  private setupTouch(): void {
    this.input.addPointer(3);
    this.buttons = [
      { id: 'attack', x: GAME_W - 52, y: GAME_H - 56, r: 26, label: 'HIT' },
      { id: 'dash', x: GAME_W - 108, y: GAME_H - 28, r: 18, label: 'DASH' },
      { id: 'ability1', x: GAME_W - 106, y: GAME_H - 86, r: 17, label: '1' },
      { id: 'ability2', x: GAME_W - 64, y: GAME_H - 118, r: 17, label: '2' },
      { id: 'encore', x: GAME_W - 28, y: GAME_H - 140, r: 18, label: 'ENC' },
      { id: 'pause', x: GAME_W - 14, y: 14, r: 9, label: 'II' },
    ];
    // Swap buttons sit on the member portraits along the top.
    for (let i = 0; i < 4; i++) this.buttons.push({ id: `swap${i}`, x: 26 + i * 44, y: 14, r: 14, label: '' });

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (p.wasTouch) touchState.enabled = true;
      if (!touchState.enabled) return;
      if (this.paused) { this.resume(); return; }
      const hit = this.buttons.find((b) => Phaser.Math.Distance.Between(p.x, p.y, b.x, b.y) <= b.r + 4);
      if (hit) {
        touchState.queued.add(hit.id);
        return;
      }
      if (p.x < GAME_W / 2 && this.stickPointer === null) {
        this.stickPointer = p.id;
        this.stickOrigin.set(p.x, p.y);
        this.stickNow.set(p.x, p.y);
      }
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (p.id !== this.stickPointer) return;
      this.stickNow.set(p.x, p.y);
      const v = this.stickNow.clone().subtract(this.stickOrigin);
      const max = 34;
      if (v.length() > max) v.setLength(max);
      touchState.move.set(v.x / max, v.y / max);
    });
    const release = (p: Phaser.Input.Pointer) => {
      if (p.id !== this.stickPointer) return;
      this.stickPointer = null;
      touchState.move.set(0, 0);
    };
    this.input.on('pointerup', release);
    this.input.on('pointerupoutside', release);
  }

  // ---------------------------------------------------------------- draw

  update(time: number): void {
    const s = this.game$;
    const g = this.g;
    g.clear();

    // Toasts, one at a time
    if (time > this.toastUntil && s.toastQueue.length) {
      const msg = s.toastQueue.shift()!;
      this.toastText.setText(msg).setAlpha(1);
      this.toastUntil = time + 1400 + msg.length * 35;
      this.tweens.add({ targets: this.toastText, alpha: 0, delay: this.toastUntil - time - 300, duration: 300 });
    }

    // Band portraits with HP bars
    s.members.forEach((m, i) => {
      const x = 6 + i * 44;
      const activeM = i === s.active;
      g.fillStyle(0x0b0716, 0.75).fillRect(x, 2, 42, 24);
      g.lineStyle(1, activeM ? 0xf2c14e : 0x3a2a5a).strokeRect(x, 2, 42, 24);
      g.fillStyle(m.def.color, m.hp > 0 ? 1 : 0.25).fillRect(x + 3, 13, 8, 8);
      const pct = m.hp / m.def.maxHp;
      g.fillStyle(0x2a1747).fillRect(x + 14, 16, 25, 4);
      g.fillStyle(pct > 0.35 ? 0x6ff2d6 : 0xff4b3e).fillRect(x + 14, 16, 25 * pct, 4);
      this.labels[i].setColor(m.hp > 0 ? (activeM ? '#f2c14e' : '#f4ecff') : '#5a4a7a');
    });

    // Ability cooldowns for the active member
    const now = s.time.now;
    const m = s.current;
    const slots: { key: 'basic' | 'ability1' | 'ability2'; locked: boolean }[] = [
      { key: 'basic' as const, locked: false },
      { key: 'ability1' as const, locked: false },
      { key: 'ability2' as const, locked: !m.ability2Unlocked },
    ];
    slots.forEach((slot, i) => {
      const x = 8 + i * 18;
      const y = GAME_H - 22;
      g.fillStyle(0x0b0716, 0.8).fillRect(x, y, 14, 14);
      g.lineStyle(1, slot.locked ? 0x3a2a5a : m.def.color).strokeRect(x, y, 14, 14);
      const left = Math.max(0, m.ready[slot.key] - now) / m.cd[slot.key];
      if (!slot.locked && left > 0) g.fillStyle(0x000000, 0.65).fillRect(x, y + 14 * (1 - left), 14, 14 * left);
      if (slot.locked) g.lineStyle(1, 0x5a4a7a).lineBetween(x + 2, y + 2, x + 12, y + 12);
    });

    // Encore meter
    const ex = 70;
    const ey = GAME_H - 14;
    g.fillStyle(0x0b0716, 0.8).fillRect(ex, ey, 120, 6);
    const full = s.encore >= 100;
    g.fillStyle(full ? (Math.floor(time / 150) % 2 ? 0xf4ecff : 0xf2c14e) : 0xf2a65a).fillRect(ex, ey, 120 * (s.encore / 100), 6);
    g.lineStyle(1, 0x5b3a8c).strokeRect(ex, ey, 120, 6);

    // Metronome: a pulse that peaks on every beat
    const phase = s.clock.phase();
    const beatInBar = ((s.clock.beatIndex % 4) + 4) % 4;
    const mx = GAME_W - 40;
    const my = 14;
    for (let i = 0; i < 4; i++) {
      const lit = i === beatInBar;
      // A tempo change is coming: the lit dot turns red (rush) or ice blue (drag).
      const litColor = s.tempoWarn === null ? 0xf2c14e : s.tempoWarn > 96 ? 0xff4b3e : 0x9fe8ff;
      g.fillStyle(lit ? litColor : 0x3a2a5a, lit ? 1 - phase * 0.7 : 1).fillCircle(mx - 30 + i * 8, my, lit ? 3 : 2);
    }
    if (s.groove >= 3) g.lineStyle(1, 0xf2c14e, 1 - phase).strokeCircle(mx - 18, my, 14 + phase * 4);

    // Boss bar
    const boss = s.boss;
    this.bossLabel.setVisible(!!boss);
    if (boss) {
      this.bossLabel.setText(`CANTOR VELL  ${'I'.repeat(boss.phase)}${boss.exposed ? '  EXPOSED' : ''}`);
      g.fillStyle(0x0b0716, 0.85).fillRect(GAME_W / 2 - 80, 40, 160, 6);
      g.fillStyle(0xd9c8f0).fillRect(GAME_W / 2 - 80, 40, 160 * Math.max(0, boss.hp / boss.maxHp), 6);
      // Phase lines at 66% and 33%
      g.fillStyle(0x0b0716).fillRect(GAME_W / 2 - 80 + 160 * 0.33, 40, 1, 6).fillRect(GAME_W / 2 - 80 + 160 * 0.66, 40, 1, 6);
      if (boss.shield > 0) g.fillStyle(0x9fe8ff).fillRect(GAME_W / 2 - 80, 47, 160 * (boss.shield / boss.maxShield), 2);
    }

    // Context hints
    let hint = '';
    if (s.stage === 'campfire') {
      hint = s.inputSource === 'touch' ? 'Tap HIT to charge with Zorath, or DASH to sneak with Erynn'
        : s.inputSource === 'gamepad' ? 'X: charge with Zorath    A: sneak with Erynn'
          : 'J: charge with Zorath    K: sneak with Erynn';
    }
    this.hintText.setText(hint).setVisible(!!hint);
    if (s.stage === 'gameover' || s.stage === 'victory') {
      g.fillStyle(0x05030f, 0.5).fillRect(0, 0, GAME_W, GAME_H);
    }

    if (touchState.enabled) this.drawTouch(g, s.encore >= 100);
  }

  private drawTouch(g: Phaser.GameObjects.Graphics, encoreReady: boolean): void {
    this.buttons.forEach((b) => {
      if (b.id.startsWith('swap')) return;
      if (b.id === 'encore' && !encoreReady) return;
      g.fillStyle(b.id === 'encore' ? 0xf2c14e : 0xf4ecff, b.id === 'encore' ? 0.5 : 0.15).fillCircle(b.x, b.y, b.r);
      g.lineStyle(1, 0xf4ecff, 0.5).strokeCircle(b.x, b.y, b.r);
    });
    if (this.stickPointer !== null) {
      g.lineStyle(1, 0xf4ecff, 0.4).strokeCircle(this.stickOrigin.x, this.stickOrigin.y, 34);
      const v = this.stickNow.clone().subtract(this.stickOrigin);
      if (v.length() > 34) v.setLength(34);
      g.fillStyle(0xf4ecff, 0.35).fillCircle(this.stickOrigin.x + v.x, this.stickOrigin.y + v.y, 9);
    }
    // Button labels drawn once and cached
    if (!this.data.get('touchLabels')) {
      this.data.set('touchLabels', true);
      this.buttons.forEach((b) => {
        if (!b.label) return;
        const t = this.add.text(b.x, b.y, b.label, { ...TEXT, fontSize: '7px' }).setOrigin(0.5).setAlpha(0.8);
        if (b.id === 'encore') this.data.set('encoreLabel', t);
      });
    }
    const enc = this.data.get('encoreLabel') as Phaser.GameObjects.Text | undefined;
    enc?.setVisible(encoreReady);
  }
}
