# Motif of the Cadence Collective

A 3/4-view pixel art action RPG set in the Cadence Isles, where music is magic. A band of four (Zorath, Liora, Erynn and Tavian) fights the Unison Choir in real time, and every attack hits harder on the beat.

This branch is the **greybox** of the first slice: the island of Fernmouth and its boss, Cantor Vell. Every sprite is a colored block made in code, and the music is a 96 BPM click track in D minor standing in for The Deluxxe's score.

## Run it

```bash
npm install
npm run dev      # open the printed URL; --host makes it reachable from an iPad on the same Wi-Fi
npm run build    # static site in dist/
```

## Controls

| Action | Gamepad | Keyboard | iPad touch |
| --- | --- | --- | --- |
| Move | Left stick | WASD / arrows | Drag anywhere on the left half |
| Attack | X | J | HIT |
| Dash | A | K | DASH |
| Abilities | LB, RB | U, I | 1, 2 |
| Swap member | D-pad (up Zorath, right Liora, down Erynn, left Tavian) | 1 to 4, or Q / E | Tap a portrait |
| Encore | Y | Space | ENC (shows when full) |
| Pause | Start | Esc | II |
| Mute | | M | |

## How the slice plays

1. Walk off the dock into the glassed village.
2. Clear the three fern hollows (north, south, east). Each one frees a frog choir and unlocks a member's second ability.
3. Rest at the village campfire and choose: charge with Zorath (Encore full, Cohesion down) or sneak with Erynn (Cohesion up).
4. Cross the gate and fight Cantor Vell: glass rings (phase 1), a tone shield only Resonant hits can crack (phase 2), then a wavering tempo between 84 and 108 BPM (phase 3).

**Resonant:** anything cast within about 90 ms of the beat (130 ms on touch) does 1.5x damage, grows in size and refunds half its cooldown. Three in a row starts a Groove. Swapping on the beat triggers a Handoff.

## Layout

- `src/audio/BeatClock.ts`: Web Audio beat clock. Swap the click track for The Deluxxe's stems here.
- `src/input/Controls.ts`: one input layer for gamepad, keyboard and touch.
- `src/data/fernmouth.ts`: the island as a color-coded layout plan (also the plan the art pipeline will paint over).
- `src/data/band.ts`: band members, abilities and cooldowns.
- `src/scenes/FernmouthScene.ts`: combat, arenas, campfire and boss.
- `src/scenes/HudScene.ts`: HUD and the iPad touch overlay.
- `public/assets/`: the kept art (logo, Zorath and Hushguard design seeds, Orbitron).

The game object is exposed as `window.motif` for debugging in the browser console.
