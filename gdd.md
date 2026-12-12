# Motif of the Cadence Collective: Game Design Document

## Pitch

A pixel art action RPG where music is magic. A four-piece band sails the Cadence Isles, island by island, to wake every place the Unison Choir has sung into silent glass. Combat is real time and every move hits harder on the beat. Each island has its own key, tempo and boss, and its music is also its combat rule.

**Genre:** 3/4 view pixel art action RPG with beat-locked combat.
**Platform:** web, built for iPad and gamepad first; keyboard works too.
**Stack:** Phaser 3, TypeScript, Vite. Static build, GitHub Pages.
**Music:** an original score by The Deluxxe. Until it lands, a 96 BPM click track in D minor stands in.

## Pillars

1. **Music is the verb.** Attacking, dodging, swapping, healing and solving all happen to the beat. If an action could happen in a silent game, it should get a musical version before it ships.
2. **Music is the story.** The villains want one note forever. The heroes are a band. Every island's plot is about a sound that was taken and getting it back, and every boss is a musical idea turned into a fight.
3. **The band is the party.** Four members, one on screen at a time, swapped freely. Each one plays a different instrument, fights a different way and owns part of the story.
4. **Readable on the beat.** Every enemy attack is telegraphed one beat ahead and lands on a beat, so the music tells the player when to move.

## World

The **Cadence Isles** sit in permanent twilight: violet and amber skies, dark water, bioluminescent ferns. Each island chose its own key long ago, and its people, animals and landmarks sing in it.

The **Unison Choir** believes difference is the source of all pain, and that one even note forever is the only kindness. Its officers are cantors and choristers who filed their own voices down to a single pitch. Where they sing, the world turns to glass. It isn't dead, just stopped. The Choir's soldiers, the **Hushguard**, wear sealed helms that let them hear only that one note.

At the top sits **Maevor Unison, the Silent Conductor**, in the capital, **Harmonia**. He never speaks. He raises a baton and islands go still.

## The band (the Cadence Collective)

| Member | Instrument | Role | Basic | Ability 1 | Ability 2 | Story thread |
| --- | --- | --- | --- | --- | --- | --- |
| **Zorath** | Emberwood guitar | Melee bruiser | Chord Slash | Power Slide (dash through) | Feedback Burst (fire ring) | His home island, Brightwater, went quiet and he was too slow. He's loud on purpose. |
| **Liora** | Starstring lyre | Ranged support, band leader | Note Bolt | Rain Arpeggio (heal zone) | Tempo Hymn (band damage buff) | Keeps everyone fed and together. Carries the map. |
| **Erynn** | Shell organ | Control caster | Chord Pulse (area) | Shell Shield (reflects bolts) | Hanging Chord (drone field) | A Choir conservatory student who walked out. Cantor Vell taught her. |
| **Tavian** | Tidedrums | Heavy hitter, timekeeper | Drum Slam | Stomp (stun) | Buoy Roll | Counts the band in. Gentle, slow, unshakable. |

## Core combat

- **The beat.** A Web Audio clock drives everything (`src/audio/BeatClock.ts`). Cooldowns are counted in beats so they follow the tempo.
- **Resonant.** Any action within about 90 ms of the beat (130 ms on touch) does 1.5x damage, grows in size and refunds half its cooldown. Resonant hits interrupt enemy windups and crack beat-tuned shields.
- **Groove.** Three Resonant actions in a row start a Groove: more damage and faster Encore gain.
- **Handoff.** Swapping members on the beat leaves a gift from the member who left.
- **Encore.** A meter filled by Resonant play. Spending it is the band's ultimate.
- **Cohesion.** A band-trust stat moved by story choices. It changes how strong Handoffs and Encore fills are.
- **Enemies on the beat.** Hushguard wind up and swing on a beat, archers draw and loose on the next beat, Glass Wisps lunge on the beat and drain the Encore. Tuning lives in `src/combat/Feel.ts` (see `docs/combat-feel.md`).

## Structure

The game is a tour. Each island is a self-contained level of about 25 to 35 minutes with the same shape:

1. **Arrival.** The boat docks into silence. The island's music is missing.
2. **Wake the island.** Two to four areas, each holding something the Choir glassed: a choir, a landmark, a crowd. Freeing each one brings back a layer of the island's music and unlocks a band ability.
3. **Campfire.** The band talks, and the player backs one member's plan. That choice changes the boss intro and the band's stats for the fight.
4. **Boss.** A Choir officer whose fight is built on one musical idea, in three phases.
5. **Aftermath.** The island's song returns in full, then a vision points to the next island.

Glassed areas play the island's track with stems missing. Every area you free adds a stem back, so the player hears the island heal.

## Islands

Fernmouth is built. The rest are proposals, each designed with its music; the track briefs are in `docs/music.md`.

| # | Island | Key and tempo | Sound | Boss | Musical mechanic | Story focus |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **Fernmouth** (built) | D minor, 96 | Swamp folk rock: frogs, bells, acoustic guitar | Cantor Vell | One endless note: glass spreads, a Resonant-only shield, then a cracked voice that makes the tempo lurch between 84 and 108 | Erynn and her old teacher |
| 2 | **Tidewheel** | G minor, 84 | Dub and roots: deep bass, tidal drums, half-time | Precentor Lull | The tide runs on the bar: lanes flood on the downbeat of every fourth bar. Lull slows the world toward 60 BPM and Resonant hits drag it back up. | Tavian's harbor home, his old drum circle glassed |
| 3 | **Lanternreach** | F sharp minor, 120 | Night-market disco funk: four on the floor, slap bass, horns | The Staccato Sisters | Syncopation: the beat moves to the off-beat, so the Resonant window shifts to the "and". Call and response: enemies play a phrase and the band answers it. | Liora's past as a festival organizer, a crowd that forgot how to dance |
| 4 | **Brightwater** | E minor, 150 | Burned-out punk and surf rock: fast, loud, raw | Provost Damper | Dead amps: plug into relay amplifiers to push sound zones outward and reclaim ground. Damper absorbs sound, so only Encores and amp blasts hurt him. | Zorath goes home |
| 5 | **Choirhold** | B flat minor, 72 in 6/8 | Cathedral organ and choir, doom metal underneath | The Archcantor, with Vell waking | Meter shifts: the beat switches between 6/8 and 3/4 (a hemiola), so the Resonant pattern changes mid-fight. Waking Vell turns her into a guest voice. | Erynn's conservatory; redeeming Vell |
| 6 | **Harmonia** | C major, then every key, 128 | Full orchestra against the band, all six islands' themes | Maevor Unison | The conductor's baton is the telegraph, and he changes tempo on a gesture. In the final phase the music stops completely and every Resonant hit plays the next note of the main theme. The band keeps the beat alive. | All four, and the whole tour behind them |

**The motif.** Pip's four-note whistle in Fernmouth is the game's main theme. It's hidden in every island's track, in each island's key, and the final boss is won by playing it.

## Art direction

- 3/4 top-down pixel art on a 640 x 360 screen with 16 x 16 tiles. Characters are 32 x 48 and bosses 64 x 96, on one locked 52-color dusk palette (`tools/palette.mjs`).
- Painted with Nano Banana on fal against one approved style key, then snapped to the grid and palette by `tools/snap.mjs`, with normal maps for lighting. The pipeline is in `docs/art-pipeline.md`.
- Each island gets its own palette accent inside the shared 48 colors: Fernmouth teal ferns, Tidewheel sea green, Lanternreach warm lantern gold, Brightwater ash and ember, Choirhold stained-glass violet, Harmonia white marble and gold.
- Glass is the villain's material everywhere: pale blue, clean and wrong.

## Audio direction

- **Music:** The Deluxxe. Every track is locked to a click, starts on a downbeat and loops on a bar line, with stems the game can bring in and out. Each member's instrument comes forward in the mix while that member is on screen. Full specs and track lists are in `docs/music.md`.
- **Sound effects:** ElevenLabs Sound Effects, non-melodic only, listed in `docs/sfx.md`.
- **Voice:** every story line and combat bark is voiced with ElevenLabs, with subtitles always on. See `docs/voice.md` and `docs/script/`.

## Controls

Gamepad, keyboard and iPad touch through one input layer (`src/input/Controls.ts`). The full table is in the README.

## Scope and status

- **Built:** the Fernmouth slice, playable start to finish: beat combat, band swap, three hollows, campfire choice, the three-phase Cantor Vell fight, and the full voiced script. The band, enemies, boss, map and props are all painted, with walks in every direction, attacks, ability casts and hurt reactions for the band.
- **Next:** record The Deluxxe's Fernmouth tracks and wire stems into `BeatClock`, then run the blind critic round on the slice.
- **Open question:** how many islands to commit to. The slice proves the loop. Each new island costs a map, a boss, a script, a voice pass and a music set, so the next commitment is probably one island (Tidewheel) built to the same bar before deciding on the full tour.
