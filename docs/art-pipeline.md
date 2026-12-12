# Art pipeline

Adapted from the Starglade method (Nano Banana 3 on fal): one style key on every request, paint big, then snap to a strict grid and one palette.

## One-time setup (on your Mac)

1. Make a fal account and an API key at fal.ai.
2. In the repo folder, create `.env.local` with one line: `FAL_KEY=your-key-here`. It is git-ignored.
3. `npm install`

## The loop

| Step | Command | Cost |
| --- | --- | --- |
| Paint the style key (once, then approve it) | `node tools/fal-generate.mjs --prompt tools/prompts/style-key.md --ref art/refs/zorath-seed.png --no-style-key --aspect 16:9 --out art/refs/style-key.png` | about $0.04 |
| Paint a design sheet | `node tools/fal-generate.mjs --prompt tools/prompts/zorath-sheet.md --ref art/refs/zorath-seed.png --aspect 4:1 --transparent --out art/raw/zorath-sheet.png` | about $0.04 |
| Paint an animation strip over a pose guide | `node tools/fal-generate.mjs --prompt tools/prompts/zorath-walk-down.md --ref art/refs/zorath-sheet.png --ref art/poses/walk-down.png --aspect 3:1 --transparent --out art/raw/zorath-walk-down.png` | about $0.04 |
| Snap to the grid and palette | `node tools/snap.mjs art/raw/zorath-walk-down.png public/assets/sprites/zorath-walk-down.png --size 32x48 --frames 4 --trim` | free |
| Make the normal map | `node tools/normals.mjs public/assets/sprites/zorath-walk-down.png public/assets/sprites/zorath-walk-down_n.png` | free |

Once `art/refs/style-key.png` exists, every request carries it automatically. Every call is logged in `art/spend.json`, and the generator stops at $20 unless you pass `--budget`.

## Specs

- Characters: 32 x 48 frames, bosses 64 x 96, on a 640 x 360 screen, tiles 16 x 16, 3/4 view.
- Palette: 48 colors in `tools/palette.mjs`. `node tools/palette.mjs` writes `art/palette.png` and `art/palette.gpl` (load the .gpl in Aseprite for touch-ups).
- `--key-color` on `snap.mjs` removes a flat background (for example a green screen) if a painting comes back without transparency.

## Already done

`art/refs/style-key.png` is the approved style key (Dec 11). `public/assets/sprites/zorath-sheet.png` is the approved design sheet snapped to 32 x 48 (down, three-quarter, up, combat), with its normal map. It is in the game now.

## Next batch

[`docs/art-run-cast-fernmouth.md`](art-run-cast-fernmouth.md) has the prompts, commands, run order and cost estimate for Liora, Erynn, Tavian, Cantor Vell, the Fernmouth map and its props.
