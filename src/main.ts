import Phaser from 'phaser';
import './input/phaserPatches';
import { GAME_H, GAME_W, PALETTE } from './config';
import { BootScene } from './scenes/BootScene';
import { TitleScene } from './scenes/TitleScene';
import { FernmouthScene } from './scenes/FernmouthScene';
import { HudScene } from './scenes/HudScene';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: GAME_W,
  height: GAME_H,
  backgroundColor: PALETTE.night,
  pixelArt: true,
  roundPixels: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  input: { gamepad: true, activePointers: 4 },
  physics: { default: 'arcade', arcade: { debug: false } },
  scene: [BootScene, TitleScene, FernmouthScene, HudScene],
});

// Handy for debugging in the browser console.
(window as unknown as { motif: Phaser.Game }).motif = game;
