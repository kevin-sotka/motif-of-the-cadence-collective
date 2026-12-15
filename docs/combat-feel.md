# Combat feel

Everything that controls how a hit feels lives in `src/combat/Feel.ts` under `FEEL`. Open the game, then change values live from the browser console through `window.motifFeel` (for example `motifFeel.hitstop.light = 60`). Add `?feel` to the URL to see how many milliseconds off the beat each press was.

## On every hit

| Layer | Light hit | Heavy hit | Resonant adds |
| --- | --- | --- | --- |
| Hitstop (world freezes) | 40 ms | 75 ms | +25 ms |
| Screen shake | 70 ms, small | 130 ms, medium | a little more on light hits |
| Camera kick toward the hit | 1.5 px | 3.5 px | |
| Target flash and squash | white 110 ms, 20% squash | 30% squash | |
| Sparks | 5 white | 5 white | 9 gold, plus a gold ring at the hero's feet |
| Knockback | about 15 px | 23 to 33 px | |

Kills freeze for 85 ms and burst into glass shards. Getting hit freezes for 70 ms with a red spark burst. Hushguard blocks throw grey sparks and clank.

**Resonant hits interrupt.** A Resonant hit on a Hushguard mid-windup or an archer with a drawn bow cancels the attack.

**Nothing is lost to hitstop.** Presses during a freeze, and presses up to 150 ms before a cooldown ends, are buffered. Timing is judged when you press, not when the move fires, so an on-beat press stays Resonant.

## Cooldowns in beats

Cooldowns are counted in beats so they follow the tempo (625 ms a beat at 96 BPM). Resonant casts refund half.

| Member | Basic | Ability 1 | Ability 2 |
| --- | --- | --- | --- |
| Zorath | Chord Slash, 1/2 beat | Power Slide, 4 | Feedback Burst, 8 |
| Liora | Note Bolt, 1/2 beat | Rain Arpeggio, 8 | Tempo Hymn, 16 |
| Erynn | Chord Pulse, 1/2 beat | Shell Shield, 8 | Hanging Chord, 12 |
| Tavian | Drum Slam, 1 beat | Stomp, 8 | Buoy Roll, 8 |

Half-beat basics let you hit on every beat and every off-beat; only the on-beat ones are Resonant. Liora's Resonant bolts now count as Resonant when they land, so she can crack Cantor Vell's shield.

## Enemies on the beat

- **Hushguard** glows red while winding up and swings on the first beat at least 330 ms later.
- **Archer** glows amber when it draws and looses on the next beat.
- **Glass Wisp** lunges on the beat.
- Knocked-back enemies lose control of their feet for 220 ms, so knockback actually moves them.

## Cantor Vell

Each phase is a four-bar pattern (16 beats) in `src/entities/Vell.ts` (`VELL_PATTERNS`). Every move is telegraphed one beat before it lands: a cyan ring outline for glass rings, red aim lines for fans and crosses (the aim locks at the telegraph, so moving on the beat dodges), and a red ring at her mouth for spirals.

| Phase | HP | Pattern |
| --- | --- | --- |
| I Sustain | 100 to 66% | Glass rings walk out at 3, 6, 9 tiles between 3-bolt fans; a glass cross; she glides toward you |
| II Tone Shield | 66 to 33% | She guards the Rootbell from in front of it and nothing gets through the shield. A Resonant hit draws her off for two bars (she lunges at the hitter on each beat, stopping short); while she is more than 56 px off her post the bell glints gold, player shots pass her and bend onto it (about 25 degrees of aim assist), and a shot that lands rings the bell and shatters the shield. Summons a guard and an archer, 8-bolt spirals, double rings. The camera eases up to keep the bell in frame. A broken shield exposes her for one bar (1.5x damage); two bars later she sings it back and returns to the bell |
| III Cracked Voice | 33 to 0% | Moves on nearly every beat, double rings, 10-bolt spirals. The tempo lurches between 108 and 84 BPM every two bars, announced a bar ahead by a toast and the metronome turning red (rush) or ice blue (drag) |

HP holds at each phase line, so one big hit or an Encore can never skip a phase. Each phase change freezes the game for 320 ms, clears her bolts and glass, and makes her untouchable for one bar while she resets. Phase III shatters any guards she summoned. Touching her costs 8 HP.

## Frog choirs wake

Clearing a hollow wakes its choir on the beat (`src/world/FrogChoir.ts`). The glass cracks on the next three beats, each crack ringing one note of D minor (D, F, A) with a glass tick and a pale flash, then shatters on the fourth beat: shards off every frog, a white flash, 90 ms of hitstop and a heavy shake. The frogs burst out singing the full chord (the `choir-freed` sample plus a strummed D minor triad), light ripples out through the hollow, and the band's line and the second ability land with it. About two and a half seconds at 96 BPM.

A freed choir sings for the rest of the run: the frogs breathe in, puff and open their mouths on every beat, teal notes rise from whichever frogs croak, the fern pulses, and the hollow keeps a soft teal light that swells on each bar. A quiet chorus of croaks in D minor plays on the beat, full within 3 tiles of the choir and gone past about 17. Starting from the boss checkpoint, all three choirs are already singing.

## Readability: characters over the floor

A blind critic round against Hyper Light Drifter (Dec 14) found that the swamp floor outranked the fighters: dark painted guards on dark mud under the hollow shade, and shadows too faint to plant anyone. The rules that came out of it:

- A glassed hollow's shade sits on the floor (`SHADE_DEPTH`), under every character, so it dims the ground and never the fighters. The ferns inside an uncleared hollow are tinted down with it (`HOLLOW_PROP_TINT`) and come back to full colour when the choir sings.
- Contact shadows are solid (60% black), so every character stands on the floor.
- Each side has a thin rim light from a WebGL glow: hostile red on enemies (`Enemy.ts`), white on the hero (`HERO_RIM`). The hero was gold at first, but over Zorath's red coat it read as red at game size, so a recheck critic could not tell "you" from "them"; white is a value no other sprite shares. Canvas renderers skip it.
