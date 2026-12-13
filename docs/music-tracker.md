# Music tracker

What The Deluxxe has recorded against the music brief (`docs/music.md`, also `music-brief.pdf`), and what the game does with it. Update this after every lab session.

## Where it stands

**Fernmouth: 3 of 13 tracks, 0 of 8 stingers.** Of the six the brief says to record first (3, 4, 7, 8, 9a, 9b), one is done.

| # | Track | Recorded | In the game |
|---|---|---|---|
| 1 | Motif (Title Theme) | 2026-12-12, full mix, 16 bars | Title screen |
| 2 | Glass Silence | 2026-12-12, full mix, 8 bars | Under the cold open dialogue on the dock, and on game over |
| 3 | Fernmouth (Explore) | 2026-12-12, all 9 stems, 16 bars | Walking the island; stems come back as choirs are freed (below) |
| 4 | Hollow Fight | **next** | Wired: plays during a hollow fight as soon as it exists. Until then, Explore keeps going |
| 5 | Choir Wakes (stinger) | no | Not wired (stinger playback is not built yet) |
| 6 | Campfire | no | Wired. Until then, a thinned Explore: bass, harmony and Liora's harp, no drums |
| 7 | Cantor Vell I: Sustain | **next** | Wired: boss phase 1. Until then, the greybox click |
| 8 | Cantor Vell II: Tone Shield | **next** | Wired: boss phase 2. Until then, the greybox click |
| 9a | Cantor Vell III: Rush (108) | **next** | Not wired: phase 3 switches tempo every 2 bars, which needs its own code |
| 9b | Cantor Vell III: Drag (84) | **next** | Not wired, same as 9a |
| 10 | The Rootbell Rings | no | Wired. Until then, the full Explore mix plays when Vell falls |
| 11 | Harmonia Vision (stinger) | no | No scene for it yet |
| 12 | Credits: Louder Than All of Them | no | No credits yet |
| S1 to S8 | Encore, Groove, Boss Down, Band Falls, four swap-ins | no | Not wired; the ElevenLabs SFX cover these for now |

"Wired" means the game already asks for the track by name, so dropping the WAVs in and running `npm run music` is all it takes.

## How Explore plays

All nine stems run all the time, locked to the beat clock; the game only moves their levels.

| Stem | When it is up |
|---|---|
| Drums, bass | Always |
| Harmony | After the first freed choir |
| Lead | After the second |
| Zorath, Liora, Erynn, Tavian | The on-screen member's instrument is always up and forward (0.9); the other three join at 0.4 after the third choir |
| Groove | Fades in fast on a three-Resonant streak; fades out over a bar and a half when the streak breaks or goes quiet for a bar |

One call to check: the brief says Explore starts with only drums and bass, but here the on-screen member's instrument plays from the start, so swapping is audible in the first minute. To follow the brief exactly, change `band(...)` in `updateMusic()` in `src/scenes/FernmouthScene.ts`.

Music drops to half volume while a voiced line plays. When no recorded track covers the current tempo (the boss right now), the greybox click and bass come back on the next beat.

## Adding what the lab records

1. Put the WAVs in `art/music/masters/`, named like the brief: `<track>_<bpm>bpm_<bars>bars_<stem>.wav`, or no `_<stem>` for a full mix. The masters are kept out of git; keep your own copy.
2. `npm run music`. For every master it cuts the file to exactly its bars, folds any reverb tail back onto bar 1, takes it down 6 dB, writes an MP3 to `public/assets/music/<track>/`, and rewrites `manifest.json`.
3. If the track is one the game already asks for (the table above), it plays. A new one gets a `TrackId` in `src/audio/Music.ts` and a line in `updateMusic()`.

Levels are set by ear in two places: `TRACK_GAIN` in `src/audio/Music.ts` (per track) and the mix in `updateMusic()` (per stem). In the browser console, `motifClock.music.setMix({ drums: 0.7 })` changes a stem live.

## Notes for the lab, from the 2026-12-12 session

- **Tempo: spot on.** Every stem fits 96.00 BPM with beat 1 at sample 0 and no drift across 16 bars (onset fits within 5 ms). This is the part that matters most, and it is right.
- **Format:** everything came as 44.1 kHz, 16-bit. Fine for the game; 48 kHz, 24-bit is still the ask if the session makes it easy.
- **Levels:** most stems peak within half a dB of full scale, which looks like each one was normalized on its own. That loses the balance between them, and summed they would hit about +4 dB. Please bounce stems at their mix levels with the faders where they were, about -6 dB peak, no normalizing.
- **Lengths:** the stems are not all the same length. Some carry 1.5 to 7.4 seconds of tail past bar 16, some stop at 38.5 seconds, and Glass Silence runs 9.7 seconds past bar 8. The bake tool fixes all of this, so nothing needs redoing, but bouncing every stem to the same length with the tail folded in is the ask going forward.
