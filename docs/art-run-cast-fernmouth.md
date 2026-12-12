# Run sheet: the rest of the cast and Fernmouth

Prompts for Liora, Erynn, Tavian, Cantor Vell, the Fernmouth map and its props. Run everything from the repo folder on your Mac. Every call carries the style key and is logged in `art/spend.json`; the generator stops at $20.

## Cost estimate

Your first two real calls cost $0.055 and $0.064, so this sheet budgets **$0.06 per 1K call**. Vell is painted at 2K so her 64 x 96 frames keep their detail; fal's 2K price isn't confirmed, so those are budgeted at **$0.12** (a guess).

| Group | Calls | Estimate |
| --- | --- | --- |
| Liora, Erynn, Tavian: sheet, side, walk-down (3 each) | 9 | $0.54 |
| Cantor Vell: sheet, side, phases (2K) | 3 | $0.36 |
| Water texture and glass floor tiles | 2 | $0.12 |
| Fernmouth map: 43 land sections (12 open-water sections use the water texture) | 43 | $2.58 |
| Props: stilt house, Rootbell, campfire, frog choir, Choir gate, dock set | 6 | $0.36 |
| **First pass** | **63** | **about $3.96** |
| Retries (assume every call is redone once) | 63 | about $3.96 |
| **Worst likely total** | | **about $8**, on top of the $0.12 already spent |

That leaves roughly $12 of the $20 for the remaining animation strips (run, attack, abilities, hurt) and portraits.

## Run order

Review each image before moving on: a bad design sheet poisons everything painted from it.

### 1. Design sheets (review all four before step 2)

```sh
node tools/fal-generate.mjs --prompt tools/prompts/liora-sheet.md  --ref art/refs/zorath-sheet.png --aspect 4:1 --transparent --out art/raw/liora-sheet.png
node tools/fal-generate.mjs --prompt tools/prompts/erynn-sheet.md  --ref art/refs/zorath-sheet.png --aspect 4:1 --transparent --out art/raw/erynn-sheet.png
node tools/fal-generate.mjs --prompt tools/prompts/tavian-sheet.md --ref art/refs/zorath-sheet.png --aspect 4:1 --transparent --out art/raw/tavian-sheet.png
node tools/fal-generate.mjs --prompt tools/prompts/vell-sheet.md   --ref art/refs/zorath-sheet.png --aspect 4:1 --resolution 2K --transparent --out art/raw/vell-sheet.png
```

When one is approved, promote it to a reference and snap it into the game (Liora shown; same for erynn and tavian):

```sh
cp art/raw/liora-sheet.png art/refs/liora-sheet.png
node tools/snap.mjs art/raw/liora-sheet.png public/assets/sprites/liora-sheet.png --size 32x48 --frames 4 --trim
node tools/normals.mjs public/assets/sprites/liora-sheet.png public/assets/sprites/liora-sheet_n.png
```

For Vell use `--size 64x96`.

### 2. Side views and walk cycles

```sh
node tools/fal-generate.mjs --prompt tools/prompts/liora-side.md --ref art/refs/liora-sheet.png --aspect 2:3 --transparent --out art/raw/liora-side.png
node tools/fal-generate.mjs --prompt tools/prompts/liora-walk-down.md --ref art/refs/liora-sheet.png --ref art/poses/walk-down.png --aspect 21:9 --transparent --out art/raw/liora-walk-down.png
node tools/snap.mjs art/raw/liora-side.png public/assets/sprites/liora-side.png --size 32x48 --trim
node tools/snap.mjs art/raw/liora-walk-down.png public/assets/sprites/liora-walk-down.png --size 32x48 --frames 4 --trim
```

Repeat for `erynn` and `tavian`. Then Vell:

```sh
node tools/fal-generate.mjs --prompt tools/prompts/vell-side.md   --ref art/refs/vell-sheet.png --aspect 2:3  --resolution 2K --transparent --out art/raw/vell-side.png
node tools/fal-generate.mjs --prompt tools/prompts/vell-phases.md --ref art/refs/vell-sheet.png --aspect 21:9 --resolution 2K --transparent --out art/raw/vell-phases.png
node tools/snap.mjs art/raw/vell-side.png   public/assets/sprites/vell-side.png   --size 64x96 --trim
node tools/snap.mjs art/raw/vell-phases.png public/assets/sprites/vell-phases.png --size 64x96 --frames 3 --trim
```

Run `tools/normals.mjs` on each snapped sprite, as above.

### 3. Water and glass floor

```sh
node tools/fal-generate.mjs --prompt tools/prompts/fernmouth-water.md --aspect 1:1 --out art/raw/fernmouth-water.png
node tools/snap.mjs art/raw/fernmouth-water.png art/snapped/fernmouth-water.png --size 128x128 --alpha 0
node tools/fal-generate.mjs --prompt tools/prompts/fernmouth-glass-floor.md --aspect 21:9 --transparent --out art/raw/fernmouth-glass-floor.png
node tools/snap.mjs art/raw/fernmouth-glass-floor.png public/assets/tiles/glass-floor.png --size 16x16 --frames 6 --trim
```

### 4. The map, section by section

The plan sections are already in `art/plan/sections/` (rebuild them with `node tools/plan.mjs` if the layout in `src/data/fernmouth.ts` changes). `tools/paint-map.mjs` paints outward from the village, attaching every finished neighbor so the edges line up.

```sh
node tools/paint-map.mjs --dry-run --limit 50   # see the order, spend nothing
node tools/paint-map.mjs --limit 2              # paint the village and one neighbor, then look at the seam
node tools/paint-map.mjs --limit 10             # keep going in batches once seams look right
node tools/paint-map.mjs --stitch               # snap and build public/assets/maps/fernmouth.png
```

To redo a section, delete `art/raw/sections/<name>.png` and run `--only <name>`.

### 5. Props

```sh
node tools/fal-generate.mjs --prompt tools/prompts/prop-stilt-house.md --aspect 4:5  --transparent --out art/raw/prop-stilt-house.png
node tools/fal-generate.mjs --prompt tools/prompts/prop-rootbell.md    --aspect 16:9 --transparent --out art/raw/prop-rootbell.png
node tools/fal-generate.mjs --prompt tools/prompts/prop-campfire.md    --aspect 4:1  --transparent --out art/raw/prop-campfire.png
node tools/fal-generate.mjs --prompt tools/prompts/prop-frog-choir.md  --aspect 21:9 --transparent --out art/raw/prop-frog-choir.png
node tools/fal-generate.mjs --prompt tools/prompts/prop-choir-gate.md  --aspect 21:9 --transparent --out art/raw/prop-choir-gate.png
node tools/fal-generate.mjs --prompt tools/prompts/prop-dock-set.md    --aspect 16:9 --transparent --out art/raw/prop-dock-set.png
```

Snap sizes (`--trim` on all): stilt house `64x80`; Rootbell `96x112 --frames 2`; campfire `32x32 --frames 4`; frog choir `48x32 --frames 2`; Choir gate `80x64 --frames 2`. The dock set has mixed sizes, so cut it apart in Aseprite first, then snap each piece at the size listed in its prompt.

## Notes

- 4-frame strips use `21:9` rather than `3:1`, because `21:9` and `4:1` are ratios Nano Banana is known to accept; `snap.mjs --trim` corrects the small stretch.
- Where the bible was silent, the prompts pick looks (hair, skin, outfits) and pronouns for Liora, Erynn and Tavian. Edit the description paragraph in each `*-sheet.md` before painting if you see them differently.

## How the run went (2026-12-11)

64 calls, **$5.09** (log total $5.37 including the earlier Zorath work), well inside the $20 cap.

- **Kept first try:** all four design sheets, every side view but one, all walks, Vell's phases, the water, the glass floor and every prop.
- **One re-roll:** Tavian's first side view came back with a blank face. The second, with `art/refs/zorath-side.png` as an extra reference, was clean.
- **Map:** all 43 land sections painted outward from the village. Seams line up; about 93% of tiles agree with the plan on land versus water, and the misses are coastline that paints a tile wider than the plan. The stitch now flattens every water pixel to one deep tone with sparse glints and clears anything painted in open water, because each section painted its own ripples and the open sea showed as a square patchwork.
- **Same figure height across poses.** `--trim` fits each strip to its widest frame, so a wide cast stance shrank the whole design sheet (Tavian's idle stood a third shorter than his side view). The new cast was re-snapped with an explicit `--scale` so the tallest frame of every strip is 46 px (Liora, Erynn) or 48 px (Tavian). Sheets are now 56 x 48 frames and side views 48 x 48 so wide poses fit. Vell uses one scale for her sheet (72 x 96 frames), side (80 x 96) and phases (96 x 96, room for the shield dome).

Exact commands for the re-snap:

```sh
node tools/snap.mjs art/raw/liora-sheet.png public/assets/sprites/liora-sheet.png --size 56x48 --frames 4 --trim --scale 8.87
node tools/snap.mjs art/raw/liora-side.png public/assets/sprites/liora-side.png --size 48x48 --trim --scale 20.913
node tools/snap.mjs art/raw/liora-walk-down.png public/assets/sprites/liora-walk-down.png --size 32x48 --frames 4 --trim --scale 11.304
node tools/snap.mjs art/raw/erynn-sheet.png public/assets/sprites/erynn-sheet.png --size 56x48 --frames 4 --trim --scale 9.391
node tools/snap.mjs art/raw/erynn-side.png public/assets/sprites/erynn-side.png --size 48x48 --trim --scale 23.457
node tools/snap.mjs art/raw/erynn-walk-down.png public/assets/sprites/erynn-walk-down.png --size 32x48 --frames 4 --trim --scale 11.978
node tools/snap.mjs art/raw/tavian-sheet.png public/assets/sprites/tavian-sheet.png --size 56x48 --frames 4 --trim --scale 8.7
node tools/snap.mjs art/raw/tavian-side.png public/assets/sprites/tavian-side.png --size 48x48 --trim --scale 21.667
node tools/snap.mjs art/raw/tavian-walk-down.png public/assets/sprites/tavian-walk-down.png --size 32x48 --frames 4 --trim --scale 10.47
node tools/snap.mjs art/raw/vell-sheet.png public/assets/sprites/vell-sheet.png --size 72x96 --frames 4 --trim --scale 10.2
node tools/snap.mjs art/raw/vell-phases.png public/assets/sprites/vell-phases.png --size 96x96 --frames 3 --trim --scale 12.3
node tools/snap.mjs art/raw/vell-side.png public/assets/sprites/vell-side.png --size 80x96 --trim --scale 24.5
```

### What is in the game now

- Liora, Erynn and Tavian: down walk while moving down, sheet frame 2 facing up, the side view (flipped) for left and right, sheet frame 3 while casting, sheet frame 0 idle. They have no up or side walk yet, so walking up or sideways slides the still pose.
- Cantor Vell: one painted pose per phase (sustained note, shield dome, cracked voice) and the sheet's combat stance while her shield is down.
- The stitched island is the ground. The tile layer stays for collision and only draws Vell's glass, using the six painted glass-floor tiles. Root clumps stand up as fern thickets.
- Props: Rootbell (glassed, then freed when Vell falls), animated campfire, frog choirs (glass, then singing), the Choir gate (shut, then open after the campfire), stilt houses, and the dock set on the dock, in the village and on the water.
- The Hushguard, archers and wisps were not in this run; they are painted in [`art-run-anims-enemies.md`](art-run-anims-enemies.md).
