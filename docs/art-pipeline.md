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
| Paint an animation strip over a pose guide | `node tools/fal-generate.mjs --prompt tools/prompts/zorath-walk-down.md --ref art/refs/zorath-sheet.png --ref art/poses/walk-down.png --aspect 21:9 --transparent --out art/raw/zorath-walk-down.png` | about $0.04 |
| Redraw the pose guides (walk down, up, left, attack down) | `node tools/poses.mjs` | free |
| Snap to the grid and palette | `node tools/snap.mjs art/raw/zorath-walk-down.png public/assets/sprites/zorath-walk-down.png --size 32x48 --frames 4 --trim` | free |
| Snap a strip with props that reach past the body (match another strip's scale, bigger frame, room under the feet) | `node tools/snap.mjs art/raw/zorath-attack-down.png public/assets/sprites/zorath-attack-down.png --size 48x64 --frames 4 --trim --scale 8.3 --center cell --pad-bottom 4` | free |
| Make the normal map | `node tools/normals.mjs public/assets/sprites/zorath-walk-down.png public/assets/sprites/zorath-walk-down_n.png` | free |

Once `art/refs/style-key.png` exists, every request carries it automatically. Every call is logged in `art/spend.json`, and the generator stops at $20 unless you pass `--budget`.

## Specs

- Characters: 32 x 48 frames, bosses 64 x 96, on a 640 x 360 screen, tiles 16 x 16, 3/4 view.
- fal aspect ratios: auto, 21:9, 16:9, 3:2, 4:3, 5:4, 1:1, 4:5, 3:4, 2:3, 9:16, 4:1, 1:4, 8:1, 1:8. Use 21:9 for a 4-frame strip of 32 x 48 figures, 2:3 for one figure. Requests cost about $0.05 to $0.08 each.
- `snap.mjs` prints the source pixels per game pixel it used. Check it across strips of the same character: if one strip comes back much smaller, re-snap it with `--scale` set from a standing frame.
- `node tools/contact-sheet.mjs art/zorath-contact-sheet.png` lays out every Zorath sprite at 4x for review.
- Palette: 52 colors in `tools/palette.mjs` (48 dusk colors plus 4 iron greys for the Choir's armor, added Dec 12). `node tools/palette.mjs` writes `art/palette.png` and `art/palette.gpl` (load the .gpl in Aseprite for touch-ups).
- `--key-color` on `snap.mjs` removes a flat background (for example a green screen) if a painting comes back without transparency.

## Already done

`art/refs/style-key.png` is the approved style key (Dec 11). `public/assets/sprites/zorath-sheet.png` is the approved design sheet snapped to 32 x 48 (down, three-quarter, up, combat), with its normal map. It is in the game now.

Zorath's animation set (Dec 12): `zorath-side` (idle left and right), `zorath-walk-down`, `zorath-walk-up`, `zorath-walk-left` (4 frames of 32 x 48 each; right is the left walk flipped) and `zorath-attack-down` (4 frames of 48 x 64, feet 4 px above the bottom edge), each with a normal map. All first attempts. The approved side view is kept as `art/refs/zorath-side.png` and is a reference for the left walk. Review sheet: `art/zorath-contact-sheet.png`.

Frog choir (Dec 14): `public/assets/props/frog-choir.png` is now a 4-frame strip of 104 x 56 (glassed, resting, breathing in, singing), painted from `tools/prompts/prop-frog-choir-sing.md` with the first choir painting (`art/refs/prop-frog-choir.png`) as a reference, snapped with `--size 104x56 --frames 4 --trim --center cell --scale 9.72`. One call, $0.07.

## Runs

- [`docs/art-run-cast-fernmouth.md`](art-run-cast-fernmouth.md): Liora, Erynn, Tavian, Cantor Vell, the Fernmouth map and its props (Dec 11, $5.09).
- [`docs/art-run-anims-enemies.md`](art-run-anims-enemies.md): the band's up and side walks, attacks, ability casts and hurt reactions; the Hushguard, Hush Archer and Glass Wisp (Dec 12, $1.37), plus the enemies' up and side walks (Dec 14, $0.24).

## Villagers (Dec 14)

Pip, Odalie and the village well, three calls, $0.19, all kept first try. Pip's crouch and Odalie's glass share their sheet with the free poses, so one scale holds across states.

```sh
node tools/fal-generate.mjs --prompt tools/prompts/pip-sheet.md --ref art/refs/liora-sheet.png --aspect 21:9 --transparent --out art/raw/pip-sheet.png
node tools/fal-generate.mjs --prompt tools/prompts/odalie-sheet.md --ref art/refs/liora-sheet.png --ref art/raw/prop-frog-choir.png --aspect 21:9 --transparent --out art/raw/odalie-sheet.png
node tools/fal-generate.mjs --prompt tools/prompts/prop-well.md --ref art/raw/prop-stilt-house.png --aspect 2:3 --transparent --out art/raw/prop-well.png
node tools/snap.mjs art/raw/pip-sheet.png public/assets/sprites/pip-sheet.png --size 32x48 --frames 4 --trim --scale 13.9 --center cell
node tools/snap.mjs art/raw/odalie-sheet.png public/assets/sprites/odalie-sheet.png --size 32x48 --frames 4 --trim --scale 11.6 --center cell
node tools/snap.mjs art/raw/prop-well.png public/assets/props/well.png --size 32x48 --trim
```

Pip stands 36 px (a child, crouched about 26) and Odalie 44. Frames: Pip 0 to 2 hiding and whistling (a loop), 3 laughing; Odalie 0 glassed to the waist, 1 glassed with her head turned, 2 freed, 3 freed and laughing. Both have normal maps.
