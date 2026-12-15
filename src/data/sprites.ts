/**
 * Painted animation strips added after the first cast pass: the band's up and
 * side walks, attacks, ability casts and hurt reactions, and the enemies.
 * BootScene loads every strip here and makes its animation; the scenes look up
 * where the feet sit with footOf(). If a file is missing the game falls back to
 * the older poses or the greybox blocks, so the build never breaks.
 */
export interface Strip {
  /** Texture key, also the file name under assets/sprites/. */
  key: string;
  w: number;
  h: number;
  /** Game pixels between the feet and the bottom edge of the frame. */
  foot: number;
  /** Animation made from the strip, if any. Key defaults to the strip key. */
  anim?: { key?: string; start: number; end: number; rate: number; loop: boolean };
}

const walk = (key: string, w: number, rate = 8): Strip => ({ key, w, h: 48, foot: 0, anim: { start: 0, end: 3, rate, loop: true } });
const attack = (key: string, rate: number, size = 64): Strip => ({ key, w: size, h: size, foot: 4, anim: { start: 0, end: 3, rate, loop: false } });
const hurt = (key: string): Strip => ({ key, w: 48, h: 48, foot: 0, anim: { start: 0, end: 1, rate: 8, loop: false } });

export const STRIPS: Strip[] = [
  ...['liora', 'erynn', 'tavian'].flatMap((id) => [
    walk(`${id}-walk-up`, 40),
    walk(`${id}-walk-left`, 48),
    attack(`${id}-attack-down`, 14),
  ]),
  ...['zorath', 'liora', 'erynn', 'tavian'].flatMap((id) => [
    // Ability casts get 72 x 72 frames: flames, halos and shields reach well past the body.
    attack(`${id}-ability-down`, 10, 72),
    hurt(`${id}-hurt`),
  ]),
  // Hushguard: design sheet (down, three-quarter left, up, windup), a march in three directions
  // (right is the left march flipped), and the baton slam
  // (frame 0 is the windup held until the beat; frames 1 to 3 play as the swing lands).
  { key: 'hushguard-sheet', w: 56, h: 52, foot: 0 },
  walk('hushguard-walk-down', 40, 6),
  walk('hushguard-walk-up', 40, 6),
  walk('hushguard-walk-left', 48, 6),
  { key: 'hushguard-attack-down', w: 64, h: 64, foot: 4, anim: { key: 'hushguard-swing', start: 1, end: 3, rate: 12, loop: false } },
  // Hush Archer: sheet, walks like the Hushguard's, and a bow shot in left profile
  // (draw to frame 2 and hold; frame 3 is the release).
  { key: 'archer-sheet', w: 56, h: 52, foot: 0 },
  walk('archer-walk-down', 40, 7),
  walk('archer-walk-up', 40, 7),
  walk('archer-walk-left', 48, 7),
  { key: 'archer-draw-left', w: 56, h: 56, foot: 0, anim: { key: 'archer-draw', start: 0, end: 2, rate: 8, loop: false } },
  // Glass Wisp: a small floating loop.
  { key: 'wisp-float', w: 20, h: 20, foot: 0, anim: { start: 0, end: 3, rate: 6, loop: true } },
];

const FOOT = new Map<string, number>(STRIPS.map((s) => [s.key, s.foot]));
FOOT.set('zorath-attack-down', 4);
FOOT.set('hushguard-swing', 4);

/** Game pixels from the feet to the bottom of a texture's frames (0 for anything not listed). */
export function footOf(key: string): number {
  return FOOT.get(key) ?? 0;
}
