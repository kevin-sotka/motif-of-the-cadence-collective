import Phaser from 'phaser';
import { GAME_H, GAME_W } from '../config';
import { inputStatus, touchState } from '../input/Controls';
import type { FernmouthScene } from './FernmouthScene';
import { getVoice, type Voice } from '../audio/Voice';

/** Subtitle name colors, matched to each speaker's palette. */
const SPEAKER_COLOR: Record<string, string> = {
  ZORATH: '#e8553a', LIORA: '#f2c14e', ERYNN: '#3fc1c9', TAVIAN: '#8b6cf0',
  VELL: '#cfeefc', ODALIE: '#f2a65a', PIP: '#6ff2d6', HUSHGUARD: '#9a86c4', ARCHER: '#9a86c4',
};

interface TouchButton {
  id: string;
  x: number;
  y: number;
  r: number;
  label: string;
}

const TEXT = { fontFamily: 'monospace', fontSize: '8px', color: '#f4ecff' };
const STICK_RADIUS = 36;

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
  private subName!: Phaser.GameObjects.Text;
  private subText!: Phaser.GameObjects.Text;
  private voice!: Voice;
  private buttons: TouchButton[] = [];
  private stickPointer: number | null = null;
  private stickOrigin = new Phaser.Math.Vector2();
  private stickNow = new Phaser.Math.Vector2();
  private paused = false;
  /** When each touch button was last pressed, for a brief highlight. */
  private pressedAt = new Map<string, number>();
  private touchLabels: Phaser.GameObjects.Text[] = [];
  private encoreLabel?: Phaser.GameObjects.Text;
  private muteLabel?: Phaser.GameObjects.Text;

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
    this.voice = getVoice(this.game$.clock);
    this.subText = this.add.text(GAME_W / 2, GAME_H - 44, '', { ...TEXT, fontSize: '9px', align: 'center', wordWrap: { width: 440 } })
      .setOrigin(0.5, 1).setVisible(false);
    this.subName = this.add.text(GAME_W / 2, 0, '', { ...TEXT, fontSize: '8px' }).setOrigin(0.5, 1).setVisible(false);
    this.hintText = this.add.text(GAME_W / 2, GAME_H - 30, '', { ...TEXT, color: '#f2c14e', align: 'center' })
      .setOrigin(0.5).setVisible(false);
    this.labels = this.game$.members.map((m, i) =>
      this.add.text(8 + i * 44, 4, `${i + 1} ${m.def.name}`, { ...TEXT, fontSize: '7px' }));

    this.paused = false;
    this.events.off('paused');
    this.events.on('paused', (message?: string) => {
      this.paused = true;
      const how = inputStatus.lastSource === 'touch' ? 'Tap to resume'
        : inputStatus.lastSource === 'gamepad' ? 'Press Start to resume' : 'Press Esc to resume';
      this.centerText.setText(message ?? `Paused\n${how}`).setVisible(true);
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
    // Sized for thumbs: at 640x360 on an 11 inch iPad one game pixel is about 1.8 screen points.
    this.buttons = [
      { id: 'attack', x: GAME_W - 56, y: GAME_H - 58, r: 28, label: 'HIT' },
      { id: 'dash', x: GAME_W - 118, y: GAME_H - 30, r: 20, label: 'DASH' },
      { id: 'ability1', x: GAME_W - 114, y: GAME_H - 90, r: 19, label: '1' },
      { id: 'ability2', x: GAME_W - 70, y: GAME_H - 126, r: 19, label: '2' },
      { id: 'encore', x: GAME_W - 26, y: GAME_H - 150, r: 20, label: 'ENC' },
      { id: 'pause', x: GAME_W - 16, y: 16, r: 13, label: 'II' },
      { id: 'mute', x: GAME_W - 16, y: 46, r: 11, label: 'SND' },
    ];
    // Swap buttons sit on the member portraits along the top.
    for (let i = 0; i < 4; i++) this.buttons.push({ id: `swap${i}`, x: 27 + i * 44, y: 14, r: 16, label: '' });

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (p.wasTouch) {
        touchState.enabled = true;
        inputStatus.lastSource = 'touch';
      }
      if (!touchState.enabled || !p.wasTouch) {
        if (this.paused && p.wasTouch === false) this.resume();
        return;
      }
      if (this.paused) { this.resume(); return; }
      // Nearest button within a forgiving radius, so a slightly-off thumb still lands.
      let hit: TouchButton | undefined;
      let best = Infinity;
      for (const b of this.buttons) {
        if (b.id === 'encore' && this.game$.encore < 100) continue;
        const d = Phaser.Math.Distance.Between(p.x, p.y, b.x, b.y);
        if (d <= b.r + 8 && d - b.r < best) { best = d - b.r; hit = b; }
      }
      if (hit) {
        touchState.queued.add(hit.id);
        this.pressedAt.set(hit.id, this.time.now);
        return;
      }
      if (p.x < GAME_W * 0.55 && this.stickPointer === null) {
        this.stickPointer = p.id;
        this.stickOrigin.set(p.x, p.y);
        this.stickNow.set(p.x, p.y);
      }
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (p.id !== this.stickPointer) return;
      this.stickNow.set(p.x, p.y);
      const v = this.stickNow.clone().subtract(this.stickOrigin);
      const max = STICK_RADIUS;
      // Floating stick: the base follows the thumb, so reversing direction is instant.
      if (v.length() > max) {
        const over = v.clone().setLength(v.length() - max);
        this.stickOrigin.add(over);
        v.setLength(max);
      }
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
    this.hintText.setText(hint).setVisible(!!hint && (s.stage !== 'campfire' || s.campfireReady));

    // Subtitles for whoever is speaking.
    const sub = this.voice.subtitle;
    const showSub = !!sub && performance.now() < sub.until;
    this.subText.setVisible(showSub);
    this.subName.setVisible(showSub && sub!.speaker !== 'CARD');
    if (showSub) {
      const card = sub!.speaker === 'CARD';
      if (this.subText.text !== sub!.text) this.subText.setText(sub!.text);
      this.subText.setColor(card ? '#f2c14e' : '#f4ecff').setY(card ? GAME_H / 2 + 20 : GAME_H - 44);
      const name = sub!.speaker.charAt(0) + sub!.speaker.slice(1).toLowerCase();
      this.subName.setText(name).setColor(SPEAKER_COLOR[sub!.speaker] ?? '#f4ecff').setY(this.subText.y - this.subText.height - 1);
      const w = this.subText.width + 12, h = this.subText.height + (card ? 6 : 16);
      g.fillStyle(0x05030f, 0.72).fillRect(GAME_W / 2 - w / 2, this.subText.y - h + 3, w, h);
    }
    if (s.stage === 'gameover' || s.stage === 'victory') {
      g.fillStyle(0x05030f, 0.5).fillRect(0, 0, GAME_W, GAME_H);
    }

    // A lost touchend (notification, system gesture) must not leave the hero walking forever.
    if (this.stickPointer !== null) {
      const p = this.input.manager.pointers.find((ptr) => ptr.id === this.stickPointer);
      if (!p || !p.isDown) { this.stickPointer = null; touchState.move.set(0, 0); }
    }
    const showTouch = touchState.enabled && inputStatus.lastSource === 'touch';
    this.touchLabels.forEach((t) => t.setVisible(showTouch));
    if (showTouch) this.drawTouch(g, s.encore >= 100, time);
    else this.encoreLabel?.setVisible(false);
  }

  private drawTouch(g: Phaser.GameObjects.Graphics, encoreReady: boolean, time: number): void {
    const s = this.game$;
    const m = s.current;
    const now = s.time.now;
    this.buttons.forEach((b) => {
      if (b.id.startsWith('swap')) return;
      if (b.id === 'encore' && !encoreReady) return;
      const lit = time - (this.pressedAt.get(b.id) ?? -1e9) < 120;
      const base = b.id === 'encore' ? 0.5 : 0.15;
      g.fillStyle(b.id === 'encore' ? 0xf2c14e : 0xf4ecff, lit ? 0.55 : base).fillCircle(b.x, b.y, b.r);
      g.lineStyle(1, 0xf4ecff, 0.5).strokeCircle(b.x, b.y, b.r);
      // Cooldown sweep on the ability buttons, and a slash when ability 2 is still locked.
      const slot = b.id === 'attack' ? 'basic' : b.id === 'ability1' || b.id === 'ability2' ? b.id : null;
      if (slot) {
        const left = Math.max(0, m.ready[slot] - now) / m.cd[slot];
        if (left > 0) {
          g.fillStyle(0x05030f, 0.55);
          g.slice(b.x, b.y, b.r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left, false).fillPath();
        }
        if (slot === 'ability2' && !m.ability2Unlocked) {
          g.lineStyle(2, 0x5a4a7a, 0.9).lineBetween(b.x - b.r * 0.6, b.y - b.r * 0.6, b.x + b.r * 0.6, b.y + b.r * 0.6);
        }
      }
    });
    if (this.stickPointer !== null) {
      g.lineStyle(1, 0xf4ecff, 0.4).strokeCircle(this.stickOrigin.x, this.stickOrigin.y, STICK_RADIUS);
      const v = this.stickNow.clone().subtract(this.stickOrigin);
      if (v.length() > STICK_RADIUS) v.setLength(STICK_RADIUS);
      g.fillStyle(0xf4ecff, 0.35).fillCircle(this.stickOrigin.x + v.x, this.stickOrigin.y + v.y, 10);
    } else if (now < 15000) {
      // Early on, show where the stick lives.
      g.lineStyle(1, 0xf4ecff, 0.18).strokeCircle(90, GAME_H - 90, STICK_RADIUS);
    }
    // Button labels are made once.
    if (!this.touchLabels.length) {
      this.buttons.forEach((b) => {
        if (!b.label) return;
        const t = this.add.text(b.x, b.y, b.label, { ...TEXT, fontSize: '7px' }).setOrigin(0.5).setAlpha(0.8);
        if (b.id === 'encore') this.encoreLabel = t;
        if (b.id === 'mute') this.muteLabel = t;
        this.touchLabels.push(t);
      });
    }
    this.encoreLabel?.setVisible(encoreReady);
    this.muteLabel?.setText(s.muted ? 'OFF' : 'SND');
  }
}
