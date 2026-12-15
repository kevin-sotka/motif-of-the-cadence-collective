# Motif of the Cadence Collective

A 3/4-view pixel art action RPG set in the Cadence Isles, where music is magic. A band of four (Zorath, Liora, Erynn and Tavian) fights the Unison Choir in real time, and every attack hits harder on the beat.

This is the first slice: the island of Fernmouth and its boss, Cantor Vell. The band, the enemies, the boss, the island and its props are painted pixel art, and every story line and combat bark is voiced. The music is The Deluxxe's score, locked to the 96 BPM beat clock, with a click in D minor standing in wherever a track is not recorded yet.

- [`gdd.md`](gdd.md): what the game is meant to be, including the islands planned after Fernmouth.
- [`docs/music.md`](docs/music.md): the music brief for The Deluxxe, track by track.

## Run it

```bash
npm install
npm run dev      # open the printed URL; --host makes it reachable from an iPad on the same Wi-Fi
npm run build    # static site in dist/
npm run music    # bake the WAV masters in art/music/masters/ into the game's MP3s
```

What The Deluxxe has recorded so far, and where each track plays, is in [`docs/music-tracker.md`](docs/music-tracker.md).

Every pull request runs a type check and build in GitHub Actions. Pushes to `main` also publish `dist/` to GitHub Pages once Pages is switched on (Settings > Pages > Source: GitHub Actions).

## Controls

| Action | Gamepad | Keyboard | iPad touch |
| --- | --- | --- | --- |
| Move | Left stick | WASD / arrows | Drag anywhere on the left half (the stick follows your thumb) |
| Attack | X | J | HIT |
| Dash | A | K | DASH |
| Abilities | LB / LT, RB / RT | U, I | 1, 2 |
| Swap member | D-pad (up Zorath, right Liora, down Erynn, left Tavian) | 1 to 4, or Q / E | Tap a portrait |
| Encore | Y | Space | ENC (shows when full) |
| Pause | Start | Esc | II |
| Mute | Back / Select | M | SND |

PlayStation pads use the same positions: Square attacks, Cross dashes, Triangle is Encore.

## Playing on iPad

- Hold it sideways. Upright, the game pauses and asks you to turn it.
- In Safari, Share > Add to Home Screen gives a full-screen app with no browser bars.
- The touch buttons show while you play by touch and hide as soon as a controller or keyboard takes over, then come back on the next tap.
- A controller paired to the iPad works too. Browsers do not count a controller press as permission to play sound, so if you start with the controller, tap the screen once to turn sound on (the game says so). The beat keeps running silently until then.
- The game pauses when you leave the app or a controller disconnects.
- Rumble works in Chrome and Edge on desktop; Safari ignores it.

## How the slice plays

1. Walk off the dock into the glassed village.
2. Clear the three fern hollows (north, south, east). Each one frees a frog choir and unlocks a member's second ability.
3. Rest at the village campfire and choose: charge with Zorath (Encore full, Cohesion down) or sneak with Erynn (Cohesion up).
4. Cross the gate and fight Cantor Vell: glass rings (phase 1), a tone shield while she guards the Rootbell, so you draw her off with a Resonant hit and shoot the bell to shatter it (phase 2), then a wavering tempo between 84 and 108 BPM (phase 3).

**Resonant:** anything cast within about 90 ms of the beat (130 ms on touch) does 1.5x damage, grows in size and refunds half its cooldown. Three in a row starts a Groove. Swapping on the beat triggers a Handoff.

## Layout

- `src/audio/BeatClock.ts`: Web Audio beat clock. Plays the greybox click wherever no recorded music covers the tempo.
- `src/audio/Music.ts`: The Deluxxe's tracks and stems, started and crossfaded on bar lines the clock schedules.
- `tools/bake-music.mjs`: cuts, loops and encodes the WAV masters (`npm run music`).
- `src/input/Controls.ts`: one input layer for gamepad, keyboard and touch, plus rumble.
- `src/input/phaserPatches.ts`: fixes a Phaser crash when the only controller is in pad slot 2 or higher.
- `src/data/fernmouth.ts`: the island as a color-coded layout plan (also the plan the art pipeline will paint over).
- `src/data/band.ts`: band members, abilities and cooldowns.
- `src/scenes/FernmouthScene.ts`: combat, arenas, campfire and boss.
- `src/scenes/HudScene.ts`: HUD and the iPad touch overlay.
- `src/data/sprites.ts`: the animation strips (band walks, attacks, abilities, hurt; the enemies), their frame sizes and where the feet sit.
- `public/assets/`: sprites, props, tiles, the stitched map, sound effects and voice lines.

The game object is exposed as `window.motif` for debugging in the browser console.
