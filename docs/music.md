# Music brief: The Deluxxe

Everything the game needs from the lab, island by island. Fernmouth is the slice that's built, so its list is complete and comes first. The other islands are proposals (see `gdd.md`) and their lists are a starting point.

## How the game uses music

The game is a beat clock first. Every attack, enemy swing and cooldown is timed to the tempo in `src/audio/BeatClock.ts`, and the player is judged to within about 90 ms of each beat. So the music has to be the clock, not decoration over it.

**Every track must:**

1. **Hold one exact tempo** to a click, with no drift, rubato or tempo ramps. Where a tempo change is the design (Vell's phase 3), record each tempo as its own file.
2. **Start on beat 1 at sample 0.** No pre-roll, no count-in, no silence before the downbeat. Put any pickup in a separate file.
3. **Loop on a bar line:** 8, 16 or 32 bars. Bounce the loop so the tail of the last bar flows into bar 1 (print the reverb tail and fold it back to the top), so the loop has no click or gap.
4. **Come as stems.** The game adds and removes layers as the player progresses. The standard stem set:
   - **Drums:** the pulse; always on during play.
   - **Bass:** the root.
   - **Harmony:** pads, keys, chords.
   - **Lead:** the melody or hook.
   - **Band:** four short instrument stems, one per member: Zorath's electric guitar, Liora's harp or lyre, Erynn's organ, Tavian's hand drums. The on-screen member's stem comes forward in the mix.
   - **Groove:** an extra layer (a counter-melody, horns, a gang shout) that fades in when the player hits three Resonant actions in a row.

   Every stem runs the full loop length, even when it's mostly silent, so they all line up.
5. **Name files with tempo and bars:** `fernmouth-explore_96bpm_16bars_drums.wav`.
6. **Format:** 48 kHz, 24-bit WAV, stereo. I'll make the web versions. Leave about -6 dB of headroom per stem with no master limiting, so stems can be summed in game.

**Stingers** are short one-shots in the island's key that the game drops on a bar line over the loop: 1 or 2 bars, starting on beat 1, ringing out naturally.

**The motif.** Pip's four-note whistle in Fernmouth is the game's main theme. Write it once, then hide it in every island's track, transposed to that island's key, and in every boss theme as the thing the boss is trying to drown out. The final boss is won by playing it.

## Fernmouth: D minor, 96 BPM

Swamp folk rock. Frogs, a big old bronze bell, acoustic guitar, brushed drums, warm bass. The script's chord loop so far is **Dm, Bb, F, C**, one bar each. One beat is 625 ms and one bar is 2.5 seconds.

| # | Track | Where it plays | Length | Notes |
| --- | --- | --- | --- | --- |
| 1 | **Motif (Title Theme)** | Title screen | 16 bars, loop | The main theme, introducing the four-note motif. Full band. Sets up the identity of the whole game. |
| 2 | **Glass Silence** | Cold open on the boat, and any glassed area before it's freed | 8 bars, loop | Almost nothing: a cold, high glassy drone on D with a soft heartbeat kick on every beat (the island's pulse, 96). No melody. Should feel like held breath. |
| 3 | **Fernmouth (Explore)** | Walking the island | 16 or 32 bars, loop, full stems | The island's song. It starts with only drums and bass, and each freed frog choir brings back a stem: harmony after the first hollow, lead after the second, everything after the third. Frog croaks on the off-beats are welcome. The motif is in the lead. |
| 4 | **Hollow Fight** | Combat in the fern hollows and the village patrol | 16 bars, loop, full stems | Same key and tempo, more drive: louder drums, distorted guitar, darker voicings. Crossfades from Explore on a bar line when a fight starts, and back when it ends. |
| 5 | **Choir Wakes** (stinger) | A frog choir is freed | 2 bars | Glass cracking on beats 1 to 4, then the frogs sing a D minor chord on the next downbeat. Could be a real choir of voices, croaking. |
| 6 | **Campfire** | The campfire scene and the choice | 16 bars, loop | Acoustic and close: one guitar, light shaker, maybe whistling. Half-time feel at 96. Lifts from D minor toward F major for warmth. Plays under fully voiced dialogue, so keep the midrange clear for voices. |
| 7 | **Cantor Vell I: Sustain** | Boss phase 1 | 16 bars, loop, full stems | One held, perfectly even D in a cold sung voice (Vell's note) under the whole track, never moving. The band plays around it in D minor, building tension against the drone. |
| 8 | **Cantor Vell II: Tone Shield** | Boss phase 2 | 16 bars, loop, full stems | Denser and colder: choir pads, Hushguard march percussion (armored stomps on 1 and 3), the D drone louder. |
| 9a | **Cantor Vell III: Cracked Voice (Rush)** | Boss phase 3, fast sections | 2-bar phrases, loop, at **108 BPM** | Her note wavers and cracks. The band is frantic and slightly ahead. Built in 2-bar blocks, because the game switches tempo every 2 bars. |
| 9b | **Cantor Vell III: Cracked Voice (Drag)** | Boss phase 3, slow sections | 2-bar phrases, loop, at **84 BPM** | Same material as 9a, heavy and slow, the note sagging flat. 9a and 9b should cut into each other at any 2-bar line. |
| 10 | **The Rootbell Rings** | Vell falls, the island wakes | About 16 bars, plays once | Silence for one full bar, then the bell rings in D and the whole Fernmouth theme returns in full, ending with a lift to D major. The emotional payoff of the slice. |
| 11 | **Harmonia Vision** (stinger) | The vision of the capital | 4 bars, no beat | The sound drops out. One huge low unison note from an orchestra, a baton tap, then silence. Dread. |
| 12 | **Credits: Louder Than All of Them** | Credits | A full song | A real Deluxxe song with vocals, using the motif. Zorath's last line in the slice is "Then we'll be louder than all of them." |

**Stingers** (1 bar each unless noted, in D minor):

| # | Stinger | Where it plays |
| --- | --- | --- |
| S1 | **Encore** | The band's ultimate goes off: all four instruments hit one huge chord together |
| S2 | **Groove** | Three Resonant actions in a row: half a bar, a quick rising lick |
| S3 | **Boss Down** | A boss phase breaks: 2 bars |
| S4 | **Band Falls** | Party wipe: a broken, descending phrase |
| S5 to S8 | **Swap-ins** | One beat each: a single hit on that member's instrument (guitar chord, lyre pluck, organ stab, drum hit), played when they swap in |

**Fernmouth total:** 13 loops and pieces plus 8 stingers. If the lab only has time for part of it, record **3, 4, 7, 8, 9a and 9b** first. Those carry the gameplay; the rest can stay greybox for a while.

## The other islands

Each island repeats the Fernmouth template: Silence (its own version), Explore with stems, Fight, a wake-up stinger, Campfire, three boss phases and a finale. Below is what makes each one different.

### Tidewheel: G minor, 84 BPM

Dub and roots reggae. Deep sub bass, tidal water percussion, echo-delay guitar skanks on the off-beat, half-time drums.

- **Explore and Fight:** the tide is the arrangement. A big swell (low boom, washing cymbal) lands on the downbeat of every fourth bar, which is when lanes flood in game.
- **Boss: Precentor Lull.** She slows everything down. Record the boss loop at **84, 72 and 60 BPM** in matching 4-bar blocks: the fight drags down through them, and Resonant hits push it back up.
- **Campfire:** Tavian's drum circle, all hand drums and voices.

### Lanternreach: F sharp minor, 120 BPM

Night-market disco funk. Four on the floor, slap bass, horn stabs, wah guitar.

- **Fight:** syncopated stabs on the "and" of each beat. The off-beat is the Resonant target here, so the off-beats must be clearly audible.
- **Call and response:** record 2-bar "call" phrases (horns or a singer) and matching 2-bar "answer" phrases on each band instrument. Enemies play a call and the band answers it in combat.
- **Boss: The Staccato Sisters.** Two singers trading chopped, stuttered phrases. Record a straight version and an off-beat version of the boss loop that can swap on any bar.

### Brightwater: E minor, 150 BPM

Punk and surf rock. Fast, raw, loud: overdriven guitar, fast snare, gang shouts. The fastest island; one beat is 400 ms.

- **Explore:** starts as Brightwater Silence, then a single unplugged guitar. Every relay amp the band reactivates adds a stem, until the island is a full punk show.
- **Boss: Provost Damper.** His theme is the absence of sound: a muffled, low-passed version of the Brightwater theme, as if heard through a wall. Encores briefly punch through to the full mix.
- **Campfire:** the quietest moment in the game. Zorath alone on an acoustic guitar playing a slow version of his home's song.

### Choirhold: B flat minor, 72 BPM in 6/8

Cathedral organ and choir over doom metal. Huge, slow and beautiful.

- **Meter:** the loops are in 6/8 (two big beats a bar, each split in three). The boss loop switches between 6/8 and 3/4 feel every 4 bars. Record both feels so they cut together.
- **Boss: The Archcantor.** A full choir singing in perfect unison. Partway through, a second voice breaks in singing harmony: Vell, awake and on the band's side. Record the Archcantor theme with and without Vell's harmony line.
- **Campfire:** Erynn on a small organ, playing the first piece Vell ever taught her.

### Harmonia: C major, then every key, 128 BPM

The finale. A full orchestra against the band, with every island's theme returning.

- **Explore:** grand, cold, perfect classical music in C major with no band in it. As districts are freed, each island's theme breaks in, in its own key.
- **Boss: Maevor Unison.** He conducts, so the orchestra follows his baton. Record the boss loop at 128 plus faster and slower versions he can switch between on a gesture.
- **Final phase:** silence. No track at all. Each Resonant hit plays the next note of the motif, a single band instrument at a time. Record the motif as single notes on all four instruments, in every key the islands used, so the game can play it note by note.
- **Ending:** the whole band and every island's voices playing the main theme together, in a major key.
