# Voice-over: Fernmouth

Every voiced line in the Fernmouth script (`docs/script/fernmouth.md` on main, exported to `fernmouth-lines.csv`) has an ElevenLabs take in `public/assets/vo/<LINE-ID>.mp3`. That is 185 lines: 183 takes plus two lines that reuse another take because the words are identical (`CF-33` uses `CF-23`, `TA-SW-01` uses `CO-06`).

## Voices

| Speaker | ElevenLabs voice | Voice id |
| --- | --- | --- |
| Zorath | Zorath (Motif), Kevin's pick | aJ9hEMTNHqylMgDMTQaz |
| Liora | Liora (Motif), Kevin's pick | quIUZNUXF838oUSfOHWt |
| Erynn | Erynn (Motif), Kevin's pick | xbRvsgRAYmCK2eloWGg4 |
| Tavian | Tavian (Motif), Kevin's pick | 8vcYKZnJOfiAXT21eIS0 |
| Cantor Vell | Trinity X (British, middle aged) | EtBr43MW0sMHh44Pdij6 |
| Hushguard | The Curator (flat, monotone) | gJ4a5qWqzRc6NDQT0dIz |
| Hush Archer | Female Humanoid, Futuristic | ZD29qZCdYhhdqzBLRKNH |
| Odalie | Nana Margaret | xIzR6egd3S3LJZbVW0c1 |
| Pip | VALF (child) | loY1uopAz31XyhAEhNSa |

Model: Eleven v4 (`eleven_v4`), one take per line. Everything sits on the ElevenLabs flow "Motif: Fernmouth VO" (id `Z0kEU1UrZ1dLGorf3s4H`), so any line can be redone there. The full pass cost about 3,470 credits (about half a credit per character).

Hushguard and Archer lines get their helm sound in the game (low-pass plus a short metallic ring, `src/audio/Voice.ts`), not in the file, so the filter can be tuned without re-voicing.

### Where the prompt differs from the script

The voice text is the script's text with its [tags], except for these small changes so Eleven v4 reads them as delivery and not as words:

- Vell: `[sung, ...]` became `[singing, ...]`.
- RB-50: the semicolon in the stage tag became a comma.
- VL-21 `[grinning]` became `[playful]`; CF-31 "then grinning" became "then playful".
- AF-01 `[laughs, steps forward]` became `[laughs]`; SY-04 `[gets up]` became `[determined]`.
- CF-12 `[to the player]` became `[warm]`; CF-05 `[beat, then quieter]` became `[pause, then quieter]`.
- ZO-DN-01 and ER-DN-01 `[falling]` became `[weakly]`.

## In the game

- `src/data/voLines.ts` holds each voiced line's speaker and subtitle. It is generated: `node tools/vo-lines.mjs docs/script/fernmouth-lines.csv`.
- `src/audio/Voice.ts` plays them through the beat clock's master bus (so mute works) and shows the subtitle at the bottom of the HUD. One voice at a time:
  - Story conversations (`say`) play in order and cut off any bark.
  - Combat barks (`bark`) pick at random from a group, never the same line twice in a row, at most one every 4 seconds. Hurt, low health, knocked out and Encore barks skip the wait. Barks never interrupt a story line.
  - A missing file only drops the audio; the subtitle still shows.
- All 185 files (about 6.4 MB) are fetched when the island loads. Only the last 40 decoded lines stay in memory, which keeps the iPad happy.

Where each line fires (`src/scenes/FernmouthScene.ts`):

| Lines | When |
| --- | --- |
| CO-01 to CO-06 | Cold open, just after the island loads (not on a retry or the boss checkpoint) |
| CO-09 | 5 seconds after the cold open, if Zorath is out |
| VL-20, VL-21 | The first village Hushguard comes within about 150 px |
| FM-01 to FM-03 | Entering each hollow |
| FM-10, FM-20, FM-30, FM-40 | A choir is freed; FM-40 after the last one |
| CF-01 to CF-12 | Reaching the campfire. Any button skips a line; the choice opens when the talk ends |
| CF-20 to CF-23, CF-30 to CF-33 | After the choice |
| RB-01 to RB-05 or RB-10 to RB-14 | Boss start, picked by the campfire choice |
| RB-20 to RB-24 | Phase 1, one bark every 6 to 10 seconds |
| RB-30, RB-31 / RB-32 to RB-35 / RB-36 | Phase 2 start / shield cracks / shield breaks |
| RB-40, RB-41 / RB-43 or RB-44 / RB-42, RB-45, RB-46 | Phase 3 start / tempo warning (rush or drag) / tempo change |
| RB-50 to RB-53, AF-01 to AF-05, AF-10, AF-11 | Vell falls, then the aftermath. Any button skips a line; restart waits until the talk ends |
| SY-02 to SY-05 | Retrying after a party wipe |
| Band barks | Swap in (70%), handoff on the beat, every 4th Resonant hit, a Groove streak starts, abilities (60%), last village enemy falls, big hit, dropping under 25%, knocked out, Encore, Erynn's reflect (50%), Tavian's stun (50%) |
| Enemy barks | First sight of the band (50%), attack windup (25%), stunned, falling (40%) |

The TEXT lines (VL-22 and so on) stay as short toasts; they were never voiced.

## Re-doing or adding lines

1. Generate the new take on the "Motif: Fernmouth VO" flow with the speaker's voice id above.
2. Get its download link (the links expire about two hours after they are made) and add a line to a manifest: `<LINE-ID> <session>/<generation>/<expires>/<signature>`.
3. On the Mac (the cloud container cannot reach elevenlabsusercontent.com): `node tools/fetch-vo.mjs path/to/manifest.txt`. Takes land in `art/vo/takes/` (gitignored) and are trimmed into `public/assets/vo/`.
4. If the words changed, re-export the CSV and run `node tools/vo-lines.mjs`.

`node tools/fetch-vo.mjs` with no manifest just re-installs everything in `art/vo/takes/`.
