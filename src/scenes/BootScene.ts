import Phaser from 'phaser';
import { BAND } from '../data/band';
import { TILE } from '../config';
import { STRIPS } from '../data/sprites';

/** Builds every greybox texture in code, so the slice runs with zero art. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    this.load.image('logo', 'assets/images/ui/icon.png');
    // Zorath's painted design sheet, snapped to 32 x 48 on the dusk palette.
    // Frames: 0 facing down, 1 three-quarter, 2 facing up, 3 combat stance. Kept as the reference pose set.
    this.load.spritesheet('zorath', 'assets/sprites/zorath-sheet.png', { frameWidth: 32, frameHeight: 48 });
    // Zorath's animation set. Walks are 4 frames of 32 x 48 (right is the left walk flipped).
    this.load.image('zorath-side', 'assets/sprites/zorath-side.png');
    for (const dir of ['down', 'up', 'left']) {
      this.load.spritesheet(`zorath-walk-${dir}`, `assets/sprites/zorath-walk-${dir}.png`, { frameWidth: 32, frameHeight: 48 });
    }
    // The chord slash is 48 x 64 at the same scale, with his feet 4 px above the bottom edge (room for the impact ring).
    this.load.spritesheet('zorath-attack-down', 'assets/sprites/zorath-attack-down.png', { frameWidth: 48, frameHeight: 64 });
    // Liora, Erynn and Tavian: design sheet (same four poses as Zorath's; 56 wide so the cast stance fits),
    // side view (48 x 48) and a down walk. All share one figure height, so poses do not jump in size.
    for (const id of ['liora', 'erynn', 'tavian']) {
      this.load.spritesheet(id, `assets/sprites/${id}-sheet.png`, { frameWidth: 56, frameHeight: 48 });
      this.load.image(`${id}-side`, `assets/sprites/${id}-side.png`);
      this.load.spritesheet(`${id}-walk-down`, `assets/sprites/${id}-walk-down.png`, { frameWidth: 32, frameHeight: 48 });
    }
    // Cantor Vell at boss scale (about 88 px tall): design sheet, side view, and one pose per phase.
    // Frames are wider than 64 so her staff and shield dome fit; all three share one scale.
    this.load.spritesheet('vell', 'assets/sprites/vell-sheet.png', { frameWidth: 72, frameHeight: 96 });
    this.load.image('vell-side', 'assets/sprites/vell-side.png');
    this.load.spritesheet('vell-phases', 'assets/sprites/vell-phases.png', { frameWidth: 96, frameHeight: 96 });
    // Painted props. Two-state props are two frames: 0 glassed or shut, 1 freed or open.
    this.load.spritesheet('rootbell-art', 'assets/props/rootbell.png', { frameWidth: 96, frameHeight: 112 });
    this.load.spritesheet('campfire-art', 'assets/props/campfire.png', { frameWidth: 32, frameHeight: 32 });
    this.load.spritesheet('frog-choir', 'assets/props/frog-choir.png', { frameWidth: 104, frameHeight: 56 });
    this.load.spritesheet('choir-gate', 'assets/props/choir-gate.png', { frameWidth: 80, frameHeight: 64 });
    this.load.image('stilt-house', 'assets/props/stilt-house.png');
    for (const k of ['barrel', 'crates', 'lantern-post', 'mooring-post', 'rope-coil', 'fishing-net', 'fern-large', 'fern-small', 'fern-glass', 'lily-pads']) {
      this.load.image(k, `assets/props/${k}.png`);
    }
    // Villagers (32 x 48). Pip: 0 to 2 hiding and whistling (a loop), 3 laughing.
    // Odalie: 0 glassed to the waist, 1 glassed with her head turned, 2 freed, 3 freed and laughing.
    this.load.spritesheet('pip', 'assets/sprites/pip-sheet.png', { frameWidth: 32, frameHeight: 48 });
    this.load.spritesheet('odalie', 'assets/sprites/odalie-sheet.png', { frameWidth: 32, frameHeight: 48 });
    this.load.image('well', 'assets/props/well.png');
    // The second animation pass and the enemies (src/data/sprites.ts).
    for (const s of STRIPS) this.load.spritesheet(s.key, `assets/sprites/${s.key}.png`, { frameWidth: s.w, frameHeight: s.h });
    this.load.spritesheet('glass-floor', 'assets/tiles/glass-floor.png', { frameWidth: 16, frameHeight: 16 });
    // The painted island, if it has been stitched. Without it the tile colors show.
    this.load.image('fernmouth-map', 'assets/maps/fernmouth.png');
    this.load.on('loaderror', () => undefined);
  }

  create(): void {
    this.makeTileset();
    this.makeOverlayTileset();
    for (const dir of ['down', 'up', 'left']) {
      const key = `zorath-walk-${dir}`;
      this.anims.create({ key, frames: this.anims.generateFrameNumbers(key, { start: 0, end: 3 }), frameRate: 8, repeat: -1 });
    }
    // Four frames across the cast pose window (ZORATH_ATTACK_MS in FernmouthScene).
    this.anims.create({ key: 'zorath-attack-down', frames: this.anims.generateFrameNumbers('zorath-attack-down', { start: 0, end: 3 }), frameRate: 14, repeat: 0 });
    for (const id of ['liora', 'erynn', 'tavian']) {
      const key = `${id}-walk-down`;
      this.anims.create({ key, frames: this.anims.generateFrameNumbers(key, { start: 0, end: 3 }), frameRate: 8, repeat: -1 });
    }
    for (const s of STRIPS) {
      if (!s.anim || !this.textures.exists(s.key)) continue;
      const { start, end, rate, loop } = s.anim;
      this.anims.create({ key: s.anim.key ?? s.key, frames: this.anims.generateFrameNumbers(s.key, { start, end }), frameRate: rate, repeat: loop ? -1 : 0 });
    }
    this.anims.create({ key: 'campfire-burn', frames: this.anims.generateFrameNumbers('campfire-art', { start: 0, end: 3 }), frameRate: 8, repeat: -1 });
    const g = this.add.graphics();

    // Band members: standing 3/4 figures, 16 x 24 (feet at the bottom edge).
    const HAIR: Record<string, number> = { zorath: 0x1a1420, liora: 0xf4e0a0, erynn: 0x24485a, tavian: 0x3a2a1a };
    BAND.forEach((m) => {
      g.clear();
      g.fillStyle(0x140c22).fillRect(4, 1, 8, 9).fillRect(2, 9, 12, 11).fillRect(3, 19, 4, 5).fillRect(9, 19, 4, 5);
      g.fillStyle(0xf0c8a0).fillRect(5, 3, 6, 6);
      g.fillStyle(HAIR[m.id]).fillRect(4, 1, 8, 3);
      g.fillStyle(0x140c22).fillRect(6, 5, 1, 2).fillRect(9, 5, 1, 2);
      g.fillStyle(m.color).fillRect(3, 10, 10, 9);
      g.fillStyle(0xffffff, 0.35).fillRect(3, 14, 10, 2);
      g.fillStyle(0x2a1d3a).fillRect(4, 19, 3, 4).fillRect(9, 19, 3, 4);
      g.generateTexture(`member-${m.id}-s`, 16, 24);
      this.doubled(`member-${m.id}`);
    });

    // Enemies (standing, feet at the bottom edge)
    g.clear();
    g.fillStyle(0x1a1820).fillRect(2, 0, 12, 22);
    g.fillStyle(0x4a4752).fillRect(3, 1, 10, 8).fillRect(3, 10, 10, 8);
    g.fillStyle(0xff4b3e).fillRect(4, 4, 8, 2);
    g.fillStyle(0x2e2c35).fillRect(4, 18, 3, 4).fillRect(9, 18, 3, 4);
    g.generateTexture('enemy-hushguard-s', 16, 22);
    this.doubled('enemy-hushguard');

    g.clear();
    g.fillStyle(0x1a1820).fillRect(2, 0, 10, 20);
    g.fillStyle(0x6b6775).fillRect(3, 1, 8, 7).fillRect(3, 9, 8, 7);
    g.fillStyle(0xff4b3e).fillRect(6, 3, 2, 2);
    g.fillStyle(0x9fe8ff).fillRect(3, 12, 8, 1);
    g.fillStyle(0x3a3842).fillRect(4, 16, 2, 4).fillRect(8, 16, 2, 4);
    g.generateTexture('enemy-archer-s', 14, 20);
    this.doubled('enemy-archer');

    g.clear();
    g.fillStyle(0xcfeefc, 0.5).fillCircle(5, 5, 5);
    g.fillStyle(0xffffff).fillCircle(5, 5, 2);
    g.generateTexture('enemy-wisp', 10, 10);

    // Cantor Vell, 32 x 48
    g.clear();
    g.fillStyle(0x1b1030).fillRect(6, 0, 20, 18).fillRect(2, 16, 28, 32);
    g.fillStyle(0xd9c8f0).fillRect(8, 2, 16, 14);
    g.fillStyle(0x1b1030).fillRect(11, 7, 3, 2).fillRect(18, 7, 3, 2);
    g.fillStyle(0xff4b3e).fillCircle(16, 12, 2);
    g.fillStyle(0x8a6cc0).fillRect(4, 18, 24, 29);
    g.fillStyle(0xd9c8f0).fillRect(14, 18, 4, 29);
    g.generateTexture('boss-vell-s', 32, 48);
    this.doubled('boss-vell');

    // Root block: 16 px top surface plus a 24 px front face (taller than a 48 px character's waist).
    g.clear();
    g.fillStyle(0x2a4b33).fillRect(0, 0, 16, 16);
    g.fillStyle(0x36613f).fillRect(2, 2, 12, 4);
    g.fillStyle(0x1a2e20).fillRect(0, 16, 16, 24);
    g.fillStyle(0x12211a).fillRect(3, 16, 2, 24).fillRect(10, 16, 2, 24);
    g.generateTexture('root-block', 16, 40);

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
    g.generateTexture('choir-glass', 12, 14);

    g.clear();
    g.fillStyle(0x2fa36b).fillRect(0, 0, 12, 12);
    g.fillStyle(0x6ff2d6).fillRect(3, 3, 6, 4);
    g.generateTexture('choir-free', 12, 14);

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

  /** Greybox figures are drawn at half size, then doubled to the locked 32 x 48 scale. */
  private doubled(key: string): void {
    const src = this.textures.get(`${key}-s`).getSourceImage() as HTMLCanvasElement | HTMLImageElement;
    const tex = this.textures.createCanvas(key, src.width * 2, src.height * 2)!;
    const ctx = tex.getContext();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(src, 0, 0, src.width * 2, src.height * 2);
    tex.refresh();
  }

  /**
   * Over the painted island the tile layer only shows what changes in play:
   * 0 to 7 are see-through (the painting is the ground), 8 to 13 are the six
   * painted glass-floor tiles Vell's song spreads.
   */
  private makeOverlayTileset(): void {
    if (!this.textures.exists('fernmouth-map') || !this.textures.exists('glass-floor')) return;
    const tex = this.textures.createCanvas('tiles-overlay', TILE * 14, TILE)!;
    const ctx = tex.getContext();
    const src = this.textures.get('glass-floor').getSourceImage() as HTMLImageElement;
    for (let i = 0; i < 6; i++) ctx.drawImage(src, i * TILE, 0, TILE, TILE, (8 + i) * TILE, 0, TILE, TILE);
    tex.refresh();
  }

  private makeTileset(): void {
    const tex = this.textures.createCanvas('tiles', TILE * 8, TILE)!;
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
    // 7 bank: the front face of the island edge, dropping into water
    fill(7, '#14233f'); dot(7, 0, 0, TILE, 6, '#3b2a22'); dot(7, 0, 6, TILE, 1, '#1d1418');
    tex.refresh();
  }
}
