import type { MemberId } from './band';

/** Tile indices in the generated greybox tileset. */
export const T = { WATER: 0, MUD: 1, WALK: 2, ROOT: 3, GLASS: 4, GATE: 5, FERN: 6, BANK: 7 } as const;
export const SOLID_TILES = [T.WATER, T.ROOT, T.GATE, T.BANK];

export const MAP_W = 84;
export const MAP_H = 40;

export interface Rect { x: number; y: number; w: number; h: number }
export type EnemyKind = 'hushguard' | 'archer' | 'wisp';
export interface Spawn { kind: EnemyKind; x: number; y: number }

export interface ArenaDef {
  id: string;
  name: string;
  rect: Rect;
  choir: { x: number; y: number };
  unlocks: MemberId;
  spawns: Spawn[];
}

export interface FernmouthLayout {
  grid: number[][];
  start: { x: number; y: number };
  village: Rect;
  villageSpawns: Spawn[];
  arenas: ArenaDef[];
  gate: Rect;
  bossArena: Rect;
  bossSpawn: { x: number; y: number };
  bell: { x: number; y: number };
  campfire: { x: number; y: number };
}

/**
 * Fernmouth as a color-coded layout plan, in tiles. This is the same plan
 * the art pipeline will paint over later (one color per surface type).
 */
export function buildFernmouth(): FernmouthLayout {
  const grid: number[][] = Array.from({ length: MAP_H }, () => Array(MAP_W).fill(T.WATER));
  const paint = (r: Rect, tile: number) => {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) grid[y][x] = tile;
  };

  const dock: Rect = { x: 2, y: 18, w: 10, h: 6 };
  const village: Rect = { x: 12, y: 13, w: 14, h: 16 };
  const arena1: Rect = { x: 30, y: 3, w: 13, h: 12 };
  const arena2: Rect = { x: 30, y: 26, w: 13, h: 11 };
  const arena3: Rect = { x: 46, y: 14, w: 11, h: 14 };
  const gate: Rect = { x: 57, y: 20, w: 5, h: 3 };
  const bossArena: Rect = { x: 62, y: 10, w: 19, h: 22 };

  paint(dock, T.WALK);
  paint(village, T.MUD);
  paint(arena1, T.MUD);
  paint(arena2, T.MUD);
  paint(arena3, T.MUD);
  paint(bossArena, T.MUD);
  // Boardwalks between areas
  paint({ x: 22, y: 8, w: 3, h: 5 }, T.WALK);
  paint({ x: 25, y: 8, w: 5, h: 3 }, T.WALK);
  paint({ x: 22, y: 29, w: 3, h: 3 }, T.WALK);
  paint({ x: 25, y: 30, w: 5, h: 3 }, T.WALK);
  paint({ x: 26, y: 20, w: 20, h: 3 }, T.WALK);
  paint(gate, T.GATE);

  // Glowing ferns (walkable decoration) scattered on mud
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      if (grid[y][x] === T.MUD && ((x * 73 + y * 151) % 17 === 0)) grid[y][x] = T.FERN;
    }
  }

  // Roots and stilt houses (solid)
  const roots: Rect[] = [
    { x: 14, y: 15, w: 3, h: 2 }, { x: 19, y: 24, w: 3, h: 2 }, { x: 14, y: 25, w: 2, h: 2 },
    { x: 34, y: 7, w: 2, h: 2 }, { x: 38, y: 11, w: 1, h: 3 },
    { x: 33, y: 29, w: 2, h: 1 }, { x: 38, y: 33, w: 2, h: 2 },
    { x: 49, y: 17, w: 1, h: 3 }, { x: 53, y: 23, w: 2, h: 1 },
    { x: 66, y: 14, w: 2, h: 2 }, { x: 76, y: 14, w: 2, h: 2 }, { x: 66, y: 26, w: 2, h: 2 }, { x: 76, y: 26, w: 2, h: 2 },
  ];
  roots.forEach((r) => paint(r, T.ROOT));

  // 3/4 view: water directly south of land shows the island's front face.
  for (let y = 1; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const above = grid[y - 1][x];
      if (grid[y][x] === T.WATER && above !== T.WATER && above !== T.BANK) grid[y][x] = T.BANK;
    }
  }

  const arenas: ArenaDef[] = [
    {
      id: 'north', name: 'North Fern Hollow', rect: arena1, choir: { x: 36, y: 4 }, unlocks: 'liora',
      spawns: [
        { kind: 'hushguard', x: 33, y: 10 }, { kind: 'hushguard', x: 40, y: 6 }, { kind: 'archer', x: 41, y: 12 },
      ],
    },
    {
      id: 'south', name: 'South Fern Hollow', rect: arena2, choir: { x: 36, y: 35 }, unlocks: 'erynn',
      spawns: [
        { kind: 'wisp', x: 34, y: 33 }, { kind: 'wisp', x: 40, y: 28 }, { kind: 'archer', x: 41, y: 35 }, { kind: 'hushguard', x: 35, y: 31 },
      ],
    },
    {
      id: 'east', name: 'Rootward Hollow', rect: arena3, choir: { x: 55, y: 15 }, unlocks: 'tavian',
      spawns: [
        { kind: 'hushguard', x: 50, y: 21 }, { kind: 'hushguard', x: 53, y: 19 }, { kind: 'archer', x: 55, y: 26 },
        { kind: 'archer', x: 48, y: 15 }, { kind: 'wisp', x: 51, y: 25 }, { kind: 'wisp', x: 54, y: 17 },
      ],
    },
  ];

  return {
    grid,
    start: { x: 4, y: 21 },
    village,
    villageSpawns: [{ kind: 'hushguard', x: 21, y: 18 }],
    arenas,
    gate,
    bossArena,
    bossSpawn: { x: 74, y: 20 },
    bell: { x: 71, y: 12 },
    campfire: { x: 16, y: 21 },
  };
}

export function inRect(r: Rect, tx: number, ty: number): boolean {
  return tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h;
}
