/**
 * Every sound effect the Fernmouth slice can play. Each key maps to
 * public/assets/sfx/<key>.mp3, made with ElevenLabs Sound Effects v3
 * (prompts in docs/sfx.md). If a file is missing the game falls back to
 * the greybox oscillator beep, so the build never breaks on audio.
 */
export const SFX_KEYS = [
  'dash',
  'zorath-chord-slash',
  'zorath-power-slide',
  'zorath-feedback-burst',
  'liora-note-bolt',
  'liora-rain-arpeggio',
  'liora-tempo-hymn',
  'erynn-chord-pulse',
  'erynn-shell-shield',
  'erynn-hanging-chord',
  'tavian-drum-slam',
  'tavian-stomp',
  'tavian-buoy-roll',
  'encore',
  'swap',
  'shield-crack',
  'enemy-shatter',
  'player-hurt',
  'hushguard-slam',
  'glass-freeze',
  'glass-thaw',
  'step-mud',
  'step-glass',
  'choir-freed',
  'ui-move',
  'ui-confirm',
] as const;

export type SfxKey = (typeof SFX_KEYS)[number];
