export type MemberId = 'zorath' | 'liora' | 'erynn' | 'tavian';

export interface AbilityDef {
  name: string;
  /** Cooldown in beats, so it follows the tempo (one beat is 625 ms at 96 BPM). */
  beats: number;
}

export interface MemberDef {
  id: MemberId;
  name: string;
  instrument: string;
  color: number;
  maxHp: number;
  basic: AbilityDef;
  ability1: AbilityDef;
  ability2: AbilityDef;
  /** Second ability starts locked unless true; frog choirs unlock the rest. */
  ability2Unlocked: boolean;
}

export const BAND: MemberDef[] = [
  {
    id: 'zorath', name: 'Zorath', instrument: 'Emberwood guitar', color: 0xe8553a, maxHp: 100,
    basic: { name: 'Chord Slash', beats: 0.5 },
    ability1: { name: 'Power Slide', beats: 4 },
    ability2: { name: 'Feedback Burst', beats: 8 },
    ability2Unlocked: true,
  },
  {
    id: 'liora', name: 'Liora', instrument: 'Starstring lyre', color: 0xf2c14e, maxHp: 90,
    basic: { name: 'Note Bolt', beats: 0.5 },
    ability1: { name: 'Rain Arpeggio', beats: 8 },
    ability2: { name: 'Tempo Hymn', beats: 16 },
    ability2Unlocked: false,
  },
  {
    id: 'erynn', name: 'Erynn', instrument: 'Shell organ', color: 0x3fc1c9, maxHp: 110,
    basic: { name: 'Chord Pulse', beats: 0.5 },
    ability1: { name: 'Shell Shield', beats: 8 },
    ability2: { name: 'Hanging Chord', beats: 12 },
    ability2Unlocked: false,
  },
  {
    id: 'tavian', name: 'Tavian', instrument: 'Tidedrums', color: 0x8b6cf0, maxHp: 130,
    basic: { name: 'Drum Slam', beats: 1 },
    ability1: { name: 'Stomp', beats: 8 },
    ability2: { name: 'Buoy Roll', beats: 8 },
    ability2Unlocked: false,
  },
];
