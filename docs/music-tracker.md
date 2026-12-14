# Music tracker

What The Deluxxe has recorded against the music brief (`docs/music.md`, also `music-brief.pdf`), and what the game does with it. Update this after every lab session.

## Where it stands

**Fernmouth: 8 of 13 tracks, 0 of 8 stingers.** All six the brief says to record first (3, 4, 7, 8, 9a, 9b) now play: 8, 9a and 9b are built from Vell I rather than recorded fresh (below).

| # | Track | Recorded | In the game |
|---|---|---|---|
| 1 | Motif (Title Theme) | 2026-12-12, full mix, 16 bars | Title screen |
| 2 | Glass Silence | 2026-12-12, full mix, 8 bars | Under the cold open dialogue on the dock, and on game over |
| 3 | Fernmouth (Explore) | 2026-12-12, all 9 stems, 16 bars | Walking the island; stems come back as choirs are freed (below) |
| 4 | Hollow Fight | 2026-12-13, 9 stems + full band reference, 16 bars. **In A minor, not D minor; Zorath stem is a copy of lead** (below) | During a hollow fight, full band whatever the choir count. Zorath's stem is left out until a re-bounce |
| 5 | Choir Wakes (stinger) | no | Not wired (stinger playback is not built yet) |
| 6 | Campfire | no | Wired. Until then, a thinned Explore: bass, harmony and Liora's harp, no drums |
| 7 | Cantor Vell I: Sustain | 2026-12-13, 7 stems (drone, no harmony, lead or Erynn) + full band reference, 16 bars | Boss phase 1, full band with the drone always up |
| 8 | Cantor Vell II: Tone Shield | 2026-12-13, 2 stems (stomps, choir pad), 16 bars, layered on Vell I's 7 | Boss phase 2, and phase 3's opening bars at 96 |
| 9a | Cantor Vell III: Rush (108) | Not recorded: Tone Shield's 9 stems time-stretched to 108 by the bake | Boss phase 3, the two bars at a time she rushes |
| 9b | Cantor Vell III: Drag (84) | Not recorded: Tone Shield's 9 stems time-stretched to 84 by the bake | Boss phase 3, the two bars at a time she drags |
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

Music drops to half volume while a voiced line plays. When no recorded track covers the current tempo, the greybox click and bass come back on the next beat; with Rush and Drag in, that no longer happens anywhere in the game.

**Hollow Fight and Vell I** play the whole band (drums, bass, harmony, lead at 1, the on-screen member at 0.9, the other three at 0.4), plus Vell's drone at 1 in the boss. The choir count only thins Explore. Groove rides the same Resonant streak on every track. In game mix terms, a hollow fight lands about 2 dB above full Explore and 4 dB above first-minute Explore, and Vell I about the same as the fight, so no per-track gain was needed.

## How Cantor Vell plays

Kevin's call (2026-12-13): no new songs for phases 2 and 3. The whole fight is Vell I's song.

- **Phase 1** is Vell I: Sustain.
- **Phase 2** is Tone Shield: the same seven Sustain stems plus the lab's stomps (half-time, on beats 1 and 3) and choir pad (one held sung D, like the drone). The manifest points Tone Shield at Sustain's MP3s rather than copying them, and they decode once. A stem the game has never named plays at full, so the stomps and choir pad need no mix line.
- **Phase 3** is Tone Shield at 96 until the first lurch, then Rush (108) and Drag (84) in turn, two bars each. `npm run music` makes both from the whole Tone Shield set with Rubber Band (`brew install rubberband`; without it the bake falls back to ffmpeg, which smears drum hits, and says so).

The four tracks are one song to the game (`SONGS` in `src/audio/Music.ts`). Moving from phase to phase, or tempo to tempo, carries on from the same bar instead of restarting, and the song's bar 1 always sits on a two-bar line. Phase 3 books each tempo change on the beat clock a bar ahead, for the next two-bar line (`setBpmAt`), and the music swaps to the Rush or Drag version on that same beat with a 30 ms crossfade, so each two-bar block is one chord of the Dm, Bb, F, C walk. Rush and Drag start decoding when phase 2 begins.

Checked in the browser by pushing Vell through all three phases: every lurch landed on a two-bar line, the music handed over on the same beat and kept its place in the song, and the greybox click never came in.

## Adding what the lab records

1. Put the WAVs in `art/music/masters/`, named like the brief: `<track>_<bpm>bpm_<bars>bars_<stem>.wav`, or no `_<stem>` for a full mix. A `_fullband` file is a reference bounce and is skipped. Other spellings the lab uses go in `TRACK_ALIASES` in the bake (`cantor-vell-toneshield` is there). The masters are kept out of git; keep your own copy. Not in `public/`: anything there ships with the site.
2. `npm run music`. For every master it cuts the file to exactly its bars, folds any reverb tail back onto bar 1, takes it down 6 dB, writes an MP3 to `public/assets/music/<track>/`, and rewrites `manifest.json`.
   With Rubber Band the bake takes about two and a half minutes, nearly all of it stretching Rush and Drag. Since 2026-12-13 this Mac encodes with LAME 4.1 (Homebrew upgraded it alongside Rubber Band), so a rebake rewrites every MP3 even where the audio is the same. Commit only the tracks you meant to change and `git checkout --` the rest.
3. If the track is one the game already asks for (the table above), it plays. A new one gets a `TrackId` in `src/audio/Music.ts` and a line in `updateMusic()`.

Levels are set by ear in two places: `TRACK_GAIN` in `src/audio/Music.ts` (per track) and the mix in `updateMusic()` (per stem). In the browser console, `motifClock.music.setMix({ drums: 0.7 })` changes a stem live.

## Notes for the lab, from the 2026-12-12 session

- **Tempo: spot on, start points not.** Every stem holds 96.00 BPM with no drift across 16 bars. But checked against the full band mix (2026-12-13, below), four stems do not start on beat 1. Onset fitting alone could not catch this, because a stem that starts a whole bar late still lands on the beat grid.
- **Format:** everything came as 44.1 kHz, 16-bit. Fine for the game; 48 kHz, 24-bit is still the ask if the session makes it easy.
- **Levels:** most stems peak within half a dB of full scale, which looks like each one was normalized on its own. That loses the balance between them, and summed they would hit about +4 dB. Please bounce stems at their mix levels with the faders where they were, about -6 dB peak, no normalizing.
- **Lengths:** the stems are not all the same length. Some carry 1.5 to 7.4 seconds of tail past bar 16, some stop at 38.5 seconds, and Glass Silence runs 9.7 seconds past bar 8. The bake tool fixes all of this, so nothing needs redoing, but bouncing every stem to the same length with the tail folded in is the ask going forward.

## Stem alignment, from the 2026-12-13 full band mix

The lab sent a full band mix of Fernmouth Explore (`fernmouth-explore_96bpm_16bars_fullband.wav`) and a new groove stem. Using the full band as the timing reference, each stem was cross-correlated against it, then checked bar by bar (every bar must agree, to the sample) and against an onset-envelope match. Beat 1 of the full band itself sits at sample 6835 (0.155 s in), with a quiet pickup about 12 ms before it.

| Stem | Where beat 1 was in the file | Fix in the aligned copy |
|---|---|---|
| Groove (new, 2026-12-13) | sample 0 | none |
| Drums, lead, Tavian | sample 0 | none |
| Harmony | sample 3 (0.07 ms late) | trimmed 3 samples |
| Zorath, Erynn | 110,250 samples (one bar, 2.5 s) before the file starts | padded one bar of silence |
| Liora | 110,251 samples before the file starts | padded 110,251 samples |
| Groove (old, 2026-12-12) | one bar before the file starts | superseded by the new groove |
| Bass | could not be pinned | none, left as recorded |

- **Bass:** the bass in the full band is not the same waveform as the bass stem (different render or processing), so no single offset matches. Its loudness envelope puts it within about 6 ms of the others, so it is not a bar or a beat out. Ask the lab whether it is the same take.
- **Tavian** repeats almost identically every bar, so its bar placement cannot be heard either way; the beat phase is exact.
- Aligned copies are in `art/music/aligned/` (kept out of git like the masters). They are sample-exact pad and trim of the originals: same rate, bit depth and gain. The originals are untouched: the 2026-12-12 masters in `art/music/masters/`, and the Explore full band and new groove the lab sent on 2026-12-13 in `art/music/masters/2026-12-13/`. The bake ignores subfolders, so nothing there is baked until it is aligned and pointed at.
- **In the game:** groove, Zorath, Erynn, Liora and harmony are baked from the aligned copies (2026-12-13), so every Explore stem now starts on beat 1. Before this, Zorath, Erynn, Liora and the old groove played one bar early against the arrangement.
- **Bar 1 of Zorath, Erynn and Liora** only has what their tails fold back onto it (about 1 s for Zorath and Erynn, 2.5 s for Liora), because the lab bounced them starting at bar 2. If those parts play in bar 1 of the full band, ask for re-bounces from bar 1.

The bake now picks up an aligned copy by itself: for every master it uses `art/music/aligned/<same name>` when that exists, so a plain `npm run music` keeps the fix. `MUSIC_MASTERS=<dir>` still bakes from another folder.

## Notes for the lab, from the 2026-12-13 session (Hollow Fight, Cantor Vell I)

Checked every stem against its full band reference: per-stem offset by cross-correlation and by spectrogram onsets, attack timing against the 96 BPM grid, key and chord per bar, tuning against A440, and duplicates.

**What is right.** Every stem starts on beat 1 at sample 0 this time, and the full band bounces do too, so nothing needed aligning. On-beat attacks land within 2 ms of the grid on drums, groove, Tavian and Liora, and everything is within a few cents of A440. Vell I follows the brief closely: the bass walks Dm, Bb, F, C two bars each (Fernmouth's loop at half speed), Liora is clearly D minor, and the drone is one sung D4 that holds pitch (median 3 cents flat). Its F sharp and C are just the 5th and 7th harmonics of a sung D.

**Fix in a re-bounce:**

- **Hollow Fight is in A minor, not D minor.** The brief asks for the same key and tempo as Explore. Harmony, Erynn, lead and Liora use A, C, D, E with almost no F or Bb, and the bass leans hard on A and G sharp. A minor is close to D minor, so the crossfade from Explore does not clash badly, but the change of key on every fight is audible. Ask whether that was deliberate.
- **Hollow Fight `zorath` and `lead` are the same file**, sample for sample. One of them is the wrong bounce; the distorted guitar the brief asks for is probably the missing one. The game uses lead and leaves Zorath out until a re-bounce; the duplicate WAV is parked in `art/music/masters/2026-12-13/`, where the bake does not look.
- **Hollow Fight `erynn` is a 97% match to `harmony`**: the organ is doubling the pad chords. Fine if intended; it means Erynn swapping in does little.
- **Vell I has no harmony, lead or Erynn stem.** The brief asks for full stems. With the drone and the band it still sounds complete, but Erynn's swap-in is silent in the boss.
- **Vell's drone is not quite flat:** it dips about 4 dB in the last bar of every four, like a breath, and wobbles about 30 cents either side of D. The brief asks for one held, perfectly even note.
- **The full band bounces are not mixes of these stems.** Drums, groove and Vell's Zorath match the reference; the melodic stems barely register in it, so the full band looks like its own render. Good for a listen, not usable as a level reference.
- **Same as last time:** 44.1 kHz, 16-bit (ask is 48 kHz, 24-bit); every stem normalized to -0.1 dBFS on its own (summed they hit +9.6 dBFS in Hollow Fight and +5.3 in Vell I); tails from 0 to 7.4 s. The bake fixes all of these, but stems at mix level with -6 dB headroom would let the game hear the lab's balance instead of guessing it.
