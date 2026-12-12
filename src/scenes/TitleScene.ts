import Phaser from 'phaser';
import { GAME_W, FERNMOUTH_BPM } from '../config';
import { getClock } from '../audio/BeatClock';
import { touchState } from '../input/Controls';

export class TitleScene extends Phaser.Scene {
  private started = false;

  constructor() {
    super('Title');
  }

  create(): void {
    this.started = false;
    this.cameras.main.setBackgroundColor(0x0b0716);
    const logo = this.add.image(GAME_W / 2, 140, 'logo');
    logo.setDisplaySize(200, 200);
    const prompt = this.add.text(GAME_W / 2, 272, 'Press any button or tap to start', {
      fontFamily: 'monospace', fontSize: '10px', color: '#f4ecff',
    }).setOrigin(0.5);
    this.add.text(GAME_W / 2, 294, 'Greybox build: Fernmouth slice', {
      fontFamily: 'monospace', fontSize: '8px', color: '#9a86c4',
    }).setOrigin(0.5);
    this.tweens.add({ targets: prompt, alpha: 0.3, yoyo: true, repeat: -1, duration: 625 });

    const go = (touch: boolean) => {
      if (this.started) return;
      this.started = true;
      if (touch) touchState.enabled = true;
      // Starting audio inside the gesture is what unlocks sound on iPad Safari.
      const clock = getClock(FERNMOUTH_BPM);
      clock.start();
      // Samples are still loading on the first press, so this beeps; later presses get the chime.
      clock.cue('ui-confirm', 0.7, [1046, 0.08, 'sine', 0.08]);
      this.registry.set('checkpoint', 'dock');
      this.scene.start('Fernmouth');
    };
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => go(p.wasTouch));
    this.input.keyboard?.on('keydown', () => go(false));
    this.input.gamepad?.on('down', () => go(false));
  }
}
