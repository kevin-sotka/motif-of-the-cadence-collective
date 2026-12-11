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
  any: boolean;
}

/**
 * Shared state written by the touch overlay in the HUD scene and read here.
 * Button presses are queued so a tap between frames is never lost.
 */
export const touchState = {
  enabled: false,
  move: new Phaser.Math.Vector2(0, 0),
  queued: new Set<string>(),
};

// Standard gamepad mapping (Xbox layout names).
const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, BACK: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

export class Controls {
  lastSource: InputSource = 'keyboard';
  private keys: Record<string, Phaser.Input.Keyboard.Key>;
  private prevPad: boolean[] = [];
  private scene: Phaser.Scene;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    const kb = scene.input.keyboard!;
    this.keys = kb.addKeys(
      'W,A,S,D,UP,DOWN,LEFT,RIGHT,J,K,U,I,SPACE,ONE,TWO,THREE,FOUR,Q,E,ESC,ENTER,M',
    ) as Record<string, Phaser.Input.Keyboard.Key>;
  }

  get mutePressed(): boolean {
    return Phaser.Input.Keyboard.JustDown(this.keys.M);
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
    if (kbUsed) this.lastSource = 'keyboard';

    // Gamepad (first connected pad)
    const pad = this.scene.input.gamepad?.total ? this.scene.input.gamepad.getPad(0) : undefined;
    if (pad) {
      const now = pad.buttons.map((b) => b.pressed);
      const pressed = (i: number) => !!now[i] && !this.prevPad[i];
      const stick = new Phaser.Math.Vector2(pad.leftStick.x, pad.leftStick.y);
      let padUsed = false;
      if (stick.length() > 0.25) { out.move.copy(stick); padUsed = true; }
      if (pressed(PAD.X)) { out.attack = true; padUsed = true; }
      if (pressed(PAD.A)) { out.dash = true; padUsed = true; }
      if (pressed(PAD.LB)) { out.ability1 = true; padUsed = true; }
      if (pressed(PAD.RB)) { out.ability2 = true; padUsed = true; }
      if (pressed(PAD.Y)) { out.encore = true; padUsed = true; }
      if (pressed(PAD.B)) { out.any = true; padUsed = true; }
      if (pressed(PAD.START)) { out.pause = true; padUsed = true; }
      // D-pad picks a member: up Zorath, right Liora, down Erynn, left Tavian.
      if (pressed(PAD.UP)) { out.swapTo = 0; padUsed = true; }
      if (pressed(PAD.RIGHT)) { out.swapTo = 1; padUsed = true; }
      if (pressed(PAD.DOWN)) { out.swapTo = 2; padUsed = true; }
      if (pressed(PAD.LEFT)) { out.swapTo = 3; padUsed = true; }
      this.prevPad = now;
      if (padUsed) this.lastSource = 'gamepad';
    }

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
      for (let i = 0; i < 4; i++) if (q.has(`swap${i}`)) out.swapTo = i;
      q.clear();
      if (touchUsed) this.lastSource = 'touch';
    }

    if (out.move.length() > 1) out.move.normalize();
    out.any = out.any || out.attack || out.dash || out.ability1 || out.ability2 || out.encore || out.swapTo !== null;
    return out;
  }
}
