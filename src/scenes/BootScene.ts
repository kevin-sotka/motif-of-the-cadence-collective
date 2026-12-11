import Phaser from 'phaser';
import { BAND } from '../data/band';
import { TILE } from '../config';

/** Builds every greybox texture in code, so the slice runs with zero art. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    this.load.image('logo', 'assets/images/ui/icon.png');
  }

  create(): void {
    this.makeTileset();
    const g = this.add.graphics();

    // Band members: colored blocks with a lighter "instrument" stripe.
    BAND.forEach((m) => {
      g.clear();
      g.fillStyle(0x140c22).fillRect(0, 0, 14, 14);
      g.fillStyle(m.color).fillRect(1, 1, 12, 12);
      g.fillStyle(0xffffff, 0.35).fillRect(2, 8, 10, 2);
      g.fillStyle(0x140c22).fillRect(4, 3, 2, 2).fillRect(8, 3, 2, 2);
      g.generateTexture(`member-${m.id}`, 14, 14);
    });

    // Enemies
    g.clear();
    g.fillStyle(0x1a1820).fillRect(0, 0, 14, 14);
    g.fillStyle(0x4a4752).fillRect(1, 1, 12, 12);
    g.fillStyle(0xff4b3e).fillRect(3, 4, 8, 2);
    g.generateTexture('enemy-hushguard', 14, 14);

    g.clear();
    g.fillStyle(0x1a1820).fillRect(0, 0, 12, 12);
    g.fillStyle(0x6b6775).fillRect(1, 1, 10, 10);
    g.fillStyle(0xff4b3e).fillRect(5, 3, 2, 2);
    g.fillStyle(0x9fe8ff).fillRect(1, 8, 10, 1);
    g.generateTexture('enemy-archer', 12, 12);

    g.clear();
    g.fillStyle(0xcfeefc, 0.5).fillCircle(5, 5, 5);
    g.fillStyle(0xffffff).fillCircle(5, 5, 2);
    g.generateTexture('enemy-wisp', 10, 10);

    // Cantor Vell
    g.clear();
    g.fillStyle(0x1b1030).fillRect(0, 0, 32, 40);
    g.fillStyle(0xd9c8f0).fillRect(2, 2, 28, 36);
    g.fillStyle(0x8a6cc0).fillRect(2, 22, 28, 16);
    g.fillStyle(0x1b1030).fillRect(9, 9, 4, 3).fillRect(19, 9, 4, 3);
    g.fillStyle(0xff4b3e).fillCircle(16, 17, 3);
    g.generateTexture('boss-vell', 32, 40);

    // Projectiles and props
    g.clear();
    g.fillStyle(0xcfeefc).fillRect(0, 0, 6, 6);
    g.fillStyle(0xffffff).fillRect(2, 2, 2, 2);
    g.generateTexture('bolt-enemy', 6, 6);

    g.clear();
    g.fillStyle(0xf2c14e).fillCircle(3, 3, 3);
    g.generateTexture('bolt-player', 6, 6);

    g.clear();
    g.fillStyle(0x8b6cf0).fillCircle(7, 7, 7);
    g.fillStyle(0xffffff, 0.5).fillRect(3, 6, 8, 2);
    g.generateTexture('buoy', 14, 14);

    g.clear();
    g.fillStyle(0xcfeefc, 0.8).fillRect(0, 0, 12, 12);
    g.fillStyle(0xffffff).fillRect(3, 3, 6, 4);
    g.generateTexture('choir-glass', 12, 12);

    g.clear();
    g.fillStyle(0x2fa36b).fillRect(0, 0, 12, 12);
    g.fillStyle(0x6ff2d6).fillRect(3, 3, 6, 4);
    g.generateTexture('choir-free', 12, 12);

    g.clear();
    g.fillStyle(0x7a4a1c).fillRect(0, 0, 24, 24);
    g.fillStyle(0xc98a3a).fillTriangle(12, 2, 3, 20, 21, 20);
    g.fillStyle(0xf2c14e).fillCircle(12, 20, 3);
    g.generateTexture('rootbell', 24, 24);

    g.clear();
    g.fillStyle(0x3a2412).fillRect(2, 10, 12, 4);
    g.fillStyle(0xf2a65a).fillTriangle(8, 0, 3, 11, 13, 11);
    g.fillStyle(0xfff0b0).fillTriangle(8, 4, 6, 11, 10, 11);
    g.generateTexture('campfire', 16, 16);

    g.destroy();
    this.scene.start('Title');
  }

  private makeTileset(): void {
    const tex = this.textures.createCanvas('tiles', TILE * 7, TILE)!;
    const ctx = tex.getContext();
    const fill = (i: number, color: string) => { ctx.fillStyle = color; ctx.fillRect(i * TILE, 0, TILE, TILE); };
    const dot = (i: number, x: number, y: number, w: number, h: number, color: string) => {
      ctx.fillStyle = color; ctx.fillRect(i * TILE + x, y, w, h);
    };
    // 0 water
    fill(0, '#14233f'); dot(0, 3, 5, 4, 1, '#1f3a5e'); dot(0, 10, 11, 4, 1, '#1f3a5e');
    // 1 mud
    fill(1, '#2e2a33'); dot(1, 4, 4, 1, 1, '#3c3743'); dot(1, 11, 9, 1, 1, '#3c3743');
    // 2 boardwalk
    fill(2, '#6b4a2e'); for (let y = 3; y < TILE; y += 5) dot(2, 0, y, TILE, 1, '#4a321e');
    // 3 root (solid)
    fill(3, '#1d3524'); dot(3, 2, 2, 12, 12, '#2a4b33'); dot(3, 5, 5, 6, 6, '#1d3524');
    // 4 glass
    fill(4, '#9fd2e8'); dot(4, 2, 2, 5, 1, '#e6f8ff'); dot(4, 8, 9, 6, 1, '#e6f8ff');
    // 5 closed gate
    fill(5, '#5a5566'); for (let x = 1; x < TILE; x += 4) dot(5, x, 0, 2, TILE, '#ff4b3e');
    // 6 glowing fern
    fill(6, '#2e2a33'); dot(6, 7, 3, 2, 10, '#2fa36b'); dot(6, 4, 6, 8, 2, '#6ff2d6');
    tex.refresh();
  }
}
