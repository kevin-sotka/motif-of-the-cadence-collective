import Phaser from 'phaser';

export type InputSource = 'keyboard' | 'gamepad' | 'touch';

export interface FrameInput {
  move: Phaser.Math.Vector2;
  attack: boolean;
  dash: boolean;
  ability1: boolean;
  ability2: boolean;
  encore: boolean;
  /** 0 to 3 to pick a member directly, +1 / -1 to cycle, or null. */
  swapTo: number | null;
  swapCycle: 0 | 1 | -1;
  pause: boolean;
  mute: boolean;
  any: boolean;
}

/** True on iPads and phones. iPadOS reports a desktop user agent, so check touch points. */
export const isTouchDevice =
  typeof navigator !== 'undefined' &&
  (navigator.maxTouchPoints > 0 || window.matchMedia?.('(pointer: coarse)').matches === true);

/**
 * Shared state written by the touch overlay in the HUD scene and read here.
 * Button presses are queued so a tap between frames is never lost.
 */
export const touchState = {
  enabled: isTouchDevice,
  move: new Phaser.Math.Vector2(0, 0),
  queued: new Set<string>(),
};

/** Which device the player touched last. The HUD hides the touch overlay when a pad or keyboard takes over. */
export const inputStatus = {
  lastSource: (isTouchDevice ? 'touch' : 'keyboard') as InputSource,
};

// Standard gamepad mapping (Xbox layout names). PlayStation: A=Cross, B=Circle, X=Square, Y=Triangle.
export const PAD = {
  A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9,
  UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15,
};

const STICK_DEADZONE = 0.2;
const TRIGGER_THRESHOLD = 0.5;

/** Every connected pad, skipping the empty slots Phaser keeps. */
export function connectedPads(scene: Phaser.Scene): Phaser.Input.Gamepad.Gamepad[] {
  const plugin = scene.input.gamepad;
  if (!plugin) return [];
  return plugin.gamepads.filter((p): p is Phaser.Input.Gamepad.Gamepad => !!p && p.connected);
}

/** Short rumble on every pad that supports it (Chrome and Edge do; Safari ignores it). */
export function rumble(scene: Phaser.Scene, ms: number, strong = 0.5, weak = 0.5): void {
  if (inputStatus.lastSource !== 'gamepad') return;
  for (const pad of connectedPads(scene)) {
    const act = (pad.vibration ?? (pad.pad as Gamepad | undefined)?.vibrationActuator) as
      | { playEffect?: (type: string, params: object) => Promise<unknown> }
      | undefined;
    act?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })
      .catch(() => undefined);
  }
}

/** Radial deadzone, rescaled so the stick still reaches full speed. */
function shapeStick(x: number, y: number): Phaser.Math.Vector2 {
  const v = new Phaser.Math.Vector2(x, y);
  const len = v.length();
  if (len < STICK_DEADZONE) return v.set(0, 0);
  const scaled = Math.min(1, (len - STICK_DEADZONE) / (1 - STICK_DEADZONE));
  return v.scale(scaled / len);
}

export class Controls {
  private keys: Record<string, Phaser.Input.Keyboard.Key>;
  /** Previous button state per pad index, so each press fires exactly once. */
  private prevPad = new Map<number, boolean[]>();
  private scene: Phaser.Scene;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    const kb = scene.input.keyboard!;
    this.keys = kb.addKeys(
      'W,A,S,D,UP,DOWN,LEFT,RIGHT,J,K,U,I,SPACE,ONE,TWO,THREE,FOUR,Q,E,ESC,ENTER,M',
    ) as Record<string, Phaser.Input.Keyboard.Key>;
    // Buttons already held when the scene starts (the one that pressed Start) must not fire again.
    for (const pad of connectedPads(scene)) this.prevPad.set(pad.index, pad.buttons.map((b) => b.pressed));
  }

  get lastSource(): InputSource {
    return inputStatus.lastSource;
  }

  read(): FrameInput {
    const k = this.keys;
    const jd = (key: Phaser.Input.Keyboard.Key) => Phaser.Input.Keyboard.JustDown(key);
    const out: FrameInput = {
      move: new Phaser.Math.Vector2(0, 0),
      attack: false,
      dash: false,
      ability1: false,
      ability2: false,
      encore: false,
      swapTo: null,
      swapCycle: 0,
      pause: false,
      mute: false,
      any: false,
    };

    // Keyboard
    const kx = (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0);
    const ky = (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0);
    let kbUsed = kx !== 0 || ky !== 0;
    out.move.set(kx, ky);
    if (jd(k.J)) { out.attack = true; kbUsed = true; }
    if (jd(k.K)) { out.dash = true; kbUsed = true; }
    if (jd(k.U)) { out.ability1 = true; kbUsed = true; }
    if (jd(k.I)) { out.ability2 = true; kbUsed = true; }
    if (jd(k.SPACE)) { out.encore = true; kbUsed = true; }
    if (jd(k.ENTER)) { out.any = true; kbUsed = true; }
    [k.ONE, k.TWO, k.THREE, k.FOUR].forEach((key, i) => { if (jd(key)) { out.swapTo = i; kbUsed = true; } });
    if (jd(k.Q)) { out.swapCycle = -1; kbUsed = true; }
    if (jd(k.E)) { out.swapCycle = 1; kbUsed = true; }
    if (jd(k.ESC)) { out.pause = true; kbUsed = true; }
    if (jd(k.M)) { out.mute = true; kbUsed = true; }
    if (kbUsed) inputStatus.lastSource = 'keyboard';

    // Gamepads: every connected pad drives the hero, so it never matters which slot a pad landed in.
    let padUsed = false;
    for (const pad of connectedPads(this.scene)) {
      const now = pad.buttons.map((b, i) =>
        i === PAD.LT || i === PAD.RT ? b.value > TRIGGER_THRESHOLD : b.pressed);
      const prev = this.prevPad.get(pad.index) ?? [];
      const pressed = (i: number) => !!now[i] && !prev[i];
      this.prevPad.set(pad.index, now);

      const stick = shapeStick(pad.leftStick.x, pad.leftStick.y);
      if (stick.lengthSq() > 0 && stick.lengthSq() >= out.move.lengthSq()) { out.move.copy(stick); padUsed = true; }
      if (pressed(PAD.X)) { out.attack = true; padUsed = true; }
      if (pressed(PAD.A)) { out.dash = true; padUsed = true; }
      if (pressed(PAD.LB) || pressed(PAD.LT)) { out.ability1 = true; padUsed = true; }
      if (pressed(PAD.RB) || pressed(PAD.RT)) { out.ability2 = true; padUsed = true; }
      if (pressed(PAD.Y)) { out.encore = true; padUsed = true; }
      if (pressed(PAD.B)) { out.any = true; padUsed = true; }
      if (pressed(PAD.START)) { out.pause = true; padUsed = true; }
      if (pressed(PAD.BACK)) { out.mute = true; padUsed = true; }
      // D-pad picks a member: up Zorath, right Liora, down Erynn, left Tavian.
      if (pressed(PAD.UP)) { out.swapTo = 0; padUsed = true; }
      if (pressed(PAD.RIGHT)) { out.swapTo = 1; padUsed = true; }
      if (pressed(PAD.DOWN)) { out.swapTo = 2; padUsed = true; }
      if (pressed(PAD.LEFT)) { out.swapTo = 3; padUsed = true; }
    }
    if (padUsed) inputStatus.lastSource = 'gamepad';

    // Touch
    if (touchState.enabled) {
      const q = touchState.queued;
      let touchUsed = q.size > 0;
      if (touchState.move.length() > 0.15) { out.move.copy(touchState.move); touchUsed = true; }
      if (q.has('attack')) out.attack = true;
      if (q.has('dash')) out.dash = true;
      if (q.has('ability1')) out.ability1 = true;
      if (q.has('ability2')) out.ability2 = true;
      if (q.has('encore')) out.encore = true;
      if (q.has('pause')) out.pause = true;
      if (q.has('mute')) out.mute = true;
      for (let i = 0; i < 4; i++) if (q.has(`swap${i}`)) out.swapTo = i;
      q.clear();
      if (touchUsed) inputStatus.lastSource = 'touch';
    }

    if (out.move.length() > 1) out.move.normalize();
    out.any = out.any || out.attack || out.dash || out.ability1 || out.ability2 || out.encore || out.swapTo !== null;
    return out;
  }
}
