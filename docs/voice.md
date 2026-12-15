# Voice

Every spoken line in `docs/script/fernmouth.md` (212 of them: VO and BARK) is in the game, one file per line at `public/assets/vo/<LINE-ID>.mp3`. Only the three CARD lines (AF-20, AF-21, SY-01) are text with no audio: they are title cards, not dialogue.

## The cast

Made with ElevenLabs (`eleven_v4`, audio tags inline) from Kevin's account, on the flow **Motif: Fernmouth script VO**. Voices are from the ElevenLabs library, picked against the casting notes in the script.

| Speaker | Library voice | Why |
| --- | --- | --- |
| Zorath | Craig | Loud, cocky, young; carries the shouts |
| Liora | Brooks | Warm, low and unhurried |
| Erynn | Therese | Dry and precise, softens on cue |
| Tavian | Montana | Deep and slow, counts in like a drummer |
| Cantor Vell | Annalise | Clean held tone for the sung lines, cracks well |
| Odalie | Nana Margaret | Old, wry, kind |
| Pip | Valf | Young and breathless |
| Hushguard, Hush Archer | The Curator | Calm monotone, then a helm filter (below) |

Lines were generated a speaker at a time in batches (`art/vo/batches.json`, 17 batches), then cut into single lines by aligning each take to the script words with faster-whisper (`art/vo/align.json`). Every cut file was transcribed back and compared to the script; all matched except two one-word clips whisper misheard ("Hup!", "Rest a bar."), which play correctly. Files are mono 64 kbps MP3, loudness-normalized to -16 LUFS, 4 MB in all. Hushguard and archer lines go through a helm filter: high-pass 180 Hz, low-pass 2.6 kHz and a short metallic echo.

23 lines were rewritten and re-voiced on 2026-12-13 (cold open, choir wakes, the campfire talk about Vell, boss intros and ending). Those were generated one line per call on the same voices, then trimmed and two-pass loudness-normalized to -16 LUFS with ffmpeg; ElevenLabs' own word timings confirmed each take matched the script.

26 more lines were voiced on 2026-12-14 so that every line a character says is spoken: Pip and Odalie's village scene (VL-01 to VL-18), the band's replies to them, the village tutorial lines (CO-07, CO-08, VL-22 to VL-25), the three ability lines when a choir wakes (FM-11, FM-21, FM-31, rewritten in first person so they sound right in the speaker's own voice), and Erynn's Rootbell line RB-37. Same voices, one line per call, two takes each on the flow **Motif: Fernmouth VO**, the take kept by ElevenLabs' word timings, then trimmed and two-pass loudness-normalized to -16 LUFS mono 64 kbps.

The raw takes and download links stay out of git (`.gitignore`). Measured line lengths are in `art/vo/durations.json`.

## How lines play

- `tools/build-script.mjs` turns `docs/script/fernmouth-lines.csv` and the durations into `src/data/script.ts`. Rerun it whenever the script changes.
- `src/audio/Voice.ts` plays them on its own bus (muted with the rest of the sound). Story lines queue one after another with subtitles. Barks come from pools by id prefix (`ZO-SW`, `HG-AT`), at most one every 4 seconds, never the same line twice in a row; hurt, low health and knockout barks always win the slot. Barks wait while story dialogue is playing.
- With sound off, subtitles still run on each line's measured length, so the story reads the same.
- Lines are fetched in the background after the game starts, story first.

## Where each line fires

| Lines | Event |
| --- | --- |
| CO-01 to CO-09 | New run, after the title |
| VL-01 to VL-07 | Walking up to Pip (within about two tiles), once |
| VL-10 to VL-17 | Walking up to Odalie at the well, the first time |
| VL-18 | Walking up to Odalie again after leaving her (each return) |
| VL-20 to VL-23 | The first village Hushguard closes in |
| VL-24, VL-25 | The village patrol falls |
| FM-01, 02, 03 | Entering North, South, Rootward Hollow |
| FM-10/11, 20/21, 30/31 | That hollow's choir wakes |
| FM-40 | All three choirs free |
| CF-01 to CF-13 | Reaching the campfire; the choice opens when Liora asks |
| CF-20 to 23 / CF-30 to 33 | Backing Zorath / backing Erynn |
| RB-01 to 05 / RB-10 to 14 | Boss start, by the campfire choice |
| RB-20 to 24 | Phase 1, every 6 to 10 seconds |
| RB-30, 31 | Phase 2 starts |
| RB-32 to 35 | A Resonant hit cracks her shield |
| RB-36 | Shield breaks |
| RB-40, 41 | Phase 3 starts |
| RB-43 / RB-44 | Tempo about to rush / drag |
| RB-42, 45, 46 | Phase 3, every 6 to 10 seconds |
| RB-50 to AF-21 | Vell falls, through the end card; then any button replays |
| SY-01 | Party wipe |
| SY-02 to 05 | The retry starts |
| Band barks | Swap in (in combat), handoff (on-beat swap), every 4th Resonant hit, Groove streak, each ability, last enemy of a group, big hit, under 25% health, knocked out, Encore; Erynn's reflect, Tavian's stun |
| Hushguard, archer | First attack of each kind, then sometimes on attack; sometimes on death; a Hushguard knocked off its feet |

VL-01 to VL-18 start when the band walks up to Pip or Odalie while exploring (`src/world/Villagers.ts`): never during the cold open, while other story lines are playing, or with an enemy within about 12 tiles. The player keeps control the whole time. A gold note over a villager means they have something new to say. In the ending, the camera visits the village for AF-01 to AF-03: Odalie steps off the glass, and Pip laughs on AF-02.
