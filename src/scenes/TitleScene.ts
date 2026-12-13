import Phaser from 'phaser';
import { GAME_W, FERNMOUTH_BPM } from '../config';
import { getClock } from '../audio/BeatClock';
import { connectedPads, inputStatus, isTouchDevice, touchState } from '../input/Controls';

export class TitleScene extends Phaser.Scene {
  private started = false;
  /** The title theme is playing, so the next press starts the game. */
  private themeOn = false;

  constructor() {
    super('Title');
  }

  create(): void {
    this.started = false;
    this.themeOn = false;
    this.cameras.main.setBackgroundColor(0x0b0716);
    const logo = this.add.image(GAME_W / 2, 140, 'logo');
    logo.setDisplaySize(200, 200);
    // Create the clock now so its gesture listeners are ready before the first tap.
    const clock = getClock(FERNMOUTH_BPM);
    clock.music.preload('motif-title-theme');
    // Sound is already allowed (a return visit in some browsers, or coming back from the game).
    if (clock.audible) {
      clock.start();
      clock.music.play('motif-title-theme', { mix: 1 });
      this.themeOn = true;
    }
    const promptText = isTouchDevice ? 'Tap to start (or press any button on a controller)' : 'Press any key or controller button to start';
    const prompt = this.add.text(GAME_W / 2, 272, promptText, {
      fontFamily: 'monospace', fontSize: '10px', color: '#f4ecff',
    }).setOrigin(0.5);
    this.add.text(GAME_W / 2, 294, 'Fernmouth slice', {
      fontFamily: 'monospace', fontSize: '8px', color: '#9a86c4',
    }).setOrigin(0.5);
    this.tweens.add({ targets: prompt, alpha: 0.3, yoyo: true, repeat: -1, duration: 625 });

    const go = (source: 'touch' | 'keyboard' | 'gamepad') => {
      if (this.started) return;
      if (source === 'touch') touchState.enabled = true;
      inputStatus.lastSource = source;
      // Starting audio inside the gesture is what unlocks sound on iPad Safari (touchend, not touchstart).
      clock.start();
      // The first tap or key turns the sound on and brings in the title theme; the next one plays.
      // A controller press cannot turn sound on, so it goes straight in as before.
      if (!this.themeOn && source !== 'gamepad' && clock.music.has('motif-title-theme')) {
        this.themeOn = true;
        clock.music.play('motif-title-theme', { mix: 1 });
        prompt.setText(isTouchDevice ? 'Tap again to play' : 'Press any key to play');
        return;
      }
      this.started = true;
      // Samples are still loading on the first press, so this beeps; later presses get the chime.
      clock.cue('ui-confirm', 0.7, [1046, 0.08, 'sine', 0.08]);
      this.registry.set('checkpoint', 'dock');
      this.scene.start('Fernmouth');
    };
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => go(p.wasTouch ? 'touch' : 'keyboard'));
    this.input.keyboard?.on('keydown', () => go('keyboard'));
    this.input.gamepad?.on('down', () => go('gamepad'));
    this.go = go;
  }

  private go?: (source: 'touch' | 'keyboard' | 'gamepad') => void;

  /** Safari only reports a pad after its first press, which can arrive without a 'down' event. Poll as a backup. */
  update(): void {
    if (this.started) return;
    // Drain the beat queue while the title theme plays, so the game does not start with a backlog of beats.
    getClock(FERNMOUTH_BPM).update();
    if (connectedPads(this).some((pad) => pad.buttons.some((b) => b.pressed))) this.go?.('gamepad');
  }
}
