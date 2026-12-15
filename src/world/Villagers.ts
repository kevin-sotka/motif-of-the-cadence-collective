/**
 * Fernmouth's two villagers, Pip and Odalie.
 *
 * Talking is by proximity: there is no interact button (attack and dash are
 * taken), so walking up to a villager while nothing is fighting starts their
 * talk, once, through the story voice. A gold note bobs over anyone who still
 * has something to say. The player keeps moving the whole time.
 *
 * Pip whistles a four-note D minor figure on the beat clock, quieter with
 * distance and silent outside the village, until Cantor Vell falls. At the
 * end the camera visits the village: Odalie steps off the glass and Pip
 * stops whistling, then laughs.
 */
import Phaser from 'phaser';
import { TILE } from '../config';
import type { BeatClock } from '../audio/BeatClock';
import type { Voice } from '../audio/Voice';
import { SCRIPT } from '../data/script';
import { inRect, type Rect } from '../data/fernmouth';

/** Where everyone stands, in tiles (feet). */
export const VILLAGERS = {
  /** Pip hides against the stilts of the south-west stilt house (13,29). */
  pip: { x: 15.4, y: 28.6 },
  /** The well stands in the north-east of the village, off the north boardwalk. */
  well: { x: 25, y: 16.2 },
  /** Odalie stands in front of the well, glassed to the waist, clear of the boardwalk's mouth. */
  odalie: { x: 24.3, y: 17.4 },
} as const;

const PIP_TALK = ['VL-01', 'VL-02', 'VL-03', 'VL-04', 'VL-05', 'VL-06', 'VL-07'];
const ODALIE_TALK = ['VL-10', 'VL-11', 'VL-12', 'VL-13', 'VL-14', 'VL-15', 'VL-16', 'VL-17'];
const ODALIE_AGAIN = ['VL-18'];

/** Pip's figure: D5, F5, A5, G5. It rises and never lands on D, so it loops. */
const WHISTLE = [587.33, 698.46, 880, 783.99];
/** Talk starts within about two tiles, measured on the squashed 3/4 floor. */
const TALK_DIST = 38;
/** Walk this far off before Odalie has anything new (VL-18) to say. */
const LEAVE_DIST = 80;
/** Enemies this close mean a fight is on, so nobody starts chatting. */
const FIGHT_DIST = 200;
const FLOOR_SQUASH = 0.75;
const MARKER_DEPTH = 5900;
/** How close the camera moves in on the village at the end. */
const ENDING_ZOOM = 1.75;

const px = (t: number) => t * TILE;
const groundDist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(bx - ax, (by - ay) / FLOOR_SQUASH);

export interface VillagerHooks {
  clock: BeatClock;
  voice: Voice;
  hero: Phaser.Physics.Arcade.Sprite;
  enemies: Phaser.Physics.Arcade.Group;
  village: Rect;
  /** True while the player is free to wander: exploring, no cold open. */
  exploring: () => boolean;
}

export class Villagers {
  private pip: Phaser.GameObjects.Sprite;
  private odalie: Phaser.GameObjects.Sprite;
  private pipMarker: Phaser.GameObjects.Image;
  private odalieMarker: Phaser.GameObjects.Image;
  private pipTalked = false;
  private odalieTalked = false;
  /** Odalie says VL-18 once the band has walked off and come back. */
  private odalieAgainReady = false;
  private whistling = true;
  private ending: 'none' | 'waiting' | 'panning' | 'done' = 'none';
  private pipLaughed = false;
  private odalieLaughed = false;
  private odalieFree = false;
  private offBeat: () => void;

  constructor(private scene: Phaser.Scene, private h: VillagerHooks) {
    Villagers.makeMarkerTexture(scene);
    const { pip, odalie, well } = VILLAGERS;

    scene.add.image(px(well.x), px(well.y), 'well').setOrigin(0.5, 1).setDepth(px(well.y));
    this.pip = scene.add.sprite(px(pip.x), px(pip.y), 'pip', 0).setOrigin(0.5, 1).setDepth(px(pip.y));
    this.odalie = scene.add.sprite(px(odalie.x), px(odalie.y), 'odalie', 0).setOrigin(0.5, 1).setDepth(px(odalie.y));
    scene.add.ellipse(this.pip.x, this.pip.y - 1, 18, 6, 0x000000, 0.35).setDepth(4);
    scene.add.ellipse(this.odalie.x, this.odalie.y - 1, 18, 6, 0x000000, 0.3).setDepth(4);

    // Small solid footprints so nobody walks through a person or the well.
    const solid = scene.physics.add.staticGroup();
    const foot = (x: number, y: number, w: number, hgt: number) => {
      const z = scene.add.zone(x, y - hgt / 2, w, hgt);
      solid.add(z);
    };
    foot(this.pip.x, this.pip.y, 14, 6);
    foot(this.odalie.x, this.odalie.y, 14, 6);
    foot(px(well.x), px(well.y), 26, 10);
    scene.physics.add.collider(h.hero, solid);
    scene.physics.add.collider(h.enemies, solid);

    this.pipMarker = scene.add.image(this.pip.x, this.pip.y - 34, 'talk-marker').setTint(0xf2c14e).setDepth(MARKER_DEPTH);
    this.odalieMarker = scene.add.image(this.odalie.x, this.odalie.y - 52, 'talk-marker').setTint(0xf2c14e).setDepth(MARKER_DEPTH);

    this.offBeat = h.clock.onBeat((i) => this.onBeat(i));
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.offBeat();
      scene.cameras.main?.setZoom(1);
    });
  }

  /** Call every frame, in every stage (the ending runs while the scene holds the player still). */
  update(): void {
    const hero = this.h.hero;
    const calm = this.h.exploring() && !this.h.voice.busy && !this.fightNear();

    // Proximity talk.
    const dPip = groundDist(hero.x, hero.y, this.pip.x, this.pip.y);
    const dOd = groundDist(hero.x, hero.y, this.odalie.x, this.odalie.y);
    if (calm && !this.pipTalked && dPip < TALK_DIST) {
      this.pipTalked = true;
      this.h.voice.say(PIP_TALK);
    } else if (calm && dOd < TALK_DIST && (!this.odalieTalked || this.odalieAgainReady)) {
      this.h.voice.say(this.odalieTalked ? ODALIE_AGAIN : ODALIE_TALK);
      this.odalieTalked = true;
      this.odalieAgainReady = false;
    }
    if (this.odalieTalked && dOd > LEAVE_DIST) this.odalieAgainReady = true;

    // Glassed, Odalie can still turn her head toward whoever is close.
    if (this.ending === 'none') this.odalie.setFrame(dOd < 110 && hero.x > this.odalie.x + 6 ? 1 : 0);

    // Markers bob on the beat over anyone with something new to say.
    const bob = Math.round(Math.sin(this.h.clock.phase() * Math.PI) * -2);
    const showMarkers = this.h.exploring() && this.ending === 'none';
    this.pipMarker.setVisible(showMarkers && !this.pipTalked).setY(this.pip.y - 34 + bob);
    this.odalieMarker.setVisible(showMarkers && !this.odalieTalked).setY(this.odalie.y - 52 + bob);

    if (this.ending !== 'none') this.updateEnding();
  }

  /** Vell has fallen: the whistling stops for good and the village gets its moment. */
  aftermath(): void {
    this.whistling = false;
    this.pip.setFrame(0);
    this.ending = 'waiting';
  }

  // ---------------------------------------------------------------- whistle

  private onBeat(index: number): void {
    if (!this.whistling) return;
    // A bar of whistling, then a bar to breathe.
    if (index % 8 >= 4) { this.pip.setFrame(0); return; }
    const step = index % 4;
    this.pip.setFrame(step % 3);
    const vol = this.whistleVolume();
    if (vol <= 0) return;
    this.whistleNote(WHISTLE[step], vol, this.h.clock.interval * (step === 3 ? 1.6 : 0.85));
    this.floatNote();
  }

  /** Loudest beside Pip, gone at the far side of the village and anywhere outside it. */
  private whistleVolume(): number {
    const hero = this.h.hero;
    const v = this.h.village;
    const tx = Math.floor(hero.x / TILE);
    const ty = Math.floor(hero.y / TILE);
    const near: Rect = { x: v.x - 1, y: v.y - 1, w: v.w + 2, h: v.h + 2 };
    if (!inRect(near, tx, ty) || this.h.voice.busy || !this.h.clock.audible) return 0;
    const d = groundDist(hero.x, hero.y, this.pip.x, this.pip.y);
    const k = Phaser.Math.Clamp(1 - (d - 32) / 260, 0, 1);
    return 0.07 * k * k;
  }

  /** A soft whistle: near-pure sine that scoops up into the note, with a little vibrato. */
  private whistleNote(freq: number, gain: number, dur: number): void {
    const ctx = this.h.clock.ctx;
    const t = ctx.currentTime + 0.01;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 0.96, t);
    osc.frequency.exponentialRampToValueAtTime(freq, t + 0.06);
    const vib = ctx.createOscillator();
    vib.frequency.value = 5.5;
    const vibDepth = ctx.createGain();
    vibDepth.gain.value = freq * 0.006;
    vib.connect(vibDepth).connect(osc.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.05);
    g.gain.setValueAtTime(gain, t + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    // Pip's whistle is Pip's voice: it rides the dialogue bus, so mute covers it.
    osc.connect(g).connect(this.h.clock.voiceBus);
    osc.start(t);
    vib.start(t);
    osc.stop(t + dur + 0.05);
    vib.stop(t + dur + 0.05);
  }

  /** A little teal note drifts up from Pip with each whistled note. */
  private floatNote(): void {
    const n = this.scene.add.image(this.pip.x + 6, this.pip.y - 22, 'talk-marker')
      .setTint(0x6ff2d6).setScale(0.75).setDepth(MARKER_DEPTH - 1).setAlpha(0.9);
    this.scene.tweens.add({ targets: n, x: n.x + 6, y: n.y - 12, alpha: 0, duration: 900, onComplete: () => n.destroy() });
  }

  private fightNear(): boolean {
    const hero = this.h.hero;
    return this.h.enemies.getChildren().some((c) => {
      const e = c as Phaser.Physics.Arcade.Sprite;
      return e.active && Phaser.Math.Distance.Between(e.x, e.y, hero.x, hero.y) < FIGHT_DIST;
    });
  }

  // ---------------------------------------------------------------- ending

  /**
   * The end dialogue runs RB-50 to RB-53 at the Rootbell, then AF-01 to AF-03
   * belong to the village. When Odalie starts talking the camera leaves the
   * band, moves in close on her as she steps off the glass, cuts across to
   * Pip for the laugh, back to her, and returns to the band on AF-04.
   */
  private updateEnding(): void {
    const sub = this.h.voice.subtitle?.text;
    if (!sub) return;
    const cam = this.scene.cameras.main;
    const look = (o: Phaser.GameObjects.Sprite, ms: number, then?: () => void) =>
      cam.pan(o.x, o.y - 30, ms, 'Sine.easeInOut', true, (_c, p) => { if (p >= 1) then?.(); });
    if (this.ending === 'waiting' && sub === SCRIPT['AF-01']?.text) {
      this.ending = 'panning';
      cam.stopFollow();
      cam.zoomTo(ENDING_ZOOM, 1100, 'Sine.easeInOut');
      look(this.odalie, 1100, () => this.scene.time.delayedCall(250, () => this.freeOdalie()));
    }
    if (this.ending !== 'panning') return;
    if (!this.pipLaughed && sub === SCRIPT['AF-02']?.text) {
      this.pipLaughed = true;
      this.freeOdalie();
      look(this.pip, 700);
      this.pip.setFrame(3);
      this.scene.tweens.add({ targets: this.pip, y: this.pip.y - 5, duration: 140, yoyo: true, repeat: 2, delay: 500, ease: 'Quad.easeOut' });
    }
    if (!this.odalieLaughed && sub === SCRIPT['AF-03']?.text) {
      this.odalieLaughed = true;
      this.odalie.setFrame(3);
      look(this.odalie, 700);
    }
    if (sub === SCRIPT['AF-04']?.text) {
      this.ending = 'done';
      // Whatever was missed still ends with both of them free and happy.
      this.freeOdalie();
      this.pip.setFrame(3);
      const hero = this.h.hero;
      cam.zoomTo(1, 1100, 'Sine.easeInOut');
      cam.pan(hero.x, hero.y - 24, 1100, 'Sine.easeInOut', true,
        (_c, p) => { if (p >= 1) cam.startFollow(hero, true, 0.15, 0.15); });
    }
  }

  /** Odalie steps off the glass: the crust shatters and she takes a step forward. */
  private freeOdalie(): void {
    if (this.odalieFree) return;
    this.odalieFree = true;
    if (!this.odalieLaughed) this.odalie.setFrame(2);
    const { x, y } = this.odalie;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const s = this.scene.add.rectangle(x + Math.cos(a) * 6, y - 4 - Math.random() * 16, 2, 2, i % 2 ? 0xcfeefc : 0x9fe8ff)
        .setDepth(y + 1);
      this.scene.tweens.add({
        targets: s, x: s.x + Math.cos(a) * 18, y: s.y + Math.sin(a) * 10 + 6, alpha: 0,
        duration: 500 + Math.random() * 300, ease: 'Quad.easeOut', onComplete: () => s.destroy(),
      });
    }
    this.h.clock.cue('glass-thaw', 0.7, [880, 0.25, 'triangle', 0.06, 1320]);
    this.scene.tweens.add({ targets: this.odalie, y: y + 3, duration: 260, ease: 'Quad.easeOut' });
    this.odalie.setDepth(y + 3);
  }

  // ---------------------------------------------------------------- art

  /** An eighth note with a dark outline, drawn white so it can be tinted. */
  private static makeMarkerTexture(scene: Phaser.Scene): void {
    if (scene.textures.exists('talk-marker')) return;
    const pts: [number, number][] = [
      [3, 0], [3, 1], [3, 2], [3, 3], [3, 4], [3, 5], [4, 0], [4, 1], [5, 1], [5, 2],
      [1, 5], [2, 5], [0, 6], [1, 6], [2, 6], [3, 6], [1, 7], [2, 7],
    ];
    const g = scene.add.graphics();
    g.fillStyle(0x140c22);
    pts.forEach(([x, y]) => g.fillRect(x, y, 3, 3));
    g.fillStyle(0xffffff);
    pts.forEach(([x, y]) => g.fillRect(x + 1, y + 1, 1, 1));
    g.generateTexture('talk-marker', 8, 10);
    g.destroy();
  }
}
