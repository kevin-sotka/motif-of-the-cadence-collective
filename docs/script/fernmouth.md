# Fernmouth: story script

The full script for the first slice: one island (Fernmouth), one boss (Cantor Vell), about 25 to 35 minutes of play. It covers every scene, all dialogue, and the combat barks for the band and the enemies.

## How to read this script

Every spoken or displayed line sits on its own bullet in this format:

```
- **LINE-ID** · SPEAKER · KIND · [tag] The line itself.
```

- **LINE-ID** is stable. Audio files are named after it (`CO-01.mp3`), and the game looks lines up by it.
- **KIND** is one of:
  - `VO`: fully voiced story line.
  - `BARK`: short voiced combat or world line. The game picks one at random from its group and never repeats the last one.
  - `TEXT`: text box with a voice blip, not voiced.
- **[tags]** in square brackets are delivery cues written as ElevenLabs audio tags (Eleven v3 and newer read them). Strip them before showing a line on screen.
- Lines in *italics* without an ID are stage directions for the game, not for the voice actor.

`node tools/script-lines.mjs` turns this file into `docs/script/fernmouth-lines.csv` for the voicing pass. Run it after any edit.

Four lines, one per member, are Kevin's own (marked *Kevin's line* below). They set the voice for each member and reappear as barks. "Beezus" is Zorath's catch-all nickname for anyone; it doesn't mean much.

## Voice casting notes

For designing one ElevenLabs voice per speaker. Accent and age are suggestions.

| Speaker | Voice | Reference line |
| --- | --- | --- |
| Zorath | Young man, early 20s. Loud, quick, grinning. Raspy from years of shouting over amps. Talks like every sentence is a chorus. | "Silence? Not on my watch, Beezus. Crank it to 11!" |
| Liora | Woman, 30s. Calm, warm, low and unhurried. The voice that gets a crowd to sit down. Smiles audibly. | "Breathe with the beat. We play this one together." |
| Erynn | Woman, mid 20s. Dry, precise, deadpan, very slightly clipped from conservatory training. Never raises her voice except once. | "Lovely. More armor that can't hear itself blast." |
| Tavian | Man, 30s to 40s. Very deep, soft, slow. Pauses like rests in a bar. Gentle even when shouting. | "One. Two. Believe in yourself. Now we move." |
| Cantor Vell | Woman, 50s. Every line is sung on one held pitch (D), no vibrato, perfectly even. Underneath: a once-great, rich voice she has filed flat. In phase 3 it cracks. | "Hold. Still. Be. Even." |
| Odalie | Elderly woman, Rootbell keeper. Thin, kind, wry. Speaks slowly because half her body is glass. | "Bells are patient. I'm learning." |
| Pip | Kid, about 10. Fast, breathless, whistles between sentences. | "If you stop whistling, it gets you." |
| Hushguard | Muffled male and female voices through a sealed metal helm. Flat, monotone, calm. Process: low-pass and a slight metallic room. | "Return to pitch." |

## Scene 1: Cold open

*The band's boat drifts out of the dusk toward Fernmouth's dock. The explore track is absent: only the glass silence drone. Frogs on the lily pads are frozen mid-croak, clear as ice. The camera holds on the boat, then the player gets control on the dock.*

- **CO-01** · TAVIAN · VO · [quietly] Listen. ... No frogs.
- **CO-02** · LIORA · VO · The frogs should be singing by now.
- **CO-03** · ERYNN · VO · [flat] They're glass. Look at the lily pads.
- **CO-04** · ZORATH · VO · [shouts, cocky] Silence? Not on my watch, Beezus. Crank it to 11! *Kevin's line*
- **CO-05** · LIORA · VO · [warm, steady] Easy. Feel that? The island still has a pulse, just barely. Breathe with the beat. We play this one together. *Kevin's line*
- **CO-06** · TAVIAN · VO · [slow, counting] One. Two. Believe in yourself. Now we move. *Kevin's line*

*Tutorial prompt on screen: move. A faint pulse ring starts on the dock at 96 BPM.*

- **CO-07** · TAVIAN · TEXT · Feel that in the floor? Ninety-six. Step with it.
- **CO-08** · LIORA · TEXT · When the ring lands, that's the beat. Hit on it and you hit harder.

*Walking onto the shore with Zorath selected:*

- **CO-09** · ZORATH · BARK · [uneasy, covering it] Okay. This much quiet is rude.

## Scene 2: The glassed village

*Stilt houses, half glassed. Lamps frozen mid-flicker. Two islanders are still moving.*

### Pip, the whistling kid

*Pip hides under a stilt house, whistling a little four-note tune over and over. Talking to Pip:*

- **VL-01** · PIP · TEXT · [whistles] Keep whistling! If you stop, it gets you. [whistles]
- **VL-02** · LIORA · TEXT · Hey. We're the Cadence Collective. What's your name?
- **VL-03** · PIP · TEXT · Pip. [whistles] The singing lady came at sundown. She sang one note and everything got... still.
- **VL-04** · ERYNN · TEXT · One note. Long, even, no vibrato?
- **VL-05** · PIP · TEXT · How'd you know?
- **VL-06** · ERYNN · TEXT · [quietly] Lucky guess.
- **VL-07** · PIP · TEXT · Gran's up by the well. She's stuck halfway. [whistles] Talk to her, she knows about the bell.

### Odalie, the Rootbell keeper

*Odalie stands by the well, glassed from the waist down. She can still turn her head.*

- **VL-10** · ODALIE · TEXT · Musicians. [chuckles] You're either very brave or very lost.
- **VL-11** · ZORATH · TEXT · Little of both. What happened here?
- **VL-12** · ODALIE · TEXT · The Choir sent a cantor named Vell. She's up at the Rootbell, retuning it. When she's done, the whole island holds one note forever. Me too.
- **VL-13** · LIORA · TEXT · How long do we have?
- **VL-14** · ODALIE · TEXT · Till moonrise, if the bell fights her. It's an old bell. Stubborn. Like me.
- **VL-15** · ODALIE · TEXT · The Rootbell gate only opens for the frog choirs, and the Hushguard glassed all three. Wake the frogs and you're in.
- **VL-16** · TAVIAN · TEXT · Three choirs. Three hollows. Then the bell.
- **VL-17** · ODALIE · TEXT · Bells are patient. I'm learning.

*Talking to Odalie again later:*

- **VL-18** · ODALIE · TEXT · Still here. Where would I go?

### First Hushguard patrol (combat tutorial)

*A single Hushguard walks the village square. Its red visor glows. Tutorial prompts: attack, then swap.*

- **VL-20** · ERYNN · VO · [dry] Lovely. More armor that can't hear itself blast. *Kevin's line*
- **VL-21** · ZORATH · VO · [grinning] Then let's play louder.
- **VL-22** · TAVIAN · TEXT · They block from the front. Go around, or let me knock them down.
- **VL-23** · LIORA · TEXT · Swap any time. Swap on the beat and you get a parting gift.

*After the patrol falls:*

- **VL-24** · ERYNN · TEXT · Those helms play one note into their heads, all day. They call it peace.
- **VL-25** · ZORATH · TEXT · Sounds like a jail with good acoustics.

## Scene 3: The fern maze

*Three hollows, each holding a glassed frog choir and a Hushguard squad. Clearing a hollow frees the choir, lights that part of the map, and unlocks one member's second ability. Hollows can be done in any order.*

### Entering a hollow (one line per hollow)

- **FM-01** · LIORA · BARK · North Fern Hollow. The frogs are right there. Clear the guards first.
- **FM-02** · ERYNN · BARK · South Hollow. Archers. Let me handle the arrows.
- **FM-03** · TAVIAN · BARK · Rootward Hollow. Lots of them. ... Good. More to knock down.

### A choir wakes

*The glass cracks in time with the beat, then shatters. The frogs sing a D minor chord. Light spreads through the hollow.*

North (unlocks Liora's Tempo Hymn):

- **FM-10** · LIORA · VO · [moved, soft laugh] Oh, listen to them. That's Fernmouth.
- **FM-11** · LIORA · TEXT · Liora learned Tempo Hymn. Play it and the whole band keeps time with you.

South (unlocks Erynn's Hanging Chord):

- **FM-20** · ERYNN · VO · [trying not to sound pleased] Fine. That's a nice chord.
- **FM-21** · ERYNN · TEXT · Erynn learned Hanging Chord. It stays in the air and catches whatever flies through it.

East (unlocks Tavian's Buoy Roll):

- **FM-30** · TAVIAN · VO · [deep, happy] There it is. Everybody's on the one again.
- **FM-31** · TAVIAN · TEXT · Tavian learned Buoy Roll. Big drum, rolling. Stay out of its way.

After the last choir:

- **FM-40** · LIORA · VO · That's all three. Back to the fire. We need a plan.

## Scene 4: Campfire

*Night. The village campfire, acoustic campfire cue. The band sits around it. Two of the three hollows glow behind them. Fully voiced.*

- **CF-01** · LIORA · VO · [warm] Eat something. All of you. Zorath, that means you.
- **CF-02** · ZORATH · VO · [mouth full] I'm eating. I'm eating loudly. That's a protest.
- **CF-03** · TAVIAN · VO · [low chuckle] He's been loud since the boat.
- **CF-04** · ERYNN · VO · [quiet, not unkind] He's been loud since Brightwater.
- **CF-05** · ZORATH · VO · [beat, then quieter] ...Yeah. Last time an island went quiet, it was mine. I was too slow. So I'm loud now.
- **CF-06** · LIORA · VO · [gently] Be loud. We're right here.
- **CF-07** · ZORATH · VO · [bitter] Who even wants this? A whole island stuck on one note?
- **CF-08** · ERYNN · VO · [after a pause] Vell does. She was my voice teacher at the Choir. Best voice I ever heard. Then she filed it down to one note.
- **CF-09** · TAVIAN · VO · [slow] Why?
- **CF-10** · ERYNN · VO · She thinks if everyone sings the same note, nobody fights. She calls it kindness.
- **CF-11** · ZORATH · VO · [fired up] Great. Then we hit that bell from the front, louder than her, and we don't stop till it rings.
- **CF-12** · ERYNN · VO · [dry] Or we sneak in through the roots, crack her shield before the guards show up, and live.
- **CF-13** · LIORA · VO · [to the player] Two plans. Who do we follow?

*Choice: Back Zorath (charge) or Back Erynn (sneak).*

### Choice A: Back Zorath

*Encore meter starts full for the boss. Cohesion goes down.*

- **CF-20** · ZORATH · VO · [shouts] Yes! Front door! Loudest entrance in Isles history!
- **CF-21** · ERYNN · VO · [sighs] I'll write the eulogy. It'll be short. Like his attention span.
- **CF-22** · TAVIAN · VO · [easy] One. Two. We go anyway. Together.
- **CF-23** · LIORA · VO · Then rest up. We go at the first star.

### Choice B: Back Erynn

*Cohesion goes up. Handoffs are stronger in the boss fight.*

- **CF-30** · ERYNN · VO · [surprised, a little touched] Oh. Someone listened to me. Write that down.
- **CF-31** · ZORATH · VO · [grumbling, then grinning] Fine. Quiet entrance. But I'm playing the loud part.
- **CF-32** · TAVIAN · VO · [warm] Everybody gets a part. That's a band.
- **CF-33** · LIORA · VO · Then rest up. We go at the first star.

## Scene 5: The Rootbell (boss)

*The gate opens to the frog choirs. Beyond it, the island's oldest tree, its roots wrapped around a huge bronze bell. Cantor Vell hovers in front of it, singing one endless D. Every line of hers is sung on that one pitch. The floor around her rings with glass.*

### Intro A (after backing Zorath)

- **RB-01** · ZORATH · VO · [shouts] Hey! Cantor! Your one note's flat!
- **RB-02** · VELL · VO · [sung, one held pitch, perfectly even] It. Is. Exact.
- **RB-03** · LIORA · VO · Fernmouth picks its own key. Leave it alone.
- **RB-04** · VELL · VO · [sung, one held pitch] One. Note. No one. Fights.
- **RB-05** · TAVIAN · VO · [calm, counting in] One. Two. Here she comes.

### Intro B (after backing Erynn)

*The band comes up through the roots behind Vell. She does not turn.*

- **RB-10** · VELL · VO · [sung, one held pitch] Erynn. Your breathing. Was always. Uneven.
- **RB-11** · ERYNN · VO · [cold, steady] Still breathing, Cantor. No thanks to you.
- **RB-12** · VELL · VO · [sung, one held pitch] Come back. To pitch. It. Does not. Hurt. After.
- **RB-13** · ERYNN · VO · [quiet] That's what scares me.
- **RB-14** · LIORA · VO · Together, on the beat. Now.

### Phase 1: The endless note

*Vell's note glasses the floor in rings. Safe ground shrinks.*

- **RB-20** · VELL · BARK · [sung, one held pitch] Hold. Still. Be. Even.
- **RB-21** · VELL · BARK · [sung, one held pitch] Every. Voice. One. Voice.
- **RB-22** · VELL · BARK · [sung, one held pitch] Rest. Now.
- **RB-23** · LIORA · BARK · The floor's turning! Stay off the glass!
- **RB-24** · TAVIAN · BARK · Where she sings, it freezes. Keep moving.

### Phase 2: The tone shield

*At two thirds health, Vell wraps herself in a pale blue shield, calls Hushguard, and falls back to hover in front of the Rootbell. Nothing gets through the shield. A Resonant hit draws her off the bell to chase whoever landed it for two bars; while she is away the bell glints gold, and a shot that reaches it rings the bell's own D minor chord against her note and shatters the shield. Liora's Note Bolt is the natural arrow; Tavian's Buoy Roll and Erynn's reflected bolts work too. If she is still on her post, the shot bounces off her note.*

- **RB-30** · VELL · VO · [sung, one held pitch, louder] Guard. The. Note.
- **RB-31** · ERYNN · VO · [quick] Only hits on the beat will crack that shield. *(retired: the shield no longer cracks; RB-37 replaces it)*
- **RB-37** · ERYNN · VO · [quick] She's guarding the bell. Hit her on the beat to pull her off it, then put a shot in the bell. *(text only until it is voiced)*
- **RB-32** · ZORATH · BARK · On the beat? I AM the beat!
- **RB-33** · TAVIAN · BARK · Count with me. One. Two. Hit.
- **RB-34** · ERYNN · BARK · It's cracking. Again, on the one! *(retired with the cracking shield)*
- **RB-35** · VELL · BARK · [sung, one held pitch, strained] Do. Not. Break. It. *(plays when she is drawn off the bell)*

*The bell rings and the shield breaks:*

- **RB-36** · LIORA · VO · Shield's down! Everything you've got!

### Phase 3: The crack

*At one third health, Vell's voice cracks. The note wavers and the beat drifts between 84 and 108 BPM.*

- **RB-40** · VELL · VO · [sung, the pitch cracks upward into a real voice for one word] Hold. Still. Be... [voice breaks] ...beautiful. No. Even. EVEN.
- **RB-41** · ERYNN · VO · [stunned] That's her real voice.
- **RB-42** · TAVIAN · BARK · The tempo's slipping. Watch the ring, not the song.
- **RB-43** · LIORA · BARK · It's rushing. Stay with me.
- **RB-44** · LIORA · BARK · It's dragging. Breathe, wait for it.
- **RB-45** · VELL · BARK · [sung, wavering, pitch drifting] One. Note. One... note...
- **RB-46** · ZORATH · BARK · Hear that, Cantor? That's called a melody!

### Vell falls

*Vell sinks to the roots. Her glass rings shatter. Silence for one full bar.*

- **RB-50** · VELL · VO · [no longer singing; a real, cracked, rich voice, tired] I'd forgotten. How loud I was.
- **RB-51** · ERYNN · VO · [softly] You were the best of us.
- **RB-52** · VELL · VO · [quiet] Maevor will. Just send. Another.
- **RB-53** · ZORATH · VO · [firm, no joke in it] Then we'll be louder than all of them.

*Vell turns to glass on her own and goes still. Not dead: stopped. Whether she can be woken later is a story hook.*

## Scene 6: Aftermath

*The Rootbell rings in D minor. The explore track returns in full. Light rolls across the island: ferns, lamps, frogs, people. Odalie steps off the glass. Pip stops whistling, then laughs.*

- **AF-01** · ODALIE · VO · [laughs, steps forward] Oh. My knees. I'd forgotten I had knees.
- **AF-02** · PIP · VO · [breathless] You did it! The bell! I can stop whistling! [whistles anyway]
- **AF-03** · ODALIE · VO · Fernmouth owes you a song. We'll write you one. Badly, at first.
- **AF-04** · LIORA · VO · [warm] That's how all the good ones start.
- **AF-05** · TAVIAN · VO · [content] That's one island.

*Vision: the sound drops out. A much bigger island under a bruised sky. A tall figure, Maevor Unison, raises a baton. The whole island goes still. No dialogue: the Silent Conductor never speaks.*

- **AF-10** · ERYNN · VO · [very quiet] That's Harmonia. The capital.
- **AF-11** · ZORATH · VO · [quiet, then the grin comes back] Then that's our next gig.

*Credits over the Rootbell ringing. Then a cliffhanger card:*

- **AF-20** · CARD · TEXT · Somewhere across the Cadence Isles, a baton rises.
- **AF-21** · CARD · TEXT · End of the Fernmouth slice. Thanks for listening.

## Combat barks: the band

*Each group is a pool; the game plays one at random, never the same twice in a row, and at most one bark every 4 seconds so they never pile up. Hurt and knockout barks always win the slot.*

### Zorath

| Group | When it plays |
| --- | --- |
| Swap in | Selected in combat |
| Handoff | Swapped out on the beat |
| Resonant | Every 4th Resonant hit |
| Groove | A Groove streak starts |
| Ability 1 | Power Slide |
| Ability 2 | Feedback Burst |
| Kill | Last enemy in a group falls |
| Hurt | Takes a big hit |
| Low health | Drops under 25% |
| Down | Knocked out |
| Encore | Calls the Encore |

- **ZO-SW-01** · ZORATH · BARK · [shouts] Crank it to 11!
- **ZO-SW-02** · ZORATH · BARK · Front of the stage, baby!
- **ZO-SW-03** · ZORATH · BARK · My turn. Stand back, it gets hot.
- **ZO-HO-01** · ZORATH · BARK · Tagging out. Keep it loud!
- **ZO-HO-02** · ZORATH · BARK · Bring it home!
- **ZO-RE-01** · ZORATH · BARK · [laughs] Right on the one!
- **ZO-RE-02** · ZORATH · BARK · Ooh, that one rang!
- **ZO-RE-03** · ZORATH · BARK · Tight!
- **ZO-GR-01** · ZORATH · BARK · We're in the pocket now!
- **ZO-GR-02** · ZORATH · BARK · [excited] Feel that? That's the groove!
- **ZO-A1-01** · ZORATH · BARK · Slide!
- **ZO-A1-02** · ZORATH · BARK · Comin' through!
- **ZO-A2-01** · ZORATH · BARK · [shouts] Feedback!
- **ZO-A2-02** · ZORATH · BARK · Cover your ears!
- **ZO-KI-01** · ZORATH · BARK · And the crowd goes wild.
- **ZO-KI-02** · ZORATH · BARK · Encore? No? Too bad.
- **ZO-HU-01** · ZORATH · BARK · [grunts] Ow! Rude!
- **ZO-HU-02** · ZORATH · BARK · [winces] That's gonna leave a mark.
- **ZO-LO-01** · ZORATH · BARK · [strained] I'm fine! I'm totally fine!
- **ZO-LO-02** · ZORATH · BARK · Little help, maybe?
- **ZO-DN-01** · ZORATH · BARK · [falling] Too... quiet...
- **ZO-EN-01** · ZORATH · BARK · [shouts] Everybody, hit it!

### Liora

| Group | When it plays |
| --- | --- |
| Swap in, Handoff, Resonant, Groove, Kill, Hurt, Low health, Down, Encore | Same as Zorath |
| Ability 1 | Rain Arpeggio |
| Ability 2 | Tempo Hymn |

- **LI-SW-01** · LIORA · BARK · Breathe with the beat.
- **LI-SW-02** · LIORA · BARK · I've got you. Everyone, with me.
- **LI-SW-03** · LIORA · BARK · Let's slow this down.
- **LI-HO-01** · LIORA · BARK · Your turn. You've got this.
- **LI-HO-02** · LIORA · BARK · Something to keep you going.
- **LI-RE-01** · LIORA · BARK · Lovely timing.
- **LI-RE-02** · LIORA · BARK · There it is.
- **LI-RE-03** · LIORA · BARK · Right in time.
- **LI-GR-01** · LIORA · BARK · We play this one together.
- **LI-GR-02** · LIORA · BARK · [smiling] Now we sound like us.
- **LI-A1-01** · LIORA · BARK · Let it rain.
- **LI-A1-02** · LIORA · BARK · Breathe in.
- **LI-A2-01** · LIORA · BARK · Everyone, keep time with me.
- **LI-A2-02** · LIORA · BARK · On my count.
- **LI-KI-01** · LIORA · BARK · Rest now.
- **LI-KI-02** · LIORA · BARK · That's that.
- **LI-HU-01** · LIORA · BARK · [gasps] Careful!
- **LI-HU-02** · LIORA · BARK · [sharp breath] I'm alright.
- **LI-LO-01** · LIORA · BARK · I need a moment.
- **LI-LO-02** · LIORA · BARK · Someone swap me out.
- **LI-DN-01** · LIORA · BARK · [softly] Keep... playing...
- **LI-EN-01** · LIORA · BARK · All together, now!

### Erynn

| Group | When it plays |
| --- | --- |
| Swap in, Handoff, Resonant, Groove, Kill, Hurt, Low health, Down, Encore | Same as Zorath |
| Ability 1 | Shell Shield |
| Ability 2 | Hanging Chord |
| Reflect | A Hush Archer bolt bounces off her shield |

- **ER-SW-01** · ERYNN · BARK · Fine. I'll fix it.
- **ER-SW-02** · ERYNN · BARK · Let the professional handle this.
- **ER-SW-03** · ERYNN · BARK · [dry] Oh good. More armor.
- **ER-HO-01** · ERYNN · BARK · Don't break anything.
- **ER-HO-02** · ERYNN · BARK · Left you a present.
- **ER-RE-01** · ERYNN · BARK · Acceptable.
- **ER-RE-02** · ERYNN · BARK · Textbook.
- **ER-RE-03** · ERYNN · BARK · [faintly pleased] Huh. Nice.
- **ER-GR-01** · ERYNN · BARK · Don't tell Zorath I'm enjoying this.
- **ER-GR-02** · ERYNN · BARK · We're actually in tune. Mark the date.
- **ER-A1-01** · ERYNN · BARK · Shields up.
- **ER-A1-02** · ERYNN · BARK · Behind me. Now.
- **ER-A2-01** · ERYNN · BARK · Hold that chord.
- **ER-A2-02** · ERYNN · BARK · Let it hang.
- **ER-RF-01** · ERYNN · BARK · Return to sender.
- **ER-RF-02** · ERYNN · BARK · You dropped this.
- **ER-KI-01** · ERYNN · BARK · Lovely. Next.
- **ER-KI-02** · ERYNN · BARK · Quiet at last. Ironic.
- **ER-HU-01** · ERYNN · BARK · [hiss] Ow. Noted.
- **ER-HU-02** · ERYNN · BARK · That was uncalled for.
- **ER-LO-01** · ERYNN · BARK · This is going badly. I'd like it on record.
- **ER-LO-02** · ERYNN · BARK · Someone. Anyone.
- **ER-DN-01** · ERYNN · BARK · [falling] Told you...
- **ER-EN-01** · ERYNN · BARK · Fine. Everybody. Loud.

### Tavian

| Group | When it plays |
| --- | --- |
| Swap in, Handoff, Resonant, Groove, Kill, Hurt, Low health, Down, Encore | Same as Zorath |
| Ability 1 | Stomp |
| Ability 2 | Buoy Roll |
| Stun | A Hushguard is knocked off its feet |

- **TA-SW-01** · TAVIAN · BARK · One. Two. Believe in yourself. Now we move.
- **TA-SW-02** · TAVIAN · BARK · I'll keep time.
- **TA-SW-03** · TAVIAN · BARK · [calm] Big drum's here.
- **TA-HO-01** · TAVIAN · BARK · Your bar now.
- **TA-HO-02** · TAVIAN · BARK · Felt that one? That was for you.
- **TA-RE-01** · TAVIAN · BARK · On the one.
- **TA-RE-02** · TAVIAN · BARK · Good. Again.
- **TA-RE-03** · TAVIAN · BARK · [low hum of approval] Mm. In time.
- **TA-GR-01** · TAVIAN · BARK · Now we're a band.
- **TA-GR-02** · TAVIAN · BARK · Steady. Steady. Yes.
- **TA-A1-01** · TAVIAN · BARK · [effort] Hup!
- **TA-A1-02** · TAVIAN · BARK · Down beat.
- **TA-A2-01** · TAVIAN · BARK · Rolling.
- **TA-A2-02** · TAVIAN · BARK · Mind your toes.
- **TA-ST-01** · TAVIAN · BARK · Sit down, friend.
- **TA-ST-02** · TAVIAN · BARK · Rest a bar.
- **TA-KI-01** · TAVIAN · BARK · And done.
- **TA-KI-02** · TAVIAN · BARK · [gentle] Sorry. Sleep well.
- **TA-HU-01** · TAVIAN · BARK · [deep grunt] Oof.
- **TA-HU-02** · TAVIAN · BARK · [unbothered] That tickled.
- **TA-LO-01** · TAVIAN · BARK · Slowing down. Need a rest.
- **TA-LO-02** · TAVIAN · BARK · Swap me out, little ones.
- **TA-DN-01** · TAVIAN · BARK · [slowly] Lost... the count...
- **TA-EN-01** · TAVIAN · BARK · One, two, three, four!

## Combat barks: enemies

*Hushguard voices go through a helm filter (low-pass, slight metallic room). They are calm, never angry. Wisps have no voice, only glassy chimes from the sound effects pass.*

### Hushguard

- **HG-SP-01** · HUSHGUARD · BARK · [monotone] Unsanctioned sound.
- **HG-SP-02** · HUSHGUARD · BARK · [monotone] Musicians. Contain them.
- **HG-SP-03** · HUSHGUARD · BARK · [monotone] Return to pitch.
- **HG-AT-01** · HUSHGUARD · BARK · [monotone] Hold still.
- **HG-AT-02** · HUSHGUARD · BARK · [monotone] Quiet.
- **HG-AT-03** · HUSHGUARD · BARK · [monotone] This is kindness.
- **HG-ST-01** · HUSHGUARD · BARK · [monotone, slightly off] Too. Loud.
- **HG-DN-01** · HUSHGUARD · BARK · [monotone, fading] The note... is... gone...
- **HG-DN-02** · HUSHGUARD · BARK · [monotone, confused] I can... hear...

### Hush Archer

- **HA-SP-01** · ARCHER · BARK · [monotone] Mark the loud one.
- **HA-AT-01** · ARCHER · BARK · [monotone] Loose.
- **HA-AT-02** · ARCHER · BARK · [monotone] Silence them.
- **HA-DN-01** · ARCHER · BARK · [monotone, fading] Unison...

## System lines

- **SY-01** · CARD · TEXT · The band falls silent. Press any button to try again.
- **SY-02** · LIORA · BARK · [warm] Again. From the top.
- **SY-03** · TAVIAN · BARK · Count it in. One, two.
- **SY-04** · ZORATH · BARK · [gets up] Nope. Not done.
- **SY-05** · ERYNN · BARK · Let's pretend that didn't happen.

## Where each scene fires in the greybox

These map the script to the events already in `src/scenes/FernmouthScene.ts` on the greybox branch, so the toasts there can be swapped for script lines.

| Script | Game event |
| --- | --- |
| CO-01 to CO-08 | Scene start, before the player has control |
| VL-01 to VL-18 | Walk up to Pip (south-west stilt house) or Odalie (by the well, north-east of the village) while exploring; VL-18 on each return to Odalie (`src/world/Villagers.ts`) |
| VL-20 to VL-25 | First village Hushguard spawns, then falls |
| FM-01 to FM-03 | Player enters a hollow (replaces "the Hushguard hold a glassed frog choir") |
| FM-10 to FM-31 | Choir freed (replaces "The frog choir sings again!") |
| FM-40 | All three choirs free (replaces "Rest at the village campfire") |
| CF-01 to CF-33 | Campfire stage and the choice (replaces the "You back..." toasts) |
| RB-01 to RB-14 | Boss spawn, picked by the campfire choice |
| RB-20 to RB-24 | Phase 1, one bark every 6 to 10 seconds |
| RB-30, RB-37 | Phase 2 start (she falls back to guard the Rootbell) |
| RB-35 | Resonant hit draws her off the bell |
| RB-36 | A shot rings the bell and her shield breaks |
| RB-40 to RB-46 | Phase 3 start (replaces "Her voice cracks"), tempo change (replaces "The tempo rushes/drags") |
| RB-50 to AF-21 | Boss defeat through the end card |
| SY-01 to SY-05 | Party wipe, then retry |
