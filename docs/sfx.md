# Sound effects

Made with ElevenLabs Sound Effects v3 (`eleven_text_to_sound_v3`, prompt influence 0.3) from Kevin's Creator account, on the flow **Motif: Fernmouth SFX**. Each sound has 4 takes at about 8 credits a take. The first batch of 26 sounds cost about 870 credits.

No music here: every prompt is a non-melodic sound. The two short melodic stings (Encore fallback, boss victory) stay as greybox beeps until The Deluxxe record stingers.

## How sounds get into the game

1. Takes download to `art/sfx/takes/<key>-<n>.mp3` with `node tools/fetch-sfx.mjs <manifest.json>`, which also installs take 1. Short-form manifests need `ELEVENLABS_WORKSPACE=<your workspace id>` in `.env.local` (git-ignored, next to `FAL_KEY`); the ID is the long hex segment after `/workspace/` in any ElevenLabs download link.
2. Listen, then swap a take in with `node tools/fetch-sfx.mjs --pick dash=3 encore=2`.
3. The game loads `public/assets/sfx/<key>.mp3` at start (`src/audio/BeatClock.ts`, `loadSamples`). A missing file falls back to the old oscillator beep, so the build never breaks.
4. To add a sound: add its key to `src/audio/sfxList.ts`, then call `this.clock.cue('<key>', gain, [fallback beep args])`.

## The list

| Key | Where it plays | Prompt |
| --- | --- | --- |
| dash | Dodge dash | Quick cloth whoosh of a short dodge dash, close-mic, airy, no impact |
| zorath-chord-slash | Zorath basic | Fast blade swing slash fused with a distorted electric guitar pick scrape, short, bright and crunchy |
| zorath-power-slide | Zorath ability 1 | Electric guitar slide rising in pitch with a sliding boot scrape across wet stone, half a second |
| zorath-feedback-burst | Zorath ability 2 | Burst of screaming amplifier feedback exploding into a fiery whoomp, crackling embers tail |
| liora-note-bolt | Liora basic (also the shield reflect, pitched up) | Small magic projectile launch, single plucked harp string with a sparkling zip, short |
| liora-rain-arpeggio | Liora ability 1 (heal zone) | Gentle healing rain spell, soft water droplets with glassy sparkle shimmer, calm |
| liora-tempo-hymn | Liora ability 2 (band buff) | Power-up buff aura swelling upward, warm bright shimmer with a soft whoosh, one second |
| erynn-chord-pulse | Erynn basic | Short pulse shockwave from a reedy pipe organ blast, airy thump, ripple outward |
| erynn-shell-shield | Erynn ability 1 | Magic shield forming, hollow seashell resonance swelling into a protective hum, clean |
| erynn-hanging-chord | Erynn ability 2 | Lingering magical drone field humming in place, steady organ-like resonance with slow wobble |
| tavian-drum-slam | Tavian basic | Heavy war drum slam impact, deep boom with a splash of water, punchy |
| tavian-stomp | Tavian ability 1 | Massive ground stomp shockwave, low sub boom, mud and pebbles scattering, rumble tail |
| tavian-buoy-roll | Tavian ability 2 | Hollow wooden barrel buoy rolling fast across wet planks, rumbling clunks |
| encore | Encore release | Huge ultimate attack release, bright cymbal crash and thunderous boom with sparkling debris tail |
| swap | Band member swap | Quick character swap tag, snappy guitar cable plug-in click with a tiny whoosh |
| shield-crack | Cantor Vell's tone shield cracks | Thick glass armor cracking under a hit, sharp splintering crack, no full shatter |
| enemy-shatter | Enemy defeated | Small glass creature shattering into tinkling shards, bright crisp burst |
| player-hurt | Player takes a hit | Player taking a hit, dull body impact thud with a short grunt-free whoosh, no voice |
| hushguard-slam | Hushguard attack lands | Armored glass guard slamming a heavy crystal mace into the ground, deep clang and glassy ring |
| glass-freeze | Unison Choir glasses the ground (boss rings) | Water and mud freezing into glass, crystallizing crackle spreading, cold glassy tinkle |
| glass-thaw | Glass tiles melt back to mud | Thin glass sheet shattering then a wet mud squelch as it melts back to swamp |
| step-mud | Footsteps on mud and fern | Single footstep on soft wet mud, light squelch, close-mic |
| step-glass | Footsteps on glass | Single footstep on thick glass, hard clicky tap with a faint ring, close-mic |
| choir-freed | A frog choir is freed | Glass frog statues cracking open and a chorus of swamp frogs croaking back to life at dusk |
| ui-move | Menu cursor (no menu yet, ready for one) | Soft UI menu cursor move tick, tiny wooden click, clean and short |
| ui-confirm | Title screen start | UI confirm select, bright glassy chime ping, clean and short |

## Tuning notes

- Feedback Burst and Rain Arpeggio came back 5 to 8 seconds long. The trim only cuts silence, so if they ring too long in play, cut them in an editor or lower their gain in the `cue` call.
- Footsteps play twice per beat while moving, at gain 0.35 with a small random pitch wobble so they do not sound like a machine gun.
