# Run sheet: band animations and the enemies (2026-12-12)

The second animation pass for the band, and the first painted enemies. Run from the repo folder; every call carries the style key and is logged in `art/spend.json`.

## Result

**24 calls, $1.37** (log total $6.74 of the $20 cap). Every strip was kept on the first try.

| Who | Strips | Frame size (game px) |
| --- | --- | --- |
| Liora, Erynn, Tavian | walk up, walk left (right is flipped), basic attack | 40 x 48, 48 x 48, 64 x 64 |
| Zorath, Liora, Erynn, Tavian | ability cast, hurt (2 frames) | 72 x 72, 48 x 48 |
| Hushguard | design sheet, walk down, baton slam | 56 x 52, 40 x 48, 64 x 64 |
| Hush Archer | design sheet, walk down, bow shot in left profile | 56 x 52, 40 x 48, 56 x 56 |
| Glass Wisp | float loop | 20 x 20 |

Frame sizes, foot positions and animation speeds live in `src/data/sprites.ts`. Attack and ability frames leave 4 px under the feet for ground effects.

## Palette change

Snapping the Hushguard to the 48-color palette turned its charcoal armor teal, because the only greys were two glass tones. `tools/palette.mjs` now has an **iron** group of four cool neutral greys (52 colors in all). Only the enemy strips were snapped with it; every earlier sprite keeps its pixels.

## New tools

- `node tools/poses.mjs` also draws `cast-down`, `slam-down`, `power-down`, `hurt` (2 frames) and `draw-left` pose guides.
- `node tools/measure.mjs <raw.png> --frames N --height H [--frame F]` prints each frame's painted size and the `--scale` that makes frame F (default: the tallest) H game pixels tall. Use a standing frame for attack and ability strips, since effects make the others taller.
- `node tools/contact-sheet.mjs <out.png> [sprite names...]` lays out any sprites at 4x for review.

## How the scales were set

Target heights match the approved walks: Zorath and Tavian 48 px, Liora and Erynn 46, the Hushguard 44, the archer's body 45 (48 with the bow over the hood).

| Strip | Measured frame | Scale |
| --- | --- | --- |
| Walks | tallest | from `measure.mjs` |
| Attacks | frame 3 (recover) | from `measure.mjs` |
| Abilities | frame 3 (settle); Erynn frame 0, because her frame 3 includes the ring | from `measure.mjs` |
| Hurt | frame 0 | from `measure.mjs` |

## Commands

Paint (see `tools/prompts/` for each prompt). Enemy walks and attacks used the approved sheet (`art/refs/hushguard-sheet.png`, `art/refs/archer-sheet.png`) as reference:

```sh
node tools/fal-generate.mjs --transparent --prompt tools/prompts/liora-walk-up.md --ref art/refs/liora-sheet.png --ref art/poses/walk-up.png --aspect 21:9 --out art/raw/liora-walk-up.png
node tools/fal-generate.mjs --transparent --prompt tools/prompts/liora-walk-left.md --ref art/refs/liora-sheet.png --ref art/raw/liora-side.png --ref art/poses/walk-left.png --aspect 21:9 --out art/raw/liora-walk-left.png
node tools/fal-generate.mjs --transparent --prompt tools/prompts/liora-attack-down.md --ref art/refs/liora-sheet.png --ref art/poses/cast-down.png --aspect 21:9 --out art/raw/liora-attack-down.png
node tools/fal-generate.mjs --transparent --prompt tools/prompts/liora-ability-down.md --ref art/refs/liora-sheet.png --ref art/poses/power-down.png --aspect 21:9 --out art/raw/liora-ability-down.png
node tools/fal-generate.mjs --transparent --prompt tools/prompts/liora-hurt.md --ref art/refs/liora-sheet.png --ref art/poses/hurt.png --aspect 4:3 --out art/raw/liora-hurt.png
node tools/fal-generate.mjs --transparent --prompt tools/prompts/hushguard-sheet.md --ref art/refs/zorath-sheet.png --ref art/refs/hushguard-seed.png --aspect 4:1 --out art/raw/hushguard-sheet.png
node tools/fal-generate.mjs --transparent --prompt tools/prompts/hushguard-attack-down.md --ref art/refs/hushguard-sheet.png --ref art/poses/attack-down.png --aspect 21:9 --out art/raw/hushguard-attack-down.png
node tools/fal-generate.mjs --transparent --prompt tools/prompts/archer-draw-left.md --ref art/refs/archer-sheet.png --ref art/poses/draw-left.png --aspect 21:9 --out art/raw/archer-draw-left.png
node tools/fal-generate.mjs --transparent --prompt tools/prompts/wisp-float.md --aspect 4:1 --out art/raw/wisp-float.png
```

The same pattern covers the rest: Tavian's attack uses `slam-down`; Erynn's uses `cast-down`; enemy walks use `walk-down`.

Snap (each followed by `node tools/normals.mjs` on the output):

```sh
S() { node tools/snap.mjs "art/raw/$1.png" "public/assets/sprites/$1.png" --trim --center cell "${@:2}"; }
S liora-walk-up        --size 40x48 --frames 4 --scale 11.587
S liora-walk-left      --size 48x48 --frames 4 --scale 10.652
S liora-attack-down    --size 64x64 --frames 4 --scale 10.217 --pad-bottom 4
S erynn-walk-up        --size 40x48 --frames 4 --scale 11.913
S erynn-walk-left      --size 48x48 --frames 4 --scale 12.239
S erynn-attack-down    --size 64x64 --frames 4 --scale 10.109 --pad-bottom 4
S tavian-walk-up       --size 40x48 --frames 4 --scale 10.958
S tavian-walk-left     --size 48x48 --frames 4 --scale 11.333
S tavian-attack-down   --size 64x64 --frames 4 --scale 8.958 --pad-bottom 4
S zorath-ability-down  --size 72x72 --frames 4 --scale 7.313 --pad-bottom 4
S liora-ability-down   --size 72x72 --frames 4 --scale 8.261 --pad-bottom 4
S erynn-ability-down   --size 72x72 --frames 4 --scale 8.109 --pad-bottom 4
S tavian-ability-down  --size 72x72 --frames 4 --scale 8.208 --pad-bottom 4
S zorath-hurt          --size 48x48 --frames 2 --scale 14.625
S liora-hurt           --size 48x48 --frames 2 --scale 15.065
S erynn-hurt           --size 48x48 --frames 2 --scale 18.022
S tavian-hurt          --size 48x48 --frames 2 --scale 14.458
S hushguard-sheet       --size 56x52 --frames 4 --scale 9.114
S hushguard-walk-down   --size 40x48 --frames 4 --scale 11.386
S hushguard-attack-down --size 64x64 --frames 4 --scale 10.227 --pad-bottom 4
S archer-sheet          --size 56x52 --frames 4 --scale 8.833
S archer-walk-down      --size 40x48 --frames 4 --scale 11.0
S archer-draw-left      --size 56x56 --frames 4 --scale 10.44
S wisp-float            --size 20x20 --frames 4 --scale 24
```

## What is in the game now

- **The band.** Each member plays a walk cycle in all four directions, their attack strip on a basic, their ability strip on an ability (Zorath's Power Slide keeps the slash, since it is a lunge), and a two-frame hurt reaction when hit. Any strip that is missing falls back to the design sheet.
- **Hushguard.** It marches in every direction, faces the band with its three-quarter pose, holds the baton raised through the windup (still glowing red), and plays the slam as the swing lands on the beat.
- **Hush Archer.** It walks in every direction (turning to step away when it backs off), draws to full and holds the draw until the beat, then shows the release. The bow shot is in profile, flipped to face the target.
- **Glass Wisp.** It floats on a four-frame loop.

## Still not painted

- Enemies have no hurt or death strip: hits flash white, a stun circles the head with gold glints, and kills shatter into glass shards.
- Pip and Odalie, who have script lines but are not in the slice yet.

## Follow-up: enemy up and side walks (2026-12-14)

**4 calls, $0.24** (log total $6.98 of the $20 cap). Kept on the first try. Moving up or sideways used to slide a still sheet pose; now both enemies march in every direction (right is the left walk flipped).

```sh
G() { node tools/fal-generate.mjs --transparent --prompt tools/prompts/$1-walk-$2.md --ref art/refs/$1-sheet.png --ref art/poses/walk-$2.png --aspect 21:9 --out art/raw/$1-walk-$2.png; }
G hushguard up; G hushguard left; G archer up; G archer left
S hushguard-walk-up   --size 40x48 --frames 4 --scale 11.795
S hushguard-walk-left --size 48x48 --frames 4 --scale 12.545
S archer-walk-up      --size 40x48 --frames 4 --scale 11.2
S archer-walk-left    --size 48x48 --frames 4 --scale 10.8
```

Scales come from `measure.mjs` on the tallest frame, at the same heights as the down walks (Hushguard 44, archer 45). Walks follow a smoothed velocity, so a guard jostling at the band's feet holds its idle pose instead of flickering between directions.
