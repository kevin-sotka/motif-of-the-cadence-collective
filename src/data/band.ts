export type MemberId = 'zorath' | 'liora' | 'erynn' | 'tavian';

export interface AbilityDef {
  name: string;
  cooldown: number; // ms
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
    basic: { name: 'Chord Slash', cooldown: 350 },
    ability1: { name: 'Power Slide', cooldown: 3000 },
    ability2: { name: 'Feedback Burst', cooldown: 5000 },
    ability2Unlocked: true,
  },
  {
    id: 'liora', name: 'Liora', instrument: 'Starstring lyre', color: 0xf2c14e, maxHp: 90,
    basic: { name: 'Note Bolt', cooldown: 400 },
    ability1: { name: 'Rain Arpeggio', cooldown: 6000 },
    ability2: { name: 'Tempo Hymn', cooldown: 9000 },
    ability2Unlocked: false,
  },
  {
    id: 'erynn', name: 'Erynn', instrument: 'Shell organ', color: 0x3fc1c9, maxHp: 110,
    basic: { name: 'Chord Pulse', cooldown: 380 },
    ability1: { name: 'Shell Shield', cooldown: 5000 },
    ability2: { name: 'Hanging Chord', cooldown: 7000 },
    ability2Unlocked: false,
  },
  {
    id: 'tavian', name: 'Tavian', instrument: 'Tidedrums', color: 0x8b6cf0, maxHp: 130,
    basic: { name: 'Drum Slam', cooldown: 600 },
    ability1: { name: 'Stomp', cooldown: 4500 },
    ability2: { name: 'Buoy Roll', cooldown: 5000 },
    ability2Unlocked: false,
  },
];
