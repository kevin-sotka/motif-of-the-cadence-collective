import Phaser from 'phaser';
import { BEAT_WINDOW, FERNMOUTH_BPM, GAME_H, GAME_W, PALETTE, TILE } from '../config';
import { BeatClock, getClock } from '../audio/BeatClock';
import type { Mix, TrackId } from '../audio/Music';
import { getVoice, type Voice } from '../audio/Voice';
import type { SfxKey } from '../audio/sfxList';
import { Controls, rumble, type FrameInput, type InputSource } from '../input/Controls';
import { BAND, type MemberDef, type MemberId } from '../data/band';
import {
  buildFernmouth, inRect, MAP_H, MAP_W, SOLID_TILES, T,
  type ArenaDef, type EnemyKind, type FernmouthLayout, type Rect,
} from '../data/fernmouth';
import { Enemy, type CombatApi } from '../entities/Enemy';
import { Vell, VELL_GLASS_BEATS, type VellMove } from '../entities/Vell';
import { Feel, FEEL, SHOW_TIMING, type Weight } from '../combat/Feel';
import { Villagers } from '../world/Villagers';
import { FrogChoir } from '../world/FrogChoir';
import { footOf } from '../data/sprites';

interface MemberState {
  def: MemberDef;
  hp: number;
  ability2Unlocked: boolean;
  ready: { basic: number; ability1: number; ability2: number };
  /** Length of the last cooldown in ms, for the HUD's fill. */
  cd: { basic: number; ability1: number; ability2: number };
}

type Slot = 'basic' | 'ability1' | 'ability2';

interface HitOpts {
  resonant: boolean;
  stun?: number;
  knock?: number;
  weight?: Weight;
  /** Zone ticks: damage numbers only, no hitstop or shake. */
  tick?: boolean;
}

/** A boss move whose telegraph is showing; it lands on the next beat. */
interface PreparedMove {
  move: VellMove;
  origin: Phaser.Math.Vector2;
  aim: Phaser.Math.Vector2;
}

interface Zone {
  kind: 'heal' | 'chord' | 'fire';
  x: number;
  y: number;
  r: number;
  beatsLeft: number;
  resonant: boolean;
}

interface ArenaState {
  def: ArenaDef;
  triggered: boolean;
  cleared: boolean;
  choir: FrogChoir;
  shade: Phaser.GameObjects.Rectangle;
  /** Ferns inside the hollow, dimmed with the floor until the choir sings. */
  props: Phaser.GameObjects.Image[];
}

type Stage = 'explore' | 'campfire' | 'boss' | 'victory' | 'gameover';

const MOVE_SPEED = 110;
/** How long a basic attack holds its pose: a 4-frame strip at 14 fps. */
const ATTACK_POSE_MS = 290;
/** How long an ability holds its pose: a 4-frame strip at 10 fps. */
const ABILITY_POSE_MS = 400;
/** How long a hit holds the hurt pose: a 2-frame strip at 8 fps. */
const HURT_POSE_MS = 250;
const px = (t: number) => t * TILE + TILE / 2;
/** The floor is seen at an angle, so circles on it are squashed ellipses. */
const FLOOR_SQUASH = 0.75;
const groundDist = (x1: number, y1: number, x2: number, y2: number) => Math.hypot(x2 - x1, (y2 - y1) / FLOOR_SQUASH);
const DEPTH = { overlay: 5000, text: 6000 };
/**
 * A glassed hollow's shade sits on the floor, under every character, so it
 * dims the ground and leaves the fighters readable on top of it.
 */
const SHADE_DEPTH = 4;
const HOLLOW_PROP_TINT = 0x77738f;
/** A thin rim in each side's colour keeps characters off the busy swamp floor. */
const HERO_RIM = 0xf2c14e;
/** Phase 2: beats Vell chases whoever drew her off the bell. */
const LURE_BEATS = 8;
/** Phase 2: how far off her post (px) she must be before a shot can reach the bell. */
const BELL_OPEN_DIST = 56;
/** Where she stops short of the hero while chasing, so the chase is a threat and not a body slam. */
const LURE_STANDOFF = 44;

export class FernmouthScene extends Phaser.Scene implements CombatApi {
  // Public state the HUD reads every frame
  members: MemberState[] = [];
  active = 0;
  encore = 0;
  private nextStepAt = 0;
  groove = 0;
  cohesion = 50;
  stage: Stage = 'explore';
  boss: Vell | null = null;
  toastQueue: string[] = [];
  lastResonantAt = 0;
  muted = false;
  inputSource: InputSource = 'keyboard';

  clock!: BeatClock;
  private layout!: FernmouthLayout;
  private map!: Phaser.Tilemaps.Tilemap;
  private ground!: Phaser.Tilemaps.TilemapLayer;
  private controls!: Controls;
  private hero!: Phaser.Physics.Arcade.Sprite;
  private facing = new Phaser.Math.Vector2(1, 0);
  private enemies!: Phaser.Physics.Arcade.Group;
  private bolts!: Phaser.Physics.Arcade.Group;
  private fx!: Phaser.GameObjects.Graphics;
  private fxTop!: Phaser.GameObjects.Graphics;
  private zones: Zone[] = [];
  private arenas: ArenaState[] = [];
  private glass = new Map<string, number>(); // "x,y" -> beat index when it shatters
  private dashUntil = 0;
  private invulnUntil = 0;
  private shieldUntil = 0;
  private hymnUntil = 0;
  private swapReadyAt = 0;
  private hurtFlashUntil = 0;
  private slideUntil = 0;
  private slideHit = new Set<Phaser.GameObjects.GameObject>();
  private bossShade: Phaser.GameObjects.Rectangle | null = null;
  private campfireDone = false;
  /** The campfire talk has finished and the choice is open. */
  campfireReady = false;
  private offBeat: (() => void) | null = null;
  private castPoseUntil = 0;
  /** Basic attacks play the attack strip; abilities play the ability strip. */
  private castPose: 'attack' | 'ability' = 'attack';
  private hurtPoseUntil = 0;
  /** The pose end time whose one-shot animation is already playing, so each cast or hit restarts it once. */
  private oneShotFor = 0;
  private feel!: Feel;
  private voice!: Voice;
  private bell!: Phaser.GameObjects.Sprite;
  private gateArt!: Phaser.GameObjects.Sprite;
  /** The stitched painting is loaded and drawn under everything. */
  private painted = false;
  /** Resonant hits since the last Resonant bark. */
  private resonantCount = 0;
  /** Enemy kinds that have already called out their spawn line. */
  private enemyAware = new Set<string>();
  private villagePatrolSeen = false;
  private nextBossBarkAt = 0;
  /** The "shoot the bell" hint has been shown this fight. */
  private bellHintShown = false;
  private buffered: { slot: Slot; member: number; resonant: boolean; expires: number } | null = null;
  private dashQueuedAt = 0;
  private prepared: PreparedMove[] = [];
  private spiralTurn = 0;
  /** Phase 3: the tempo change announced for the next bar line. */
  tempoWarn: number | null = null;
  /** The opening dialogue on the dock is still running (Glass Silence plays under it). */
  private coldOpen = false;
  /** Last music cue sent, so the mix only changes when the game state does. */
  private musicKey = '';
  private grooveKey = '';
  /** Pip and Odalie (src/world/Villagers.ts). */
  private villagers!: Villagers;

  constructor() {
    super('Fernmouth');
  }

  create(): void {
    this.clock = getClock(FERNMOUTH_BPM);
    this.clock.setBpm(FERNMOUTH_BPM);
    const music = this.clock.music;
    (['glass-silence', 'fernmouth-explore', 'hollow-fight', 'campfire', 'cantor-vell-sustain', 'cantor-vell-tone-shield', 'rootbell-rings'] as TrackId[])
      .forEach((id) => music.preload(id));
    // The title theme hands over on a bar line; after that its 30 MB of decoded audio can go.
    this.time.delayedCall(8000, () => music.unload('motif-title-theme'));
    this.musicKey = '';
    this.grooveKey = '';
    this.feel = new Feel(this);
    this.voice = getVoice(this.clock);
    this.voice.clear();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.voice.clear());
    this.layout = buildFernmouth();
    this.resetState();

    // Tilemap from the layout plan
    this.map = this.make.tilemap({ data: this.layout.grid, tileWidth: TILE, tileHeight: TILE });
    // With the painted island stitched, it is the ground and the tile layer only draws glass.
    this.painted = this.textures.exists('tiles-overlay');
    if (this.painted) this.add.image(0, 0, 'fernmouth-map').setOrigin(0, 0).setDepth(-10);
    const tiles = this.painted
      ? this.map.addTilesetImage('tiles-overlay', 'tiles-overlay', TILE, TILE, 0, 0)!
      : this.map.addTilesetImage('tiles', 'tiles', TILE, TILE, 0, 0)!;
    this.ground = this.map.createLayer(0, tiles, 0, 0)!;
    this.ground.setCollision(SOLID_TILES);
    this.physics.world.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE);

    this.fx = this.add.graphics().setDepth(5);
    this.fxTop = this.add.graphics().setDepth(DEPTH.overlay - 1);

    // 3/4 view: every root tile stands up as a block with a front face,
    // depth-sorted by its base so characters can walk behind it.
    this.layout.grid.forEach((row, y) => row.forEach((tile, x) => {
      if (tile !== T.ROOT) return;
      if (!this.painted) {
        this.add.image(x * TILE, (y + 1) * TILE, 'root-block').setOrigin(0, 1).setDepth((y + 1) * TILE - 1);
        return;
      }
      // Over the painting, root clumps are thickets of fern that stand up out of the mud.
      const key = (x * 7 + y * 13) % 5 === 0 ? 'fern-glass' : (x + y) % 2 ? 'fern-large' : 'fern-small';
      this.add.image(px(x), (y + 1) * TILE + 2, key).setOrigin(0.5, 1).setDepth((y + 1) * TILE - 1).setFlipX((x + y) % 3 === 0);
    }));

    // Rootbell and campfire props
    this.bell = this.add.sprite(px(this.layout.bell.x), px(this.layout.bell.y) + 8, 'rootbell-art', 0).setOrigin(0.5, 1).setDepth(px(this.layout.bell.y) + 8);
    this.add.sprite(px(this.layout.campfire.x), px(this.layout.campfire.y) + 8, 'campfire-art', 0).setOrigin(0.5, 1)
      .setDepth(px(this.layout.campfire.y) + 8).play('campfire-burn');
    // Dressing: walk-through props on the dock and in the village, lily pads on the water.
    const decor: [string, number, number][] = [
      ['stilt-house', 15, 12], ['stilt-house', 20, 12], ['stilt-house', 13, 29],
      ['lantern-post', 2, 18], ['lantern-post', 11, 18], ['barrel', 3, 18], ['crates', 9, 18], ['rope-coil', 7, 23],
      ['fishing-net', 10, 22], ['mooring-post', 2, 23], ['mooring-post', 11, 23],
      ['barrel', 24, 14], ['crates', 13, 27], ['lantern-post', 13, 20], ['lantern-post', 25, 22], ['rope-coil', 24, 27],
      ['lantern-post', 26, 19], ['lantern-post', 45, 19],
      ['lily-pads', 29, 17], ['lily-pads', 44, 25], ['lily-pads', 6, 27], ['lily-pads', 60, 34], ['lily-pads', 27, 36], ['lily-pads', 58, 8],
    ];
    decor.forEach(([key, tx, ty]) => {
      const flat = key === 'lily-pads' || key === 'rope-coil' || key === 'fishing-net';
      this.add.image(px(tx), (ty + 1) * TILE, key).setOrigin(0.5, 1).setDepth(flat ? 2 : (ty + 1) * TILE - 2);
    });

    const g = this.layout.gate;
    this.gateArt = this.add.sprite((g.x + g.w / 2) * TILE, (g.y + g.h) * TILE, 'choir-gate', 0).setOrigin(0.5, 1)
      .setDepth((g.y + g.h) * TILE);

    // Player
    const checkpoint = this.registry.get('checkpoint') as string;
    const start = checkpoint === 'boss' ? { x: this.layout.gate.x - 1, y: this.layout.gate.y + 1 } : this.layout.start;
    this.hero = this.physics.add.sprite(px(start.x), px(start.y), 'zorath', 0);
    // Feet-based origin and a footprint-only body for the 3/4 view.
    this.hero.setOrigin(0.5, 1);
    if (this.hero.preFX) { this.hero.preFX.padding = 2; this.hero.preFX.addGlow(HERO_RIM, 1.4, 0, false, 0.1, 3); }
    (this.hero.body as Phaser.Physics.Arcade.Body).setSize(14, 8).setOffset((this.hero.width - 14) / 2, this.hero.height - 8).setCollideWorldBounds(true);
    this.physics.add.collider(this.hero, this.ground);

    // Enemies and projectiles
    this.enemies = this.physics.add.group({ runChildUpdate: false });
    this.physics.add.collider(this.enemies, this.ground);
    this.physics.add.collider(this.enemies, this.enemies);
    this.bolts = this.physics.add.group();
    this.physics.add.collider(this.bolts, this.ground, (b) => (b as Phaser.GameObjects.GameObject).destroy());
    this.physics.add.overlap(this.bolts, this.hero, (_p, b) => this.onBoltHitsPlayer(b as Phaser.Physics.Arcade.Image));
    this.physics.add.overlap(this.bolts, this.enemies, (b, e) => this.onBoltHitsEnemy(b as Phaser.Physics.Arcade.Image, e as Enemy));

    this.layout.villageSpawns.forEach((s) => this.spawnEnemy(s.kind, s.x, s.y, null));
    this.villagers = new Villagers(this, { clock: this.clock, voice: this.voice, hero: this.hero, enemies: this.enemies,
      village: this.layout.village, exploring: () => this.stage === 'explore' && !this.coldOpen });
    this.buildArenas(checkpoint === 'boss');

    // Camera
    const cam = this.cameras.main;
    cam.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE);
    cam.startFollow(this.hero, true, 0.15, 0.15);
    cam.setRoundPixels(true);
    cam.setBackgroundColor(PALETTE.night);

    this.controls = new Controls(this);
    this.inputSource = this.controls.lastSource;

    // Pause when the iPad app is backgrounded or the controller drops out.
    const onHidden = () => { if (document.visibilityState === 'hidden') this.pauseGame(); };
    document.addEventListener('visibilitychange', onHidden);
    const portrait = window.matchMedia('(orientation: portrait) and (pointer: coarse)');
    const onTurn = () => { if (portrait.matches) this.pauseGame(); };
    portrait.addEventListener('change', onTurn);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => portrait.removeEventListener('change', onTurn));
    const onPadLost = () => this.pauseGame('Controller disconnected.\nReconnect it and press Start, or tap to resume.');
    this.input.gamepad?.on('disconnected', onPadLost);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      document.removeEventListener('visibilitychange', onHidden);
      this.input.gamepad?.off('disconnected', onPadLost);
    });
    // A controller press is not a gesture the browser accepts for audio, so ask for one tap.
    this.time.delayedCall(1200, () => {
      if (!this.clock.audible) {
        this.toast(this.inputSource === 'keyboard' ? 'Press any key to turn on sound.' : 'Tap the screen once to turn on sound.');
      }
    });

    this.offBeat = this.clock.onBeat((i) => this.onBeat(i));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.offBeat?.());

    if (!this.scene.isActive('Hud')) this.scene.launch('Hud');
    else this.scene.get('Hud').scene.restart();

    const retry = this.registry.get('retry') as boolean;
    this.registry.set('retry', false);
    if (retry) this.time.delayedCall(500, () => this.voice.say([Phaser.Utils.Array.GetRandom(['SY-02', 'SY-03', 'SY-04', 'SY-05'])]));
    if (checkpoint === 'boss') {
      this.toast('The Rootbell waits beyond the gate.');
    } else if (!retry) {
      this.coldOpen = true;
      this.time.delayedCall(400, () => this.voice.say(['CO-01', 'CO-02', 'CO-03', 'CO-04', 'CO-05', 'CO-06', 'CO-07', 'CO-08', 'CO-09'],
        () => { this.coldOpen = false; }));
    }
  }

  private resetState(): void {
    this.members = BAND.map((def) => ({
      def,
      hp: def.maxHp,
      ability2Unlocked: def.ability2Unlocked,
      ready: { basic: 0, ability1: 0, ability2: 0 },
      cd: { basic: 1, ability1: 1, ability2: 1 },
    }));
    this.active = 0;
    this.encore = 0;
    this.groove = 0;
    this.cohesion = (this.registry.get('cohesion') as number | undefined) ?? 50;
    this.stage = 'explore';
    this.boss = null;
    this.toastQueue = [];
    this.zones = [];
    this.arenas = [];
    this.glass.clear();
    this.campfireDone = false;
    this.bossShade = null;
    this.buffered = null;
    this.prepared = [];
    this.tempoWarn = null;
    this.resonantCount = 0;
    this.enemyAware.clear();
    this.villagePatrolSeen = false;
    this.nextBossBarkAt = 0;
    this.bellHintShown = false;
    this.coldOpen = false;
  }

  private buildArenas(allCleared: boolean): void {
    this.layout.arenas.forEach((def) => {
      const r = def.rect;
      const shade = this.add.rectangle(r.x * TILE, r.y * TILE, r.w * TILE, r.h * TILE, 0x05030f, 0.5)
        .setOrigin(0, 0).setDepth(SHADE_DEPTH);
      const inside = (o: Phaser.GameObjects.Image) => o.x >= r.x * TILE && o.x <= (r.x + r.w) * TILE && o.y >= r.y * TILE && o.y <= (r.y + r.h) * TILE + 4;
      const props = this.children.list.filter((o): o is Phaser.GameObjects.Image =>
        o instanceof Phaser.GameObjects.Image && o.texture.key.startsWith('fern') && inside(o));
      if (!allCleared) props.forEach((o) => o.setTint(HOLLOW_PROP_TINT));
      const choir = new FrogChoir(this, px(def.choir.x), px(def.choir.y) + 8, px(def.choir.y) + 6,
        { feel: this.feel, clock: this.clock, area: { x: r.x * TILE, y: r.y * TILE, w: r.w * TILE, h: r.h * TILE }, overDepth: DEPTH.overlay + 1 });
      const state: ArenaState = { def, triggered: allCleared, cleared: allCleared, choir, shade, props };
      if (allCleared) this.freeChoir(state, true);
      this.arenas.push(state);
    });
    if (allCleared) {
      this.campfireDone = true;
      this.openGate();
    }
    const b = this.layout.bossArena;
    this.bossShade = this.add.rectangle(b.x * TILE, b.y * TILE, b.w * TILE, b.h * TILE, 0x05030f, 0.45)
      .setOrigin(0, 0).setDepth(DEPTH.overlay);
  }

  // ---------------------------------------------------------------- loop

  update(time: number, delta: number): void {
    this.clock.update();
    this.updateMusic(time);
    this.villagers.update();
    this.arenas.forEach((a) => a.choir.update());
    const input = this.controls.read();
    this.inputSource = this.controls.lastSource;
    if (input.mute) this.muted = this.clock.toggleMute();

    // Hitstop: the world holds still, but presses are buffered, not lost.
    if (this.feel.tick(time)) {
      if (this.stage === 'explore' || this.stage === 'boss') this.bufferDuringFreeze(time, input);
      this.drawFx(time);
      return;
    }

    if (this.stage === 'gameover' || this.stage === 'victory') {
      (this.hero.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
      if (input.any && time > this.swapReadyAt) {
        if (this.stage === 'victory') this.registry.set('checkpoint', 'dock');
        this.scene.restart();
      }
      this.drawFx(time);
      return;
    }

    if (this.stage === 'campfire') {
      (this.hero.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
      // The band talks it through first; the choice opens when Liora asks.
      if (!this.campfireReady) { /* listening */ }
      else if (input.attack) this.chooseCampfire('charge');
      else if (input.dash) this.chooseCampfire('sneak');
      this.drawFx(time);
      return;
    }

    this.handleMovement(time, input);
    this.handleActions(time, input);
    this.regenBench(delta);
    this.checkTriggers();

    const api: CombatApi = this;
    this.enemies.getChildren().forEach((c) => (c as Enemy).think(time, api));
    if (this.boss) {
      this.boss.drift(time);
      this.bossContact();
      this.checkBellShots();
    }
    this.frameBell();

    this.standingOnGlass(delta);
    this.sortByFeet();
    this.updateHeroSprite(time);
    if (time < this.hurtFlashUntil) this.hero.setTintFill(0xff4b3e);
    else this.hero.clearTint();
    this.hero.setAlpha(time < this.invulnUntil ? 0.6 : 1);
    this.drawFx(time);
  }

  /**
   * Picks the hero's texture, frame and animation. In order: the hurt strip
   * while a hit lands, the attack or ability strip while casting, a walk cycle
   * while moving (left walks flip for right), and a still pose when idle (the
   * first walk frame, the design sheet, or the side view for left and right).
   * Any strip that has not been painted yet falls back to the design sheet:
   * frame 0 faces down, 2 faces up, 3 is the cast stance.
   */
  private updateHeroSprite(time: number): void {
    const id = this.current.def.id;
    const has = (k: string) => this.textures.exists(k);
    let key: string = id;
    let frame: number | undefined;
    let anim: string | undefined;
    let oneShot = 0;
    let flip = false;
    const f = this.facing;
    const vertical = Math.abs(f.y) >= Math.abs(f.x);
    const dir = vertical ? (f.y < 0 ? 'up' : 'down') : 'left';
    const body = this.hero.body as Phaser.Physics.Arcade.Body;
    const moving = body.velocity.lengthSq() > 1;
    const cast = `${id}-${this.castPose === 'attack' ? 'attack' : 'ability'}-down`;
    const walk = `${id}-walk-${dir}`;

    if (time < this.hurtPoseUntil && has(`${id}-hurt`)) {
      key = anim = `${id}-hurt`;
      oneShot = this.hurtPoseUntil;
      flip = f.x < 0;
    } else if (time < this.castPoseUntil && has(cast)) {
      key = anim = cast;
      oneShot = this.castPoseUntil;
      flip = f.x < 0;
    } else if (time < this.castPoseUntil && has(`${id}-attack-down`)) {
      key = anim = `${id}-attack-down`;
      oneShot = this.castPoseUntil;
      flip = f.x < 0;
    } else if (time < this.castPoseUntil) {
      frame = 3;
      flip = f.x < 0;
    } else if (moving && has(walk)) {
      key = anim = walk;
      flip = !vertical && f.x > 0;
    } else if (!vertical && has(`${id}-side`)) {
      key = `${id}-side`;
      flip = f.x > 0;
    } else if (id === 'zorath') {
      key = `zorath-walk-${dir}`;
      frame = 0;
    } else {
      frame = dir === 'up' ? 2 : 0;
    }

    if (anim) {
      const restart = oneShot !== 0 && this.oneShotFor !== oneShot;
      if (restart) this.oneShotFor = oneShot;
      // A one-shot that ends a few ms before its pose does holds its last frame instead of replaying.
      if (restart || oneShot === 0 || this.hero.anims.currentAnim?.key !== anim) this.hero.anims.play(anim, !restart);
    } else {
      if (this.hero.anims.isPlaying) this.hero.anims.stop();
      if (this.hero.texture.key !== key || (frame !== undefined && String(this.hero.frame.name) !== String(frame))) this.hero.setTexture(key, frame);
    }

    // Keep the feet on the origin and the footprint at the feet whatever the frame size.
    const footFromBottom = footOf(key);
    const w = this.hero.frame.width, h = this.hero.frame.height;
    this.hero.setOrigin(0.5, (h - footFromBottom) / h);
    body.setOffset((w - 14) / 2, h - footFromBottom - 8);
    this.hero.setFlipX(flip);
  }

  /** 3/4 view: whatever stands lower on screen draws in front. */
  private sortByFeet(): void {
    this.hero.setDepth(this.hero.y);
    this.enemies.getChildren().forEach((c) => { const e = c as Enemy; e.setDepth(e.y); });
    this.bolts.getChildren().forEach((c) => { const b = c as Phaser.Physics.Arcade.Image; b.setDepth(b.y); });
    if (this.boss) this.boss.setDepth(this.boss.y);
  }

  /** Bark pool prefix for a band member, e.g. ZO for Zorath. */
  private barkFor(id: MemberId, group: string): string {
    const p: Record<MemberId, string> = { zorath: 'ZO', liora: 'LI', erynn: 'ER', tavian: 'TA' };
    return `${p[id]}-${group}`;
  }

  /** Enemies call out once per kind when they first attack, then now and then. */
  enemyBark(kind: string): void {
    const pre = kind === 'hushguard' ? 'HG' : kind === 'archer' ? 'HA' : null;
    if (!pre) return;
    if (!this.enemyAware.has(kind)) {
      this.enemyAware.add(kind);
      this.voice.bark(`${pre}-SP`);
    } else if (Math.random() < 0.3) this.voice.bark(`${pre}-AT`);
  }

  /** First village patrol: the band sizes up the Hushguard. */
  enemyNoticed(arenaId: string | null): void {
    if (arenaId !== null || this.villagePatrolSeen || this.stage !== 'explore') return;
    this.villagePatrolSeen = true;
    this.voice.say(['VL-20', 'VL-21', 'VL-22', 'VL-23']);
  }

  get current(): MemberState {
    return this.members[this.active];
  }

  private handleMovement(time: number, input: FrameInput): void {
    const body = this.hero.body as Phaser.Physics.Arcade.Body;
    if (time < this.dashUntil || time < this.slideUntil) {
      if (time < this.slideUntil) this.slideDamage();
      return;
    }
    const slow = this.isOnGlass(this.hero.x, this.hero.y) ? 0.6 : 1;
    if (input.move.lengthSq() > 0.01) {
      this.facing.copy(input.move).normalize();
      if (time >= this.nextStepAt) {
        // Two steps per beat at 96 BPM feels like a brisk walk.
        this.nextStepAt = time + this.clock.interval * 500;
        this.clock.cue(slow < 1 ? 'step-glass' : 'step-mud', 0.35, undefined, 0.9 + Math.random() * 0.2);
      }
      body.setVelocity(input.move.x * MOVE_SPEED * slow, input.move.y * MOVE_SPEED * slow);
    } else {
      body.setVelocity(0, 0);
    }
  }

  /** Pause from any source: Start, Esc, the touch button, backgrounding, or a lost controller. */
  pauseGame(message?: string): void {
    if (!this.scene.isActive() || this.stage === 'gameover' || this.stage === 'victory') return;
    (this.hero.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
    this.scene.pause();
    this.scene.get('Hud').events.emit('paused', message);
  }

  private handleActions(time: number, input: FrameInput): void {
    if (input.pause) {
      this.pauseGame();
      return;
    }
    if (input.swapTo !== null) this.trySwap(input.swapTo, time);
    else if (input.swapCycle !== 0) this.trySwap(this.nextAlive(input.swapCycle), time);

    const wantsDash = input.dash || (this.dashQueuedAt > 0 && time - this.dashQueuedAt < FEEL.buffer);
    this.dashQueuedAt = 0;
    if (wantsDash && time > this.dashUntil + 450) {
      const dir = this.facing.clone();
      (this.hero.body as Phaser.Physics.Arcade.Body).setVelocity(dir.x * 280, dir.y * 280);
      this.dashUntil = time + 150;
      this.invulnUntil = time + 220;
      this.clock.cue('dash', 0.8, [600, 0.08, 'triangle', 0.08, 300]);
      this.afterimage();
    }

    const m = this.current;
    // A buffered press fires the frame its cooldown ends.
    const b = this.buffered;
    if (b) {
      if (b.member !== this.active || time > b.expires) this.buffered = null;
      else if (time >= m.ready[b.slot]) {
        this.buffered = null;
        this.cast(b.slot, time, b.resonant);
      }
    }
    if (input.attack) this.press('basic', time);
    if (input.ability1) this.press('ability1', time);
    if (input.ability2) {
      if (!m.ability2Unlocked) this.toast(`${m.def.name}'s second ability is still locked. Free a frog choir.`);
      else this.press('ability2', time);
    }
    if (input.encore) {
      if (this.encore >= 100) this.doEncore();
      else this.toast('The Encore meter is not full yet.');
    }
  }

  /**
   * An attack or ability press. Timing is judged at the press, so a press
   * on the beat stays Resonant even if it waits a few frames for a cooldown.
   */
  private press(slot: Slot, time: number): void {
    const wait = this.current.ready[slot] - time;
    if (wait > FEEL.buffer) return;
    if (this.buffered) return;
    const resonant = this.judge();
    if (wait <= 0) this.cast(slot, time, resonant);
    else this.buffered = { slot, member: this.active, resonant, expires: time + FEEL.buffer + 60 };
  }

  private bufferDuringFreeze(time: number, input: FrameInput): void {
    if (input.dash) this.dashQueuedAt = time;
    const slot: Slot | null = input.attack ? 'basic' : input.ability1 ? 'ability1' : input.ability2 && this.current.ability2Unlocked ? 'ability2' : null;
    if (slot && !this.buffered) {
      this.buffered = { slot, member: this.active, resonant: this.judge(), expires: time + FEEL.buffer + 120 };
    }
  }

  /** Dash afterimage: two fading copies of the hero. */
  private afterimage(): void {
    [0, 50].forEach((delay) => this.time.delayedCall(delay, () => {
      const g = this.add.image(this.hero.x, this.hero.y, this.hero.texture.key, this.hero.frame.name)
        .setOrigin(0.5, 1).setFlipX(this.hero.flipX).setTintFill(this.current.def.color).setAlpha(0.5).setDepth(this.hero.y - 1);
      this.tweens.add({ targets: g, alpha: 0, duration: 200, onComplete: () => g.destroy() });
    }));
  }

  // ---------------------------------------------------------------- the beat

  private onBeat(index: number): void {
    // Zones pulse on the beat
    this.zones.forEach((z) => {
      if (z.kind === 'chord') this.damageArea(z.x, z.y, z.r, z.resonant ? 14 : 9, { resonant: z.resonant, tick: true });
      if (z.kind === 'heal') {
        if (groundDist(z.x, z.y, this.hero.x, this.hero.y) <= z.r) {
          this.healActive(z.resonant ? 9 : 6);
        }
      }
      if (z.kind === 'fire') this.damageArea(z.x, z.y, z.r, 8, { resonant: false, tick: true });
      z.beatsLeft -= 1;
    });
    this.zones = this.zones.filter((z) => z.beatsLeft > 0);

    // Glass shatters back to mud when its time is up
    let thawed = false;
    this.glass.forEach((until, key) => {
      if (index >= until) {
        thawed = true;
        const [x, y] = key.split(',').map(Number);
        this.map.putTileAt(this.layout.grid[y][x], x, y);
        this.glass.delete(key);
      }
    });
    if (thawed) this.clock.cue('glass-thaw', 0.6);

    const api: CombatApi = this;
    this.enemies.getChildren().forEach((c) => (c as Enemy).onBeat(api));
    if (this.boss && this.stage === 'boss') this.bossOnBeat(index);
    this.arenas.forEach((a) => a.choir.onBeat(index, this.hero.x, this.hero.y));
  }

  /** Was this action on the beat? Updates the Groove streak either way. */
  private judge(): boolean {
    const window = this.inputSource === 'touch' ? BEAT_WINDOW.touch : BEAT_WINDOW.standard;
    const onBeat = this.clock.isOnBeat(window);
    if (SHOW_TIMING) {
      const ms = Math.round(this.clock.offset() * 1000);
      this.floatText(this.hero.x - 22, this.hero.y - 60, `${ms > 0 ? '+' : ''}${ms}ms`, onBeat ? '#6ff2d6' : '#9a86c4');
    }
    if (onBeat) {
      this.feel.ring(this.hero.x, this.hero.y, this.groove >= 2 ? 30 : 22, 0xf2c14e, 220);
      this.clock.sfx(1975, 0.05, 'sine', 0.04);
      this.groove += 1;
      this.lastResonantAt = this.time.now;
      this.resonantCount += 1;
      if (this.groove === 3) this.voice.bark(this.barkFor(this.current.def.id, 'GR'));
      else if (this.resonantCount % 4 === 0) this.voice.bark(this.barkFor(this.current.def.id, 'RE'));
      const fill = 8 * (0.75 + this.cohesion / 100) * (this.groove >= 3 ? 1.5 : 1);
      this.encore = Math.min(100, this.encore + fill);
      this.floatText(this.hero.x, this.hero.y - 54, this.groove >= 3 ? 'GROOVE' : 'RESONANT', '#f2c14e');
      rumble(this, 40, 0, 0.35);
    } else {
      this.groove = 0;
    }
    return onBeat;
  }

  private power(resonant: boolean): number {
    let p = resonant ? 1.5 : 1;
    if (resonant && this.groove >= 3) p *= 1.2;
    if (this.time.now < this.hymnUntil) p *= 1.5;
    return p;
  }

  // ---------------------------------------------------------------- abilities

  private cast(slot: Slot, time: number, resonant: boolean): void {
    const m = this.current;
    const def = slot === 'basic' ? m.def.basic : slot === 'ability1' ? m.def.ability1 : m.def.ability2;
    const p = this.power(resonant);
    const range = resonant ? 1.3 : 1;
    const x = this.hero.x;
    const y = this.hero.y;
    const f = this.facing.clone();
    const ahead = (d: number) => ({ x: x + f.x * d, y: y + f.y * d });
    const len = def.beats * this.clock.interval * 1000;
    m.cd[slot] = len;
    m.ready[slot] = time + len * (resonant ? 0.5 : 1);
    const id: MemberId = m.def.id;
    // Zorath's Power Slide is a lunge, so it keeps the slash; every other ability gets the cast strip.
    this.castPose = slot === 'basic' || (id === 'zorath' && slot === 'ability1') ? 'attack' : 'ability';
    this.castPoseUntil = time + (this.castPose === 'attack' ? ATTACK_POSE_MS : ABILITY_POSE_MS);

    if (slot === 'basic') {
      if (id === 'zorath') {
        const a = ahead(18);
        this.damageArea(a.x, a.y, 20 * range, 10 * p, { resonant, knock: 70 });
        this.feel.slash(x, y, f, 20 * range, resonant ? 0xf2c14e : m.def.color, resonant);
        this.clock.cue('zorath-chord-slash', 0.8, [330, 0.09, 'sawtooth', 0.1, 220]);
      } else if (id === 'liora') {
        this.fireBolt(x, y, f, 170, 7 * p, 'player', resonant);
        this.clock.cue('liora-note-bolt', 0.8, [880, 0.07, 'sine', 0.1]);
      } else if (id === 'erynn') {
        this.damageArea(x, y, 28 * range, 8 * p, { resonant, knock: 40 });
        this.flashCircle(x, y, 28 * range, m.def.color);
        this.clock.cue('erynn-chord-pulse', 0.8, [523, 0.1, 'square', 0.07]);
      } else {
        const a = ahead(16);
        this.damageArea(a.x, a.y, 26 * range, 13 * p, { resonant, knock: 110, weight: 'heavy' });
        this.flashCircle(a.x, a.y, 26 * range, m.def.color);
        this.feel.ring(a.x, a.y, 26 * range, m.def.color, 200);
        this.feel.shake('light');
        this.clock.cue('tavian-drum-slam', 0.8, [90, 0.14, 'sine', 0.25, 50]);
      }
      return;
    }

    this.voice.bark(this.barkFor(id, slot === 'ability1' ? 'A1' : 'A2'));
    if (id === 'zorath' && slot === 'ability1') {
      // Power Slide: dash forward, damaging everything along the way.
      this.slideUntil = time + 260;
      this.slideHit.clear();
      this.invulnUntil = time + 260;
      (this.hero.body as Phaser.Physics.Arcade.Body).setVelocity(f.x * 320, f.y * 320);
      this.hero.setData('slidePower', 20 * p);
      this.hero.setData('slideResonant', resonant);
      this.clock.cue('zorath-power-slide', 0.8, [220, 0.26, 'sawtooth', 0.12, 660]);
    } else if (id === 'zorath') {
      this.damageArea(x, y, 52 * range, 25 * p, { resonant, knock: 140, weight: 'heavy' });
      this.flashCircle(x, y, 52 * range, 0xff8a3d);
      this.feel.ring(x, y, 52 * range, 0xff7a2e, 280);
      this.zones.push({ kind: 'fire', x, y, r: 26, beatsLeft: 2, resonant });
      this.feel.shake('heavy');
      this.clock.cue('zorath-feedback-burst', 0.8, [1200, 0.3, 'sawtooth', 0.12, 150]);
    } else if (id === 'liora' && slot === 'ability1') {
      this.zones.push({ kind: 'heal', x, y, r: 34 * range, beatsLeft: 5, resonant });
      this.clock.cue('liora-rain-arpeggio', 0.8, [1046, 0.4, 'sine', 0.1, 523]);
    } else if (id === 'liora') {
      this.hymnUntil = time + this.clock.interval * 1000 * (resonant ? 6 : 4);
      this.toast('Tempo Hymn: the whole band hits harder.');
      this.clock.cue('liora-tempo-hymn', 0.8, [659, 0.5, 'triangle', 0.12, 988]);
    } else if (id === 'erynn' && slot === 'ability1') {
      this.shieldUntil = time + (resonant ? 2200 : 1500);
      this.clock.cue('erynn-shell-shield', 0.8, [392, 0.3, 'square', 0.08, 784]);
    } else if (id === 'erynn') {
      const a = ahead(24);
      this.zones.push({ kind: 'chord', x: a.x, y: a.y, r: 28 * range, beatsLeft: 4, resonant });
      this.clock.cue('erynn-hanging-chord', 0.8, [440, 0.4, 'triangle', 0.1]);
    } else if (id === 'tavian' && slot === 'ability1') {
      const stun = this.clock.interval * 1000 * (resonant ? 3 : 2);
      this.damageArea(x, y, 62 * range, 12 * p, { resonant, stun, knock: 160, weight: 'heavy' });
      this.flashCircle(x, y, 62 * range, m.def.color);
      this.feel.ring(x, y, 62 * range, m.def.color, 320);
      this.feel.shake('heavy');
      this.clock.cue('tavian-stomp', 0.8, [70, 0.3, 'sine', 0.35, 40]);
    } else if (id === 'tavian') {
      const buoy = this.physics.add.image(x, y, 'buoy').setDepth(9);
      buoy.setData('owner', 'player');
      buoy.setData('damage', 18 * p);
      buoy.setData('pierce', true);
      buoy.setData('resonant', resonant);
      this.bolts.add(buoy);
      buoy.setVelocity(f.x * 140, f.y * 140);
      this.time.delayedCall(1400, () => buoy.destroy());
      this.clock.cue('tavian-buoy-roll', 0.8, [110, 0.25, 'triangle', 0.2, 80]);
    }
  }

  private slideDamage(): void {
    const power = this.hero.getData('slidePower') as number;
    const resonant = this.hero.getData('slideResonant') as boolean;
    this.targets().forEach((t) => {
      if (this.slideHit.has(t)) return;
      if (Phaser.Math.Distance.Between(t.x, t.y, this.hero.x, this.hero.y) < 22) {
        this.slideHit.add(t);
        this.hitTarget(t, power, { resonant, knock: 120, weight: 'heavy' });
      }
    });
  }

  private doEncore(): void {
    this.encore = 0;
    const x = this.hero.x;
    const y = this.hero.y;
    this.members.forEach((m, i) => {
      const a = (i / 4) * Math.PI * 2;
      const gy = y + Math.sin(a) * 20 * FLOOR_SQUASH;
      const ghost = this.add.image(x + Math.cos(a) * 20, gy, m.def.id, 0).setOrigin(0.5, 1).setDepth(gy);
      this.tweens.add({ targets: ghost, alpha: 0, scale: 2, duration: 900, onComplete: () => ghost.destroy() });
    });
    this.damageArea(x, y, 170, 60 * (0.8 + this.cohesion / 250), { resonant: true, stun: 1500, knock: 160 });
    this.flashCircle(x, y, 170, 0xf4ecff);
    this.cameras.main.flash(250, 255, 240, 200);
    this.feel.hitstop(FEEL.hitstop.encore);
    this.feel.shake('phase');
    this.feel.ring(x, y, 170, 0xf4ecff, 500);
    rumble(this, 350, 1, 1);
    this.toast('ENCORE!');
    this.voice.bark(this.barkFor(this.current.def.id, 'EN'), true);
    if (this.clock.hasSample('encore')) this.clock.cue('encore', 0.9);
    else [294, 349, 440, 587].forEach((f, i) => this.time.delayedCall(i * 60, () => this.clock.sfx(f, 0.8, 'sawtooth', 0.09)));
  }

  private trySwap(index: number, time: number): void {
    if (index === this.active || time < this.swapReadyAt) return;
    if (this.members[index].hp <= 0) {
      this.toast(`${this.members[index].def.name} is down.`);
      return;
    }
    const outgoing = this.current.def.id;
    const resonant = this.judge();
    this.active = index;
    this.swapReadyAt = time + 400;
    this.clock.cue('swap', 0.8, [700, 0.06, 'square', 0.06, 900]);
    const inCombat = this.stage === 'boss' || this.enemies.countActive() > 0;
    if (resonant) this.voice.bark(this.barkFor(outgoing, 'HO'));
    else if (inCombat) this.voice.bark(this.barkFor(this.current.def.id, 'SW'));
    if (!resonant) return;
    // Handoff: the outgoing member leaves something behind.
    const boost = 0.7 + this.cohesion / 100;
    const x = this.hero.x;
    const y = this.hero.y;
    if (outgoing === 'zorath') {
      this.damageArea(x, y, 30, 15 * boost, { resonant: true });
      this.flashCircle(x, y, 30, 0xff8a3d);
    } else if (outgoing === 'liora') {
      this.zones.push({ kind: 'heal', x, y, r: 26, beatsLeft: 3, resonant: true });
    } else if (outgoing === 'erynn') {
      this.shieldUntil = time + 900 * boost;
    } else {
      this.damageArea(x, y, 40, 6 * boost, { resonant: true, stun: 800, knock: 120 });
      this.flashCircle(x, y, 40, 0x8b6cf0);
    }
    this.floatText(x, y - 62, 'HANDOFF', '#6ff2d6');
  }

  private nextAlive(step: 1 | -1): number {
    for (let i = 1; i <= 4; i++) {
      const idx = (this.active + step * i + 4) % 4;
      if (this.members[idx].hp > 0) return idx;
    }
    return this.active;
  }

  private regenBench(delta: number): void {
    this.members.forEach((m, i) => {
      if (i !== this.active && m.hp > 0) m.hp = Math.min(m.def.maxHp, m.hp + (2 * delta) / 1000);
    });
  }

  private healActive(amount: number): void {
    const m = this.current;
    m.hp = Math.min(m.def.maxHp, m.hp + amount);
    this.floatText(this.hero.x, this.hero.y - 54, `+${Math.round(amount)}`, '#6ff2d6');
  }

  // ---------------------------------------------------------------- damage

  private targets(): (Enemy | Vell)[] {
    const list: (Enemy | Vell)[] = this.enemies.getChildren() as Enemy[];
    return this.boss ? [...list, this.boss] : list;
  }

  private damageArea(x: number, y: number, r: number, dmg: number, opts: HitOpts): void {
    this.targets().forEach((t) => {
      const big = t instanceof Vell;
      if (groundDist(x, y, t.x, big ? t.y - 12 : t.y) <= r + (big ? 26 : 8)) this.hitTarget(t, dmg, opts, new Phaser.Math.Vector2(x, y));
    });
  }

  /** Hitstop, shake and kick for one landed hit, scaled by weight and timing. */
  private impact(opts: HitOpts, dir: Phaser.Math.Vector2): void {
    if (opts.tick) return;
    const weight = opts.weight ?? 'light';
    this.feel.hitstop(FEEL.hitstop[weight] + (opts.resonant ? FEEL.hitstop.resonantBonus : 0));
    this.feel.shake(opts.resonant && weight === 'light' ? 'resonant' : weight);
    this.feel.kick(dir, weight);
  }

  private hitTarget(t: Enemy | Vell, dmg: number, opts: HitOpts, from?: Phaser.Math.Vector2): void {
    const src = from ?? new Phaser.Math.Vector2(this.hero.x, this.hero.y);
    const dir = new Phaser.Math.Vector2(t.x - src.x, t.y - src.y);
    if (dir.lengthSq() < 0.01) dir.copy(this.facing);
    dir.normalize();
    if (t instanceof Vell) {
      this.hitVell(t, dmg, opts, dir);
      return;
    }
    let amount = dmg;
    const blocked = !opts.resonant && t.isGuarding(src);
    if (blocked) {
      amount *= 0.25;
      this.floatText(t.x, t.y - 48, 'BLOCK', '#9a86c4');
      this.feel.sparks(t.x - dir.x * 6, t.y - 14, 4, 0x9a86c4, dir.clone().negate());
      this.clock.sfx(1200, 0.05, 'square', 0.05, 900);
    }
    t.hp -= amount;
    t.flash(opts.tick ? 0 : 40);
    if (!opts.tick) {
      this.feel.squash(t, opts.weight === 'heavy' ? 0.3 : 0.2);
      if (!blocked) this.feel.sparks(t.x, t.y - 12, opts.resonant ? FEEL.sparks.resonant : FEEL.sparks.normal, opts.resonant ? 0xf2c14e : 0xf4ecff, dir);
      if (opts.resonant && t.interrupt()) this.floatText(t.x, t.y - 56, 'INTERRUPT', '#f2c14e');
    }
    this.feel.number(t.x, t.y - 34, amount, opts.resonant, blocked);
    if (opts.stun) {
      if (t.kind === 'hushguard' && !t.stunned && t.hp > amount) {
        this.voice.bark(this.current.def.id === 'tavian' && Math.random() < 0.6 ? 'TA-ST' : 'HG-ST');
      }
      t.stunUntil = this.time.now + opts.stun;
    }
    if (opts.knock) t.knock(dir.clone().scale(opts.knock * FEEL.knockScale * (blocked ? 0.4 : 1)));
    this.impact(opts, dir);
    if (t.hp <= 0) this.killEnemy(t);
  }

  private hitVell(v: Vell, dmg: number, opts: HitOpts, dir: Phaser.Math.Vector2): void {
    if (v.transitioning) return;
    if (v.shield > 0) {
      if (opts.tick) return;
      if (opts.resonant) {
        // The shield holds, but a hit on the beat gets under her skin: she leaves the bell to chase.
        this.feel.sparks(v.x, v.y - 50, 10, 0x9fe8ff, dir);
        this.feel.ring(v.x, v.y - 8, 40, 0x9fe8ff, 240);
        this.feel.shake('resonant');
        this.clock.cue('shield-crack', 0.5, [2000, 0.15, 'square', 0.06, 900]);
        const fresh = !v.lured;
        v.luredUntil = v.step + LURE_BEATS;
        if (fresh) {
          this.floatText(v.x, v.y - 104, 'DRAWN OFF', '#f2c14e');
          this.voice.bark('RB-35', true);
          if (!this.bellHintShown) {
            this.bellHintShown = true;
            this.toast('She is off the bell. Get it in the open and shoot it!');
          }
        }
      } else {
        this.floatText(v.x, v.y - 104, 'Only Resonant hits draw her off', '#9fe8ff');
        this.feel.sparks(v.x - dir.x * 20, v.y - 40, 3, 0x9fe8ff, dir.clone().negate());
        this.clock.sfx(1600, 0.04, 'sine', 0.04);
      }
      return;
    }
    const amount = dmg * (v.exposed ? 1.5 : 1);
    const changed = v.applyDamage(amount);
    v.flash(opts.tick ? FEEL.flash : FEEL.flash + 40);
    this.feel.number(v.x, v.y - 100, amount, opts.resonant || v.exposed);
    if (!opts.tick) {
      this.feel.sparks(v.x - dir.x * 14, v.y - 40, opts.resonant ? FEEL.sparks.resonant : FEEL.sparks.normal, opts.resonant ? 0xf2c14e : 0xf4ecff, dir);
      this.impact({ ...opts, weight: opts.weight ?? 'light' }, dir);
    }
    if (changed) this.vellPhaseChange(v, changed);
    else if (v.hp <= 0) this.winBoss();
  }

  private killEnemy(e: Enemy): void {
    const x = e.x;
    const y = e.y;
    this.flashCircle(x, y, 10, 0xcfeefc);
    this.feel.shards(x, y, FEEL.sparks.kill);
    this.feel.hitstop(FEEL.hitstop.kill);
    this.clock.cue('enemy-shatter', 0.8, [1500, 0.12, 'square', 0.06, 3000]);
    const kind = e.kind;
    const group = e.arenaId;
    e.destroy();
    const left = this.enemies.getChildren().filter((c) => (c as Enemy).arenaId === group && (c as Enemy).kind !== 'wisp').length;
    if (left === 0 && kind !== 'wisp') {
      this.voice.bark(this.barkFor(this.current.def.id, 'KI'));
      if (group === null && this.villagePatrolSeen && this.stage === 'explore') this.voice.say(['VL-24', 'VL-25']);
    } else if (kind === 'hushguard' && Math.random() < 0.4) this.voice.bark('HG-DN');
    else if (kind === 'archer' && Math.random() < 0.4) this.voice.bark('HA-DN');
    this.checkArenaClears();
  }

  hitPlayer(damage: number, from: Phaser.Math.Vector2): void {
    const now = this.time.now;
    if (now < this.invulnUntil || this.stage === 'gameover' || this.stage === 'victory') return;
    if (now < this.shieldUntil) {
      this.floatText(this.hero.x, this.hero.y - 54, 'SHIELD', '#3fc1c9');
      return;
    }
    const m = this.current;
    const before = m.hp;
    m.hp -= damage;
    if (m.hp > 0 && before >= m.def.maxHp * 0.25 && m.hp < m.def.maxHp * 0.25) this.voice.bark(this.barkFor(m.def.id, 'LO'), true);
    else if (m.hp > 0 && damage >= 10) this.voice.bark(this.barkFor(m.def.id, 'HU'), true);
    this.hurtFlashUntil = now + 120;
    this.hurtPoseUntil = now + HURT_POSE_MS;
    this.invulnUntil = now + 300;
    const k = new Phaser.Math.Vector2(this.hero.x - from.x, this.hero.y - from.y).normalize().scale(120);
    (this.hero.body as Phaser.Physics.Arcade.Body).setVelocity(k.x, k.y);
    this.dashUntil = now + 90;
    this.feel.hitstop(FEEL.hitstop.playerHurt);
    this.feel.shake('hurt');
    this.feel.sparks(this.hero.x, this.hero.y - 20, 6, 0xff4b3e, k.clone().normalize());
    this.feel.number(this.hero.x, this.hero.y - 52, damage, false);
    this.buffered = null;
    rumble(this, 120, 0.7, 0.3);
    this.clock.cue('player-hurt', 0.8, [160, 0.12, 'sawtooth', 0.12, 80]);
    if (m.hp <= 0) {
      m.hp = 0;
      this.toast(`${m.def.name} goes silent.`);
      this.voice.bark(this.barkFor(m.def.id, 'DN'), true);
      const next = this.nextAlive(1);
      if (next === this.active) this.loseRun();
      else this.active = next;
    }
  }

  private loseRun(): void {
    this.stage = 'gameover';
    // Back to the island's tempo, so Glass Silence can play even if Vell's voice had it lurching.
    this.clock.setBpm(FERNMOUTH_BPM);
    this.tempoWarn = null;
    this.swapReadyAt = this.time.now + 1200;
    this.registry.set('retry', true);
    this.time.delayedCall(1200, () => this.voice.say(['SY-01']));
  }

  drainEncore(amount: number): void {
    this.encore = Math.max(0, this.encore - amount);
  }

  player(): Phaser.Math.Vector2 {
    return new Phaser.Math.Vector2(this.hero.x, this.hero.y);
  }

  sfx(freq: number, duration?: number, type?: OscillatorType, gain?: number, slideTo?: number): void {
    this.clock.sfx(freq, duration, type, gain, slideTo);
  }

  cue(key: SfxKey, gain?: number, fallback?: [number, number?, OscillatorType?, number?, number?]): void {
    this.clock.cue(key, gain, fallback);
  }

  fireBolt(x: number, y: number, dir: Phaser.Math.Vector2, speed: number, damage: number, owner: 'enemy' | 'player' = 'enemy', resonant = false): void {
    const b = this.physics.add.image(x, y, owner === 'enemy' ? 'bolt-enemy' : 'bolt-player').setDepth(9);
    b.setData('owner', owner);
    b.setData('damage', damage);
    b.setData('resonant', resonant);
    if (resonant) b.setScale(1.5).setTint(0xf2c14e);
    this.bolts.add(b);
    // Aim assist on the open Rootbell: a shot within about 25 degrees of it bends onto it,
    // so a keyboard's eight directions can still find a target the size of a bell.
    if (owner === 'player' && this.bellOpen()) {
      const bell = this.bellPoint();
      const to = new Phaser.Math.Vector2(bell.x - x, bell.y - y);
      if (to.length() < 300 && Math.abs(Phaser.Math.Angle.Wrap(to.angle() - dir.angle())) < 0.45) dir = to.normalize();
    }
    b.setVelocity(dir.x * speed, dir.y * speed);
    this.time.delayedCall(3000, () => b.destroy());
  }

  private onBoltHitsPlayer(b: Phaser.Physics.Arcade.Image): void {
    if (b.getData('owner') !== 'enemy') return;
    if (this.time.now < this.shieldUntil) {
      // Erynn's shield sends quiet bolts back as music.
      const body = b.body as Phaser.Physics.Arcade.Body;
      b.setVelocity(-body.velocity.x * 1.6, -body.velocity.y * 1.6);
      b.setData('owner', 'player');
      b.setData('damage', 15);
      b.setTexture('bolt-player');
      this.floatText(b.x, b.y - 8, 'REFLECT', '#3fc1c9');
      if (this.current.def.id === 'erynn') this.voice.bark('ER-RF');
      this.clock.cue('liora-note-bolt', 0.7, [1318, 0.1, 'square', 0.07], 1.5);
      return;
    }
    this.hitPlayer(b.getData('damage') as number, new Phaser.Math.Vector2(b.x, b.y));
    b.destroy();
  }

  private onBoltHitsEnemy(b: Phaser.Physics.Arcade.Image, e: Enemy): void {
    if (b.getData('owner') !== 'player' || !e.active) return;
    const hitSet = (b.getData('hit') as Set<Enemy> | undefined) ?? new Set<Enemy>();
    if (hitSet.has(e)) return;
    hitSet.add(e);
    b.setData('hit', hitSet);
    this.hitTarget(e, b.getData('damage') as number, { resonant: !!b.getData('resonant'), knock: 80 }, new Phaser.Math.Vector2(b.x, b.y - 12));
    if (!b.getData('pierce')) b.destroy();
  }

  // ---------------------------------------------------------------- world

  private spawnEnemy(kind: EnemyKind, tx: number, ty: number, arenaId: string | null): Enemy {
    const e = new Enemy(this, px(tx), px(ty), kind);
    e.arenaId = arenaId;
    this.enemies.add(e);
    return e;
  }

  private playerTile(): { x: number; y: number } {
    return { x: Math.floor(this.hero.x / TILE), y: Math.floor(this.hero.y / TILE) };
  }

  private checkTriggers(): void {
    const { x, y } = this.playerTile();
    this.arenas.forEach((a) => {
      if (!a.triggered && inRect(a.def.rect, x, y)) {
        a.triggered = true;
        a.def.spawns.forEach((s) => this.spawnEnemy(s.kind, s.x, s.y, a.def.id));
        const line = { north: 'FM-01', south: 'FM-02', east: 'FM-03' }[a.def.id];
        if (line) this.voice.say([line]);
        else this.toast(`${a.def.name}: the Hushguard hold a glassed frog choir.`);
      }
    });

    const allFree = this.arenas.every((a) => a.cleared);
    if (allFree && !this.campfireDone) {
      const d = Phaser.Math.Distance.Between(this.hero.x, this.hero.y, px(this.layout.campfire.x), px(this.layout.campfire.y));
      if (d < 28) {
        this.stage = 'campfire';
        this.campfireReady = false;
        this.voice.say(['CF-01', 'CF-02', 'CF-03', 'CF-04', 'CF-05', 'CF-06', 'CF-07', 'CF-08', 'CF-09', 'CF-10', 'CF-11', 'CF-12', 'CF-13'],
          () => { this.campfireReady = true; });
      }
    }

    if (this.stage === 'explore' && this.campfireDone && inRect(this.layout.bossArena, x, y) && !this.boss) {
      this.startBoss();
    }
  }

  private chooseCampfire(choice: 'charge' | 'sneak'): void {
    this.campfireDone = true;
    this.stage = 'explore';
    if (choice === 'charge') {
      this.cohesion = 40;
      this.encore = 100;
      this.registry.set('bossIntro', 'charge');
      this.voice.say(['CF-20', 'CF-21', 'CF-22', 'CF-23']);
      this.toast('You back Zorath. The band is fired up: Encore is ready. (Cohesion down)');
    } else {
      this.cohesion = 65;
      this.registry.set('bossIntro', 'sneak');
      this.voice.say(['CF-30', 'CF-31', 'CF-32', 'CF-33']);
      this.toast('You back Erynn. The band moves as one. (Cohesion up)');
    }
    this.registry.set('cohesion', this.cohesion);
    this.openGate();
  }

  private checkArenaClears(): void {
    this.arenas.forEach((a) => {
      if (!a.triggered || a.cleared) return;
      const left = this.enemies.getChildren().filter((c) => (c as Enemy).arenaId === a.def.id).length;
      if (left === 0) this.freeChoir(a, false);
    });
  }

  private freeChoir(a: ArenaState, silent: boolean): void {
    a.cleared = true;
    const m = this.members.find((mm) => mm.def.id === a.def.unlocks)!;
    if (silent) {
      a.shade.setAlpha(0);
      a.props.forEach((o) => o.clearTint());
      m.ability2Unlocked = true;
      a.choir.singNow();
      return;
    }
    // The glass cracks on the beat and shatters (src/world/FrogChoir.ts); the band reacts as the frogs sing.
    a.choir.wake(() => {
      this.tweens.add({ targets: a.shade, alpha: 0, duration: 900, ease: 'Quad.easeOut' });
      a.props.forEach((o) => o.clearTint());
      m.ability2Unlocked = true;
      const lines: Record<string, string[]> = { liora: ['FM-10', 'FM-11'], erynn: ['FM-20', 'FM-21'], tavian: ['FM-30', 'FM-31'] };
      this.voice.say(lines[m.def.id] ?? []);
      if (this.arenas.every((s) => s.cleared)) this.voice.say(['FM-40']);
    });
  }

  private openGate(): void {
    const g = this.layout.gate;
    this.paintTiles(g, T.WALK);
    this.gateArt.setFrame(1);
  }

  private paintTiles(r: Rect, tile: number): void {
    for (let y = r.y; y < r.y + r.h; y++) {
      for (let x = r.x; x < r.x + r.w; x++) {
        this.layout.grid[y][x] = tile;
        this.map.putTileAt(tile, x, y);
      }
    }
    this.ground.setCollision(SOLID_TILES);
  }

  // ---------------------------------------------------------------- boss

  private startBoss(): void {
    this.stage = 'boss';
    this.registry.set('checkpoint', 'boss');
    this.paintTiles(this.layout.gate, T.GATE);
    this.boss = new Vell(this, px(this.layout.bossSpawn.x), px(this.layout.bossSpawn.y));
    this.boss.guard = new Phaser.Math.Vector2(px(this.layout.bell.x), px(this.layout.bell.y + 5));
    this.physics.add.collider(this.boss, this.ground);
    this.physics.add.overlap(this.bolts, this.boss, (b) => {
      const bolt = b as Phaser.Physics.Arcade.Image;
      if (bolt.getData('owner') !== 'player' || !this.boss) return;
      // Drawn off the bell she has eyes only for whoever lured her: shots fly past her shield to the bell.
      if (this.bellOpen()) return;
      this.hitTarget(this.boss, bolt.getData('damage') as number, { resonant: !!bolt.getData('resonant') }, new Phaser.Math.Vector2(bolt.x, bolt.y));
      bolt.destroy();
    });
    if (this.bossShade) this.tweens.add({ targets: this.bossShade, alpha: 0.15, duration: 1200 });
    this.gateArt.setFrame(0);
    this.voice.say(this.registry.get('bossIntro') === 'sneak'
      ? ['RB-10', 'RB-11', 'RB-12', 'RB-13', 'RB-14'] : ['RB-01', 'RB-02', 'RB-03', 'RB-04', 'RB-05']);
    this.toast('Her moves land on the beat. Watch the glint, then move.');
    this.nextBossBarkAt = this.time.now + 20000;
    if (this.registry.get('bossIntro') === 'charge') {
      this.spawnEnemy('hushguard', this.layout.bossSpawn.x - 4, this.layout.bossSpawn.y - 3, null);
      this.spawnEnemy('hushguard', this.layout.bossSpawn.x - 4, this.layout.bossSpawn.y + 3, null);
    }
  }

  /**
   * Cantor Vell fights to the beat: whatever was telegraphed last beat lands
   * now, then the next step of her pattern shows its telegraph.
   */
  private bossOnBeat(index: number): void {
    const boss = this.boss!;
    if (boss.transitioning) return;

    // Phase 2: the shield comes back two bars after it breaks.
    if (boss.phase === 2 && boss.shield === 0 && boss.shieldBackAt >= 0 && boss.step >= boss.shieldBackAt && !boss.stunned) {
      boss.shield = boss.maxShield;
      boss.shieldBackAt = -1;
      this.feel.ring(boss.x, boss.y - 8, 60, 0x9fe8ff, 400);
      this.clock.sfx(1318, 0.5, 'sine', 0.08, 1760);
      this.toast('She sings the shield back up.');
    }

    // Boss barks every 6 to 10 seconds, picked from the phase's pool.
    if (this.time.now > this.nextBossBarkAt && !boss.transitioning) {
      const pool = boss.phase === 1 ? ['RB-20', 'RB-21', 'RB-22', 'RB-23', 'RB-24']
        : boss.phase === 3 ? ['RB-42', 'RB-45', 'RB-46'] : null;
      if (pool && this.voice.bark(pool)) this.nextBossBarkAt = this.time.now + Phaser.Math.Between(6000, 10000);
    }

    // Phase 3: the tempo lurches every two bars, announced a bar ahead. The
    // change is booked on the clock for the next two-bar line, where the music
    // swaps to its Rush or Drag version on the same beat.
    if (boss.phase === 3) {
      const inBlock = ((index % 8) + 8) % 8;
      if (inBlock === 4 && this.tempoWarn === null && boss.step >= 4) {
        this.tempoWarn = this.clock.tempo === 108 ? 84 : 108;
        this.clock.setBpmAt(index + 4, this.tempoWarn);
        this.voice.bark(this.tempoWarn > FERNMOUTH_BPM ? 'RB-43' : 'RB-44', true);
        this.toast(this.tempoWarn > FERNMOUTH_BPM ? 'Her voice is about to rush...' : 'Her voice is about to drag...');
      } else if (inBlock === 0 && this.tempoWarn !== null) {
        this.floatText(boss.x, boss.y - 110, `${this.tempoWarn} BPM`, this.tempoWarn > FERNMOUTH_BPM ? '#ff4b3e' : '#9fe8ff');
        this.tempoWarn = null;
      }
    }

    if (boss.stunned) {
      this.prepared = [];
      return;
    }
    if (boss.phase === 2) this.positionGuard(boss);
    this.prepared.forEach((p) => this.runVellMove(p));
    this.prepared = boss.take().map((move) => this.telegraphVellMove(move));
  }

  private telegraphVellMove(move: VellMove): PreparedMove {
    const boss = this.boss!;
    const origin = new Phaser.Math.Vector2(boss.x, boss.y);
    const aim = new Phaser.Math.Vector2(this.hero.x - boss.x, this.hero.y - boss.y).normalize();
    const beatMs = this.clock.interval * 1000;
    const warnLine = (angle: number, len: number) => {
      const l = this.add.line(0, 0, origin.x, origin.y - 30, origin.x + Math.cos(angle) * len, origin.y - 30 + Math.sin(angle) * len, 0xff4b3e, 0.55)
        .setOrigin(0, 0).setLineWidth(1).setDepth(6);
      this.tweens.add({ targets: l, alpha: 0.1, duration: beatMs, onComplete: () => l.destroy() });
    };
    switch (move.kind) {
      case 'ring': {
        const warn = this.add.ellipse(origin.x, origin.y, move.r * TILE * 2, move.r * TILE * 2, 0x9fe8ff, 0)
          .setStrokeStyle(2, 0x9fe8ff, 0.8).setDepth(6);
        this.tweens.add({ targets: warn, alpha: 0.15, duration: beatMs, onComplete: () => warn.destroy() });
        this.clock.sfx(1760, 0.3, 'sine', 0.03);
        break;
      }
      case 'fan': {
        const base = Math.atan2(aim.y, aim.x);
        for (let i = 0; i < move.count; i++) warnLine(base + (i - (move.count - 1) / 2) * move.spread, 70);
        this.clock.sfx(1175, 0.12, 'triangle', 0.04, 1568);
        break;
      }
      case 'spiral': {
        this.spiralTurn += Math.PI / move.count;
        this.feel.ring(origin.x, origin.y - 30, 18, 0xff4b3e, beatMs);
        this.clock.sfx(880, 0.2, 'triangle', 0.04, 1760);
        break;
      }
      case 'cross': {
        [0, Math.PI / 2, Math.PI, -Math.PI / 2].forEach((a) => warnLine(a, 220));
        this.clock.sfx(1568, 0.3, 'sine', 0.04);
        break;
      }
      case 'glide':
      case 'call':
        break;
    }
    if (move.kind !== 'glide') boss.flash(60);
    return { move, origin, aim };
  }

  private runVellMove(p: PreparedMove): void {
    const boss = this.boss!;
    const { move, origin, aim } = p;
    const shatterAt = this.clock.beatIndex + VELL_GLASS_BEATS[boss.phase];
    const bolt = (angle: number, speed: number) =>
      this.fireBolt(origin.x, origin.y, new Phaser.Math.Vector2(Math.cos(angle), Math.sin(angle)), speed, 12);
    switch (move.kind) {
      case 'ring':
        this.glassRing(origin.x, origin.y, move.r, shatterAt);
        this.clock.cue('glass-freeze', 0.8, [1760, 0.5, 'sine', 0.05]);
        break;
      case 'fan': {
        const base = Math.atan2(aim.y, aim.x);
        for (let i = 0; i < move.count; i++) bolt(base + (i - (move.count - 1) / 2) * move.spread, move.speed);
        this.clock.sfx(1568, 0.1, 'square', 0.05, 784);
        break;
      }
      case 'spiral':
        for (let i = 0; i < move.count; i++) bolt(this.spiralTurn + (i / move.count) * Math.PI * 2, move.speed);
        this.clock.sfx(1318, 0.15, 'square', 0.05, 659);
        break;
      case 'cross':
        this.glassCross(origin.x, origin.y, shatterAt);
        this.clock.sfx(2093, 0.4, 'sine', 0.05, 1046);
        break;
      case 'glide': {
        if (boss.phase === 2) break; // her post is the bell, and the lure moves her
        const arena = this.layout.bossArena;
        const left = (arena.x + 4) * TILE;
        const right = (arena.x + arena.w - 4) * TILE;
        const cx = (arena.x + arena.w / 2) * TILE;
        const to = move.to === 'left' ? new Phaser.Math.Vector2(left, boss.home.y)
          : move.to === 'right' ? new Phaser.Math.Vector2(right, boss.home.y)
            : move.to === 'center' ? boss.home.clone()
              : new Phaser.Math.Vector2(Phaser.Math.Clamp(this.hero.x, left, right), boss.home.y);
        to.x = Phaser.Math.Clamp(to.x, left, right);
        boss.anchor.copy(to);
        if (Math.abs(to.x - cx) < 1) boss.anchor.copy(boss.home);
        break;
      }
      case 'call': {
        const guards = this.enemies.getChildren().length;
        if (guards < 3 && boss.shield > 0) {
          const bt = { x: Math.floor(boss.x / TILE), y: Math.floor(boss.y / TILE) };
          [this.spawnEnemy('hushguard', bt.x - 3, bt.y + 2, null), this.spawnEnemy('archer', bt.x + 3, bt.y - 1, null)]
            .forEach((e) => this.feel.ring(e.x, e.y, 14, 0x9a86c4, 300));
          this.clock.sfx(220, 0.3, 'triangle', 0.08, 440);
        }
        break;
      }
    }
  }

  /** Phase change: a held beat, the arena clears, and she resets for a bar. */
  private vellPhaseChange(v: Vell, phase: 2 | 3): void {
    v.transitionUntil = this.time.now + this.clock.interval * 1000 * 4;
    v.anchor.copy(v.home);
    this.prepared = [];
    this.feel.hitstop(FEEL.hitstop.phase);
    this.feel.shake('phase');
    this.cameras.main.flash(300, 207, 238, 252);
    this.feel.ring(v.x, v.y, 200, 0xcfeefc, 600);
    this.bolts.getChildren().slice().forEach((c) => {
      const b = c as Phaser.Physics.Arcade.Image;
      if (b.getData('owner') === 'enemy') { this.feel.sparks(b.x, b.y, 3, 0xcfeefc); b.destroy(); }
    });
    this.shatterAllGlass();
    [880, 659, 440].forEach((f, i) => this.time.delayedCall(i * 120, () => this.clock.sfx(f, 0.5, 'sawtooth', 0.06, f * 0.98)));
    if (phase === 2) {
      // Phase 3's Rush and Drag versions decode while she holds the shield up.
      this.clock.music.preload('cantor-vell-rush');
      this.clock.music.preload('cantor-vell-drag');
      // She falls back to guard the Rootbell.
      if (v.guard) v.anchor.copy(v.guard);
      this.voice.say(['RB-30', 'RB-37']);
      this.toast('She is guarding the Rootbell. Draw her off with a Resonant hit, then shoot the bell.');
    }
    else {
      // Her summoned guards were glass made by her voice; it cracks, so do they.
      this.enemies.getChildren().slice().forEach((c) => { const e = c as Enemy; this.feel.shards(e.x, e.y, 8); e.destroy(); });
      this.voice.say(['RB-40', 'RB-41']);
      this.nextBossBarkAt = this.time.now + 12000;
      this.tempoWarn = null;
    }
  }

  /**
   * Phase 2, once a beat: while drawn off she lunges toward whoever lured her,
   * stopping a little short; otherwise, with her shield up, she goes home to the bell.
   */
  private positionGuard(v: Vell): void {
    if (!v.guard) return;
    if (v.lured) {
      const arena = this.layout.bossArena;
      const toward = new Phaser.Math.Vector2(v.x - this.hero.x, v.y - this.hero.y);
      if (toward.lengthSq() < 0.01) toward.set(0, -1);
      toward.normalize().scale(LURE_STANDOFF);
      v.anchor.set(
        Phaser.Math.Clamp(this.hero.x + toward.x, (arena.x + 3) * TILE, (arena.x + arena.w - 3) * TILE),
        Phaser.Math.Clamp(this.hero.y + toward.y, (arena.y + 6) * TILE, (arena.y + arena.h - 3) * TILE),
      );
    } else if (v.shield > 0) {
      if (v.luredUntil >= 0 && v.anchor.distance(v.guard) > 1) {
        v.luredUntil = -1;
        this.floatText(v.x, v.y - 104, 'BACK TO THE BELL', '#9fe8ff');
      }
      v.anchor.copy(v.guard);
    }
  }

  /** The bell is open to a shot when she is drawn off and far enough from her post. */
  private bellOpen(): boolean {
    const v = this.boss;
    return !!v && v.phase === 2 && v.shield > 0 && !v.transitioning && v.lured && !!v.guard
      && Phaser.Math.Distance.Between(v.x, v.y, v.guard.x, v.guard.y) > BELL_OPEN_DIST;
  }

  /** Centre of the bronze bell inside the root cage, from the painted prop. */
  private bellPoint(): Phaser.Math.Vector2 {
    return new Phaser.Math.Vector2(px(this.layout.bell.x), px(this.layout.bell.y) - 8);
  }

  /** Phase 2: player shots that reach the Rootbell either ring it or bounce off her note. */
  private checkBellShots(): void {
    const v = this.boss;
    if (!v || v.phase !== 2 || v.shield === 0 || v.transitioning) return;
    const bell = this.bellPoint();
    this.bolts.getChildren().slice().forEach((c) => {
      const b = c as Phaser.Physics.Arcade.Image;
      if (!b.active || b.getData('owner') !== 'player') return;
      if (Math.abs(b.x - bell.x) > 18 || Math.abs(b.y - bell.y) > 20) return;
      if (this.bellOpen()) {
        b.destroy();
        this.ringBell(v);
      } else if (!b.getData('pierce')) {
        b.destroy();
        this.floatText(bell.x, bell.y - 30, 'SHE COVERS IT', '#9fe8ff');
        this.feel.sparks(bell.x, bell.y, 4, 0x9fe8ff);
        this.clock.sfx(1760, 0.08, 'sine', 0.04, 1318);
      }
    });
  }

  /**
   * Phase 2: ease the camera up so the Rootbell stays on screen while the band
   * is down-field luring her; it eases back once the shield is gone.
   */
  private frameBell(): void {
    const cam = this.cameras.main;
    const v = this.boss;
    const want = v && v.phase === 2 && v.shield > 0 && this.stage === 'boss'
      ? Phaser.Math.Clamp(this.hero.y - this.bellPoint().y - 110, 0, 90) : 0;
    const now = cam.followOffset.y;
    if (Math.abs(want - now) > 0.5) cam.setFollowOffset(0, now + (want - now) * 0.06);
  }

  /** The bell remembers its own chord for a moment: it rings against her note and her shield shatters. */
  private ringBell(v: Vell): void {
    const bell = this.bellPoint();
    this.bell.setFrame(1);
    this.time.delayedCall(this.clock.interval * 1000 * 2, () => { if (this.stage === 'boss') this.bell.setFrame(0); });
    this.floatText(bell.x, bell.y - 44, 'THE BELL RINGS', '#f2c14e');
    this.flashCircle(bell.x, bell.y, 30, 0xf2c14e);
    this.feel.ring(bell.x, bell.y, 120, 0xf2c14e, 700);
    this.feel.ring(bell.x, bell.y, 60, 0xffe2a0, 400);
    this.feel.sparks(bell.x, bell.y, 16, 0xf2c14e);
    this.cameras.main.flash(200, 242, 193, 78);
    // A D minor chord, struck: low bronze under it, then the chord, then a shimmer.
    this.clock.sfx(73, 1.6, 'sine', 0.3, 72);
    [147, 294, 349, 440, 587].forEach((f, i) => this.time.delayedCall(i * 25, () => this.clock.sfx(f, 1.4, 'triangle', 0.09)));
    this.time.delayedCall(180, () => this.clock.sfx(1175, 0.9, 'sine', 0.04, 1180));
    this.breakShield(v, new Phaser.Math.Vector2(v.x - bell.x, v.y - bell.y).normalize());
  }

  /** Shield breaks: she is exposed for a bar, and sings it back two bars later. */
  private breakShield(v: Vell, dir: Phaser.Math.Vector2): void {
    v.shield = 0;
    v.luredUntil = -1;
    this.floatText(v.x, v.y - 104, 'SHIELD BROKEN', '#9fe8ff');
    this.feel.hitstop(FEEL.hitstop.shieldBreak);
    this.feel.shake('phase');
    this.feel.shards(v.x, v.y - 30, 18, 0x9fe8ff);
    this.feel.sparks(v.x, v.y - 50, 10, 0x9fe8ff, dir);
    [2637, 1975, 1318].forEach((f, i) => this.time.delayedCall(i * 50, () => this.clock.sfx(f, 0.25, 'square', 0.07, f / 3)));
    v.stunUntil = this.time.now + this.clock.interval * 1000 * 4;
    v.shieldBackAt = v.step + 12;
    this.prepared = [];
    this.voice.bark('RB-36', true);
    this.toast('Exposed! Every hit lands harder for one bar.');
  }

  private bossContact(): void {
    const b = this.boss!;
    if (b.stunned || b.transitioning) return;
    if (Math.abs(this.hero.x - b.x) < 20 && Math.abs(this.hero.y - b.y) < 10) {
      this.hitPlayer(8, new Phaser.Math.Vector2(b.x, b.y - 4));
    }
  }

  /** A ring of glass on the floor, `r` tiles out from the boss. */
  private glassRing(cx: number, cy: number, r: number, shatterAt: number): void {
    const ctx = Math.floor(cx / TILE);
    const cty = Math.floor(cy / TILE);
    for (let y = cty - r - 1; y <= cty + r + 1; y++) {
      for (let x = ctx - r - 1; x <= ctx + r + 1; x++) {
        if (Math.abs(Math.hypot(x - ctx, y - cty) - r) <= 0.8) this.glassTile(x, y, shatterAt);
      }
    }
  }

  /** A plus sign of glass through the boss, one tile wide. */
  private glassCross(cx: number, cy: number, shatterAt: number): void {
    const ctx = Math.floor(cx / TILE);
    const cty = Math.floor(cy / TILE);
    for (let d = 2; d < 30; d++) {
      this.glassTile(ctx + d, cty, shatterAt);
      this.glassTile(ctx - d, cty, shatterAt);
      this.glassTile(ctx, cty + d, shatterAt);
      this.glassTile(ctx, cty - d, shatterAt);
    }
  }

  private glassTile(x: number, y: number, shatterAt: number): void {
    if (!inRect(this.layout.bossArena, x, y)) return;
    const base = this.layout.grid[y][x];
    if (base !== T.MUD && base !== T.FERN) return;
    this.map.putTileAt(this.painted ? 8 + Phaser.Math.Between(0, 5) : T.GLASS, x, y);
    this.glass.set(`${x},${y}`, shatterAt);
  }

  private shatterAllGlass(): void {
    this.glass.forEach((_v, key) => {
      const [x, y] = key.split(',').map(Number);
      this.map.putTileAt(this.layout.grid[y][x], x, y);
      if (Math.random() < 0.25) this.feel.shards(x * TILE + 8, y * TILE + 12, 2);
    });
    this.glass.clear();
  }

  private isOnGlass(wx: number, wy: number): boolean {
    return this.glass.has(`${Math.floor(wx / TILE)},${Math.floor(wy / TILE)}`);
  }

  private standingOnGlass(delta: number): void {
    if (!this.isOnGlass(this.hero.x, this.hero.y)) return;
    if (this.time.now < this.invulnUntil || this.time.now < this.shieldUntil) return;
    const m = this.current;
    m.hp -= (9 * delta) / 1000;
    if (m.hp <= 0) this.hitPlayer(1, new Phaser.Math.Vector2(this.hero.x, this.hero.y + 1));
  }

  private winBoss(): void {
    if (!this.boss) return;
    const b = this.boss;
    this.flashCircle(b.x, b.y, 80, 0xf2c14e);
    b.destroy();
    this.boss = null;
    this.enemies.clear(true, true);
    this.shatterAllGlass();
    this.clock.setBpm(FERNMOUTH_BPM);
    this.tempoWarn = null;
    this.feel.hitstop(FEEL.hitstop.phase);
    this.feel.shards(b.x, b.y - 40, 30, 0xd9c8f0);
    this.stage = 'victory';
    this.swapReadyAt = Infinity;
    this.bell.setFrame(1);
    this.villagers.aftermath();
    if (this.bossShade) this.tweens.add({ targets: this.bossShade, alpha: 0, duration: 1500 });
    this.cameras.main.flash(600, 255, 220, 150);
    this.voice.say(['RB-50', 'RB-51', 'RB-52', 'RB-53', 'AF-01', 'AF-02', 'AF-03', 'AF-04', 'AF-05', 'AF-10', 'AF-11', 'AF-20', 'AF-21'], () => {
      this.toast('Press any button to play again.');
      this.swapReadyAt = this.time.now + 500;
    });
    [294, 349, 440, 587, 698].forEach((f, i) => this.time.delayedCall(i * 180, () => this.clock.sfx(f, 1.2, 'triangle', 0.1)));
  }

  // ---------------------------------------------------------------- music

  /**
   * Pick the track and stem mix for where the player is. The Deluxxe's stems
   * come back as the island wakes: drums and bass at first, harmony after the
   * first freed choir, lead after the second, the whole band after the third.
   * The on-screen member's instrument always sits forward, and the Groove stem
   * rides on a Resonant streak. Tracks the lab has not recorded yet fall back
   * to the closest one that exists, or to the greybox click (the boss).
   */
  private updateMusic(time: number): void {
    const music = this.clock.music;
    music.duck(this.voice.speaking);
    const freed = this.arenas.filter((a) => a.cleared).length;
    const inHollow = this.arenas.some((a) => a.triggered && !a.cleared);
    const active = this.current.def.id;
    const band = (others: number): Mix => Object.fromEntries(BAND.map((b) => [b.id, b.id === active ? 0.9 : others]));
    const full: Mix = { drums: 1, bass: 1, harmony: 1, lead: 1, ...band(0.4) };

    let track: TrackId | null = 'fernmouth-explore';
    let mix: Mix = { drums: 1, bass: 1, harmony: freed >= 1 ? 1 : 0, lead: freed >= 2 ? 1 : 0, ...band(freed >= 3 ? 0.4 : 0) };
    if (this.stage === 'gameover') {
      track = 'glass-silence';
    } else if (this.stage === 'victory') {
      track = music.has('rootbell-rings') ? 'rootbell-rings' : 'fernmouth-explore';
      mix = { ...full, ...band(0.8) };
    } else if (this.stage === 'boss') {
      // Phase 2 is Vell I's stems plus Tone Shield's stomps and choir pads (Sustain
      // alone until those arrive). Phase 3 asks for the same track; whenever the
      // clock is at 108 or 84, the music plays its Rush or Drag version instead.
      const phase = this.boss?.phase ?? 1;
      const shield: TrackId = music.has('cantor-vell-tone-shield') ? 'cantor-vell-tone-shield' : 'cantor-vell-sustain';
      const id: TrackId = phase === 1 ? 'cantor-vell-sustain' : shield;
      track = music.has(id) ? id : null;
      // The drone is Vell's held D: it sits under everything, whoever is on screen.
      mix = { ...full, drone: 1 };
    } else if (this.stage === 'campfire') {
      // No Campfire track yet: thin the island's song down to something quiet to talk over.
      if (music.has('campfire')) track = 'campfire';
      else mix = { drums: 0, bass: 0.6, harmony: 0.7, lead: 0, ...band(0), liora: 0.6 };
    } else if (this.coldOpen) {
      track = 'glass-silence';
    } else if (inHollow && music.has('hollow-fight')) {
      // A fight is the whole band at full tilt, however many choirs are back; only Explore holds stems back.
      track = 'hollow-fight';
      mix = full;
    }
    if (track === 'glass-silence' || track === 'campfire') mix = { mix: 1 };

    const key = `${track}|${JSON.stringify(mix)}`;
    if (key !== this.musicKey) {
      this.musicKey = key;
      music.setMix(mix, 0.5);
      music.play(track);
    }
    // Groove: three Resonant actions in a row, and it lets go if the streak goes quiet for a bar.
    const grooving = this.groove >= 3 && time - this.lastResonantAt < this.clock.interval * 4000 && this.stage !== 'gameover';
    const gKey = `${track}|${grooving}`;
    if (gKey !== this.grooveKey) {
      this.grooveKey = gKey;
      music.setMix({ groove: grooving ? 1 : 0 }, grooving ? 0.15 : 1.5);
    }
  }

  // ---------------------------------------------------------------- feedback

  toast(text: string): void {
    this.toastQueue.push(text);
  }

  private floatText(x: number, y: number, text: string, color: string): void {
    const t = this.add.text(x, y, text, { fontFamily: 'monospace', fontSize: '8px', color })
      .setOrigin(0.5).setDepth(DEPTH.text);
    this.tweens.add({ targets: t, y: y - 14, alpha: 0, duration: 650, onComplete: () => t.destroy() });
  }

  private flashCircle(x: number, y: number, r: number, color: number): void {
    const c = this.add.ellipse(x, y, r * 2, r * 2 * FLOOR_SQUASH, color, 0.35).setDepth(6);
    this.tweens.add({ targets: c, alpha: 0, scale: 1.15, duration: 220, onComplete: () => c.destroy() });
  }

  private drawFx(time: number): void {
    const g = this.fx;
    const top = this.fxTop;
    g.clear();
    top.clear();
    const hx = this.hero.x;
    const hy = this.hero.y;
    // Shadows on the floor
    g.fillStyle(0x000000, 0.6).fillEllipse(hx, hy, 22, 8);
    this.enemies.getChildren().forEach((c) => {
      const e = c as Enemy;
      g.fillStyle(0x000000, e.kind === 'wisp' ? 0.4 : 0.6).fillEllipse(e.x, e.y, e.kind === 'wisp' ? 10 : 22, 7);
      // Stunned: three glints circle the head, since the painted armor hides the flicker.
      if (e.stunned) {
        const head = e.y - (e.kind === 'wisp' ? 32 : 50);
        for (let i = 0; i < 3; i++) {
          const a = time / 160 + (i * Math.PI * 2) / 3;
          top.fillStyle(0xf2c14e, 0.9).fillRect(Math.round(e.x + Math.cos(a) * 8) - 1, Math.round(head + Math.sin(a) * 3) - 1, 2, 2);
        }
      }
    });
    if (this.boss) g.fillStyle(0x000000, 0.4).fillEllipse(this.boss.x, this.boss.y, 48, 13);
    // Beat ring on the floor around the hero's feet: closes in on the beat
    const phase = this.clock.phase();
    const r = 10 + (1 - phase) * 12;
    g.lineStyle(1, 0xf2c14e, 0.25 + (1 - phase) * 0.5).strokeEllipse(hx, hy, r * 2, r * 2 * FLOOR_SQUASH);
    // Facing pip on the floor
    g.fillStyle(0xffffff, 0.8).fillRect(hx + this.facing.x * 11 - 1, hy + this.facing.y * 11 * FLOOR_SQUASH - 1, 2, 2);
    this.zones.forEach((z) => {
      const color = z.kind === 'heal' ? 0x6ff2d6 : z.kind === 'chord' ? 0x3fc1c9 : 0xff8a3d;
      g.fillStyle(color, 0.12 + (1 - phase) * 0.15).fillEllipse(z.x, z.y, z.r * 2, z.r * 2 * FLOOR_SQUASH);
      g.lineStyle(1, color, 0.6).strokeEllipse(z.x, z.y, z.r * 2, z.r * 2 * FLOOR_SQUASH);
    });
    // Phase 2: the Rootbell glints gold while she is off it, so the shot reads.
    if (this.bellOpen()) {
      const b = this.bellPoint();
      const pulse = 0.5 + 0.5 * Math.sin(time / 90);
      top.fillStyle(0xf2c14e, 0.25 + pulse * 0.2).fillCircle(b.x, b.y, 13);
      top.lineStyle(2, 0xffe2a0, 0.7 + pulse * 0.3).strokeCircle(b.x, b.y, 16 + pulse * 5);
      top.lineStyle(1, 0xf2c14e, 0.5 * (1 - pulse)).strokeCircle(b.x, b.y, 24 + pulse * 10);
    }
    // Shield and hymn wrap the whole standing figure
    if (time < this.shieldUntil) top.lineStyle(2, 0x3fc1c9, 0.8).strokeEllipse(hx, hy - 22, 36, 54);
    if (time < this.hymnUntil) top.lineStyle(1, 0xf2c14e, 0.6).strokeEllipse(hx, hy - 22, 44, 62);
  }

}

export const VIEW = { w: GAME_W, h: GAME_H };
