import Phaser from 'phaser';
import { BEAT_WINDOW, FERNMOUTH_BPM, GAME_H, GAME_W, PALETTE, TILE } from '../config';
import { BeatClock, getClock } from '../audio/BeatClock';
import type { SfxKey } from '../audio/sfxList';
import { Controls, rumble, type FrameInput, type InputSource } from '../input/Controls';
import { BAND, type MemberDef, type MemberId } from '../data/band';
import {
  buildFernmouth, inRect, MAP_H, MAP_W, SOLID_TILES, T,
  type ArenaDef, type EnemyKind, type FernmouthLayout, type Rect,
} from '../data/fernmouth';
import { Enemy, type CombatApi } from '../entities/Enemy';
import { Vell } from '../entities/Vell';

interface MemberState {
  def: MemberDef;
  hp: number;
  ability2Unlocked: boolean;
  ready: { basic: number; ability1: number; ability2: number };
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
  choir: Phaser.GameObjects.Image;
  shade: Phaser.GameObjects.Rectangle;
}

type Stage = 'explore' | 'campfire' | 'boss' | 'victory' | 'gameover';

const MOVE_SPEED = 110;
/** How long a cast holds the attack pose: Zorath's 4-frame chord slash at 14 fps. */
const ZORATH_ATTACK_MS = 290;
const px = (t: number) => t * TILE + TILE / 2;
/** The floor is seen at an angle, so circles on it are squashed ellipses. */
const FLOOR_SQUASH = 0.75;
const groundDist = (x1: number, y1: number, x2: number, y2: number) => Math.hypot(x2 - x1, (y2 - y1) / FLOOR_SQUASH);
const DEPTH = { overlay: 5000, text: 6000 };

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
  private offBeat: (() => void) | null = null;
  private wobbleBeats = 0;
  private castPoseUntil = 0;
  /** The castPoseUntil whose attack animation is already playing, so each cast restarts it once. */
  private castAnimFor = 0;
  private ringCount = 0;

  constructor() {
    super('Fernmouth');
  }

  create(): void {
    this.clock = getClock(FERNMOUTH_BPM);
    this.clock.setBpm(FERNMOUTH_BPM);
    this.layout = buildFernmouth();
    this.resetState();

    // Tilemap from the layout plan
    this.map = this.make.tilemap({ data: this.layout.grid, tileWidth: TILE, tileHeight: TILE });
    const tiles = this.map.addTilesetImage('tiles', 'tiles', TILE, TILE, 0, 0)!;
    this.ground = this.map.createLayer(0, tiles, 0, 0)!;
    this.ground.setCollision(SOLID_TILES);
    this.physics.world.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE);

    this.fx = this.add.graphics().setDepth(5);
    this.fxTop = this.add.graphics().setDepth(DEPTH.overlay - 1);

    // 3/4 view: every root tile stands up as a block with a front face,
    // depth-sorted by its base so characters can walk behind it.
    this.layout.grid.forEach((row, y) => row.forEach((tile, x) => {
      if (tile === T.ROOT) this.add.image(x * TILE, (y + 1) * TILE, 'root-block').setOrigin(0, 1).setDepth((y + 1) * TILE - 1);
    }));

    // Rootbell and campfire props
    this.add.image(px(this.layout.bell.x), px(this.layout.bell.y) + 6, 'rootbell').setOrigin(0.5, 1).setDepth(px(this.layout.bell.y) + 6);
    this.add.image(px(this.layout.campfire.x), px(this.layout.campfire.y) + 6, 'campfire').setOrigin(0.5, 1).setDepth(px(this.layout.campfire.y) + 6);

    // Player
    const checkpoint = this.registry.get('checkpoint') as string;
    const start = checkpoint === 'boss' ? { x: this.layout.gate.x - 1, y: this.layout.gate.y + 1 } : this.layout.start;
    this.hero = this.physics.add.sprite(px(start.x), px(start.y), 'zorath', 0);
    // Feet-based origin and a footprint-only body for the 3/4 view.
    this.hero.setOrigin(0.5, 1);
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

    if (checkpoint === 'boss') {
      this.toast('The Rootbell waits beyond the gate.');
    } else {
      this.toast('Fernmouth. The frogs are glass, and nobody is singing.');
      this.toast('Move, then strike on the beat for a Resonant hit.');
    }
  }

  private resetState(): void {
    this.members = BAND.map((def) => ({
      def,
      hp: def.maxHp,
      ability2Unlocked: def.ability2Unlocked,
      ready: { basic: 0, ability1: 0, ability2: 0 },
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
    this.wobbleBeats = 0;
  }

  private buildArenas(allCleared: boolean): void {
    this.layout.arenas.forEach((def) => {
      const r = def.rect;
      const shade = this.add.rectangle(r.x * TILE, r.y * TILE, r.w * TILE, r.h * TILE, 0x05030f, 0.5)
        .setOrigin(0, 0).setDepth(DEPTH.overlay);
      const choir = this.add.image(px(def.choir.x), px(def.choir.y) + 6, 'choir-glass').setOrigin(0.5, 1).setDepth(px(def.choir.y) + 6);
      const state: ArenaState = { def, triggered: allCleared, cleared: allCleared, choir, shade };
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
    const input = this.controls.read();
    this.inputSource = this.controls.lastSource;
    if (input.mute) this.muted = this.clock.toggleMute();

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
      if (input.attack) this.chooseCampfire('charge');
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
    if (this.boss) this.boss.drift(time, new Phaser.Math.Vector2(this.hero.x, this.hero.y));

    this.standingOnGlass(delta);
    this.sortByFeet();
    this.updateHeroSprite(time);
    if (time < this.hurtFlashUntil) this.hero.setTintFill(0xff4b3e);
    else this.hero.clearTint();
    this.hero.setAlpha(time < this.invulnUntil ? 0.6 : 1);
    this.drawFx(time);
  }

  /**
   * Picks the hero's texture, frame and animation. Zorath plays his painted
   * set: walk cycles while moving, the first walk frame (or the side view for
   * left and right) when idle, and the chord slash once per cast. The others
   * are greybox figures.
   */
  private updateHeroSprite(time: number): void {
    const id = this.current.def.id;
    let key = `member-${id}`;
    let frame: number | undefined;
    let anim: string | undefined;
    let flip = false;
    let footFromBottom = 0;
    if (id === 'zorath') {
      const f = this.facing;
      const vertical = Math.abs(f.y) >= Math.abs(f.x);
      const dir = vertical ? (f.y < 0 ? 'up' : 'down') : 'left';
      const body = this.hero.body as Phaser.Physics.Arcade.Body;
      const moving = body.velocity.lengthSq() > 1;
      if (time < this.castPoseUntil) {
        key = 'zorath-attack-down';
        anim = key;
        flip = f.x < 0;
        footFromBottom = 4;
      } else if (moving) {
        key = `zorath-walk-${dir}`;
        anim = key;
        flip = f.x > 0 && !vertical;
      } else if (vertical) {
        key = `zorath-walk-${dir}`;
        frame = 0;
      } else {
        key = 'zorath-side';
        flip = f.x > 0;
      }
    }

    if (anim) {
      const restart = anim === 'zorath-attack-down' && this.castAnimFor !== this.castPoseUntil;
      if (restart) this.castAnimFor = this.castPoseUntil;
      this.hero.anims.play(anim, !restart);
    } else {
      if (this.hero.anims.isPlaying) this.hero.anims.stop();
      if (this.hero.texture.key !== key || (frame !== undefined && String(this.hero.frame.name) !== String(frame))) this.hero.setTexture(key, frame);
    }

    // Keep the feet on the origin and the footprint at the feet whatever the frame size.
    const w = this.hero.frame.width, h = this.hero.frame.height;
    this.hero.setOrigin(0.5, (h - footFromBottom) / h);
    (this.hero.body as Phaser.Physics.Arcade.Body).setOffset((w - 14) / 2, h - footFromBottom - 8);
    this.hero.setFlipX(flip);
  }

  /** 3/4 view: whatever stands lower on screen draws in front. */
  private sortByFeet(): void {
    this.hero.setDepth(this.hero.y);
    this.enemies.getChildren().forEach((c) => { const e = c as Enemy; e.setDepth(e.y); });
    this.bolts.getChildren().forEach((c) => { const b = c as Phaser.Physics.Arcade.Image; b.setDepth(b.y); });
    if (this.boss) this.boss.setDepth(this.boss.y);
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

    if (input.dash && time > this.dashUntil + 450) {
      const dir = this.facing.clone();
      (this.hero.body as Phaser.Physics.Arcade.Body).setVelocity(dir.x * 280, dir.y * 280);
      this.dashUntil = time + 150;
      this.invulnUntil = time + 220;
      this.clock.cue('dash', 0.8, [600, 0.08, 'triangle', 0.08, 300]);
    }

    const m = this.current;
    if (input.attack && time >= m.ready.basic) this.cast('basic', time);
    if (input.ability1 && time >= m.ready.ability1) this.cast('ability1', time);
    if (input.ability2) {
      if (!m.ability2Unlocked) this.toast(`${m.def.name}'s second ability is still locked. Free a frog choir.`);
      else if (time >= m.ready.ability2) this.cast('ability2', time);
    }
    if (input.encore) {
      if (this.encore >= 100) this.doEncore();
      else this.toast('The Encore meter is not full yet.');
    }
  }

  // ---------------------------------------------------------------- the beat

  private onBeat(index: number): void {
    // Zones pulse on the beat
    this.zones.forEach((z) => {
      if (z.kind === 'chord') this.damageArea(z.x, z.y, z.r, z.resonant ? 14 : 9, { resonant: z.resonant });
      if (z.kind === 'heal') {
        if (groundDist(z.x, z.y, this.hero.x, this.hero.y) <= z.r) {
          this.healActive(z.resonant ? 9 : 6);
        }
      }
      if (z.kind === 'fire') this.damageArea(z.x, z.y, z.r, 8, { resonant: false });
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

    if (this.boss && this.stage === 'boss') this.bossOnBeat(index);
  }

  /** Was this action on the beat? Updates the Groove streak either way. */
  private judge(): boolean {
    const window = this.inputSource === 'touch' ? BEAT_WINDOW.touch : BEAT_WINDOW.standard;
    const onBeat = this.clock.isOnBeat(window);
    if (onBeat) {
      this.groove += 1;
      this.lastResonantAt = this.time.now;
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

  private cast(slot: 'basic' | 'ability1' | 'ability2', time: number): void {
    const m = this.current;
    const def = slot === 'basic' ? m.def.basic : slot === 'ability1' ? m.def.ability1 : m.def.ability2;
    const resonant = this.judge();
    const p = this.power(resonant);
    const range = resonant ? 1.3 : 1;
    const x = this.hero.x;
    const y = this.hero.y;
    const f = this.facing.clone();
    const ahead = (d: number) => ({ x: x + f.x * d, y: y + f.y * d });
    m.ready[slot] = time + def.cooldown * (resonant ? 0.5 : 1);
    this.castPoseUntil = time + ZORATH_ATTACK_MS;
    const id: MemberId = m.def.id;

    if (slot === 'basic') {
      if (id === 'zorath') {
        const a = ahead(18);
        this.damageArea(a.x, a.y, 20 * range, 10 * p, { resonant, knock: 60 });
        this.flashCircle(a.x, a.y, 20 * range, m.def.color);
        this.clock.cue('zorath-chord-slash', 0.8, [330, 0.09, 'sawtooth', 0.1, 220]);
      } else if (id === 'liora') {
        this.fireBolt(x, y, f, 170, 7 * p, 'player');
        this.clock.cue('liora-note-bolt', 0.8, [880, 0.07, 'sine', 0.1]);
      } else if (id === 'erynn') {
        this.damageArea(x, y, 28 * range, 8 * p, { resonant, knock: 40 });
        this.flashCircle(x, y, 28 * range, m.def.color);
        this.clock.cue('erynn-chord-pulse', 0.8, [523, 0.1, 'square', 0.07]);
      } else {
        const a = ahead(16);
        this.damageArea(a.x, a.y, 26 * range, 13 * p, { resonant, knock: 90 });
        this.flashCircle(a.x, a.y, 26 * range, m.def.color);
        this.cameras.main.shake(60, 0.003);
        this.clock.cue('tavian-drum-slam', 0.8, [90, 0.14, 'sine', 0.25, 50]);
      }
      return;
    }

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
      this.damageArea(x, y, 52 * range, 25 * p, { resonant, knock: 120 });
      this.flashCircle(x, y, 52 * range, 0xff8a3d);
      this.zones.push({ kind: 'fire', x, y, r: 26, beatsLeft: 2, resonant });
      this.cameras.main.shake(100, 0.006);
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
      this.damageArea(x, y, 62 * range, 12 * p, { resonant, stun, knock: 140 });
      this.flashCircle(x, y, 62 * range, m.def.color);
      this.cameras.main.shake(140, 0.008);
      this.clock.cue('tavian-stomp', 0.8, [70, 0.3, 'sine', 0.35, 40]);
    } else if (id === 'tavian') {
      const buoy = this.physics.add.image(x, y, 'buoy').setDepth(9);
      buoy.setData('owner', 'player');
      buoy.setData('damage', 18 * p);
      buoy.setData('pierce', true);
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
        this.hitTarget(t, power, { resonant, knock: 80 });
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
      const ghost = this.add.image(x + Math.cos(a) * 20, gy, `member-${m.def.id}`).setOrigin(0.5, 1).setDepth(gy);
      this.tweens.add({ targets: ghost, alpha: 0, scale: 2, duration: 900, onComplete: () => ghost.destroy() });
    });
    this.damageArea(x, y, 170, 60 * (0.8 + this.cohesion / 250), { resonant: true, stun: 1500, knock: 160 });
    this.flashCircle(x, y, 170, 0xf4ecff);
    this.cameras.main.flash(250, 255, 240, 200);
    this.cameras.main.shake(300, 0.01);
    rumble(this, 350, 1, 1);
    this.toast('ENCORE!');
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

  private damageArea(x: number, y: number, r: number, dmg: number, opts: { resonant: boolean; stun?: number; knock?: number }): void {
    this.targets().forEach((t) => {
      const big = t instanceof Vell;
      if (groundDist(x, y, t.x, big ? t.y - 12 : t.y) <= r + (big ? 26 : 8)) this.hitTarget(t, dmg, opts, new Phaser.Math.Vector2(x, y));
    });
  }

  private hitTarget(t: Enemy | Vell, dmg: number, opts: { resonant: boolean; stun?: number; knock?: number }, from?: Phaser.Math.Vector2): void {
    const src = from ?? new Phaser.Math.Vector2(this.hero.x, this.hero.y);
    if (t instanceof Vell) {
      if (t.shield > 0) {
        if (opts.resonant) {
          t.shield -= 1;
          this.floatText(t.x, t.y - 104, t.shield > 0 ? 'CRACK' : 'SHIELD BROKEN', '#9fe8ff');
          this.clock.cue('shield-crack', 0.8, [2000, 0.15, 'square', 0.08, 900]);
          if (t.shield <= 0) {
            t.clearTint();
            t.stunUntil = this.time.now + this.clock.interval * 1000 * 4;
          }
        } else {
          this.floatText(t.x, t.y - 104, 'Only Resonant hits crack it', '#9fe8ff');
        }
        return;
      }
      t.hp -= dmg;
      t.flash();
      const changed = t.updatePhase();
      if (changed === 2) this.toast('Cantor Vell raises a shield of pure tone. Crack it on the beat.');
      if (changed === 3) {
        this.toast('Her voice cracks. The tempo wavers.');
        this.wobbleBeats = 0;
      }
      if (t.hp <= 0) this.winBoss();
      return;
    }
    let amount = dmg;
    if (!opts.resonant && t.isGuarding(src)) {
      amount *= 0.25;
      this.floatText(t.x, t.y - 48, 'BLOCK', '#9a86c4');
    }
    t.hp -= amount;
    t.flash();
    if (opts.stun) t.stunUntil = this.time.now + opts.stun;
    if (opts.knock) {
      const k = new Phaser.Math.Vector2(t.x - src.x, t.y - src.y).normalize().scale(opts.knock);
      (t.body as Phaser.Physics.Arcade.Body).setVelocity(k.x, k.y);
    }
    if (t.hp <= 0) this.killEnemy(t);
  }

  private killEnemy(e: Enemy): void {
    const x = e.x;
    const y = e.y;
    this.flashCircle(x, y, 10, 0xcfeefc);
    this.clock.cue('enemy-shatter', 0.8, [1500, 0.12, 'square', 0.06, 3000]);
    e.destroy();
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
    m.hp -= damage;
    this.hurtFlashUntil = now + 120;
    this.invulnUntil = now + 300;
    const k = new Phaser.Math.Vector2(this.hero.x - from.x, this.hero.y - from.y).normalize().scale(120);
    (this.hero.body as Phaser.Physics.Arcade.Body).setVelocity(k.x, k.y);
    this.dashUntil = now + 90;
    this.cameras.main.shake(80, 0.004);
    rumble(this, 120, 0.7, 0.3);
    this.clock.cue('player-hurt', 0.8, [160, 0.12, 'sawtooth', 0.12, 80]);
    if (m.hp <= 0) {
      m.hp = 0;
      this.toast(`${m.def.name} goes silent.`);
      const next = this.nextAlive(1);
      if (next === this.active) this.loseRun();
      else this.active = next;
    }
  }

  private loseRun(): void {
    this.stage = 'gameover';
    this.swapReadyAt = this.time.now + 1200;
    this.toast('The band falls silent. Press any button to try again.');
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

  fireBolt(x: number, y: number, dir: Phaser.Math.Vector2, speed: number, damage: number, owner: 'enemy' | 'player' = 'enemy'): void {
    const b = this.physics.add.image(x, y, owner === 'enemy' ? 'bolt-enemy' : 'bolt-player').setDepth(9);
    b.setData('owner', owner);
    b.setData('damage', damage);
    this.bolts.add(b);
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
    this.hitTarget(e, b.getData('damage') as number, { resonant: false, knock: 70 }, new Phaser.Math.Vector2(b.x, b.y));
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
        this.toast(`${a.def.name}: the Hushguard hold a glassed frog choir.`);
      }
    });

    const allFree = this.arenas.every((a) => a.cleared);
    if (allFree && !this.campfireDone) {
      const d = Phaser.Math.Distance.Between(this.hero.x, this.hero.y, px(this.layout.campfire.x), px(this.layout.campfire.y));
      if (d < 28) {
        this.stage = 'campfire';
        this.toast('Campfire. Zorath wants to charge the Rootbell. Erynn wants to sneak in.');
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
      this.toast('You back Zorath. The band is fired up: Encore is ready. (Cohesion down)');
    } else {
      this.cohesion = 65;
      this.registry.set('bossIntro', 'sneak');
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
    a.choir.setTexture('choir-free');
    this.tweens.add({ targets: a.shade, alpha: 0, duration: silent ? 1 : 1800 });
    const m = this.members.find((mm) => mm.def.id === a.def.unlocks)!;
    m.ability2Unlocked = true;
    if (silent) return;
    this.toast(`The frog choir sings again! ${m.def.name} learned ${m.def.ability2.name}.`);
    if (this.clock.hasSample('choir-freed')) this.clock.cue('choir-freed', 0.8);
    else [587, 698, 880].forEach((f, i) => this.time.delayedCall(i * 140, () => this.clock.sfx(f, 0.3, 'sine', 0.1)));
    if (this.arenas.every((s) => s.cleared)) this.toast('All three choirs are free. Rest at the village campfire.');
  }

  private openGate(): void {
    const g = this.layout.gate;
    this.paintTiles(g, T.WALK);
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
    this.physics.add.collider(this.boss, this.ground);
    this.physics.add.overlap(this.bolts, this.boss, (b) => {
      const bolt = b as Phaser.Physics.Arcade.Image;
      if (bolt.getData('owner') !== 'player' || !this.boss) return;
      this.hitTarget(this.boss, bolt.getData('damage') as number, { resonant: false });
      bolt.destroy();
    });
    if (this.bossShade) this.tweens.add({ targets: this.bossShade, alpha: 0.15, duration: 1200 });
    this.toast('Cantor Vell sings one endless note. The floor turns to glass.');
    if (this.registry.get('bossIntro') === 'charge') {
      this.spawnEnemy('hushguard', this.layout.bossSpawn.x - 4, this.layout.bossSpawn.y - 3, null);
      this.spawnEnemy('hushguard', this.layout.bossSpawn.x - 4, this.layout.bossSpawn.y + 3, null);
    }
  }

  private bossOnBeat(index: number): void {
    const boss = this.boss!;
    if (boss.stunned) return;
    const ringEvery = boss.phase === 3 ? 2 : 4;
    const glassBeats = boss.phase === 1 ? 5 : boss.phase === 2 ? 6 : 7;
    if (index % ringEvery === 0) this.glassRing(boss.x, boss.y, index + glassBeats);

    if (boss.phase === 2 && boss.shield > 0 && index % 8 === 0) {
      const guards = this.enemies.getChildren().length;
      if (guards < 4) {
        const bt = { x: Math.floor(boss.x / TILE), y: Math.floor(boss.y / TILE) };
        this.spawnEnemy('hushguard', bt.x - 2, bt.y + 2, null);
        this.spawnEnemy('archer', bt.x + 2, bt.y - 2, null);
      }
    }

    if (boss.phase === 3) {
      // The wavering voice drags the tempo between 84 and 108 BPM.
      this.wobbleBeats += 1;
      if (this.wobbleBeats % 8 === 0) {
        const next = this.clock.tempo === 84 ? 108 : 84;
        this.clock.setBpm(next);
        this.toast(next > 96 ? 'The tempo rushes.' : 'The tempo drags.');
      }
      if (index % 3 === 0) {
        const dir = new Phaser.Math.Vector2(this.hero.x - boss.x, this.hero.y - boss.y).normalize();
        this.fireBolt(boss.x, boss.y, dir, 110, 12);
        this.fireBolt(boss.x, boss.y, dir.clone().rotate(0.35), 110, 12);
        this.fireBolt(boss.x, boss.y, dir.clone().rotate(-0.35), 110, 12);
      }
    }
  }

  /**
   * One ring of glass per call, cycling outward (radius 3, 6, 9 tiles) so
   * there is always safe ground between rings. Phase 3 lays two at once.
   */
  private glassRing(cx: number, cy: number, shatterAt: number): void {
    const arena = this.layout.bossArena;
    const boss = this.boss!;
    this.ringCount += 1;
    const radii = boss.phase === 3 ? [3 + (this.ringCount % 3) * 3, 3 + ((this.ringCount + 1) % 3) * 3] : [3 + (this.ringCount % 3) * 3];
    this.clock.cue('glass-freeze', 0.8, [1760, 0.5, 'sine', 0.05]);
    const ctx = Math.floor(cx / TILE);
    const cty = Math.floor(cy / TILE);
    radii.forEach((r) => {
      // Telegraph the ring for one beat, then glass it.
      const warn = this.add.circle(cx, cy, r * TILE, 0x9fe8ff, 0).setStrokeStyle(2, 0x9fe8ff, 0.7).setDepth(6);
      this.tweens.add({ targets: warn, alpha: 0, duration: this.clock.interval * 1000, onComplete: () => warn.destroy() });
      this.time.delayedCall(this.clock.interval * 1000, () => {
        if (!this.boss) return;
        for (let y = cty - r - 1; y <= cty + r + 1; y++) {
          for (let x = ctx - r - 1; x <= ctx + r + 1; x++) {
            const d = Math.hypot(x - ctx, y - cty);
            if (Math.abs(d - r) > 0.8 || !inRect(arena, x, y)) continue;
            const base = this.layout.grid[y][x];
            if (base !== T.MUD && base !== T.FERN) continue;
            this.map.putTileAt(T.GLASS, x, y);
            this.glass.set(`${x},${y}`, shatterAt);
          }
        }
      });
    });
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
    this.glass.forEach((_v, key) => {
      const [x, y] = key.split(',').map(Number);
      this.map.putTileAt(this.layout.grid[y][x], x, y);
    });
    this.glass.clear();
    this.clock.setBpm(FERNMOUTH_BPM);
    this.stage = 'victory';
    this.swapReadyAt = this.time.now + 3000;
    if (this.bossShade) this.tweens.add({ targets: this.bossShade, alpha: 0, duration: 1500 });
    this.cameras.main.flash(600, 255, 220, 150);
    this.toast('The Rootbell rings in D minor again. Fernmouth glows.');
    this.toast('Far away, Maevor Unison raises a baton over a much bigger island...');
    this.toast('End of the Fernmouth slice. Press any button to play again.');
    [294, 349, 440, 587, 698].forEach((f, i) => this.time.delayedCall(i * 180, () => this.clock.sfx(f, 1.2, 'triangle', 0.1)));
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
    g.fillStyle(0x000000, 0.35).fillEllipse(hx, hy, 20, 7);
    this.enemies.getChildren().forEach((c) => {
      const e = c as Enemy;
      g.fillStyle(0x000000, e.kind === 'wisp' ? 0.2 : 0.35).fillEllipse(e.x, e.y, e.kind === 'wisp' ? 8 : 20, 6);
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
    // Shield and hymn wrap the whole standing figure
    if (time < this.shieldUntil) top.lineStyle(2, 0x3fc1c9, 0.8).strokeEllipse(hx, hy - 22, 36, 54);
    if (time < this.hymnUntil) top.lineStyle(1, 0xf2c14e, 0.6).strokeEllipse(hx, hy - 22, 44, 62);
  }

}

export const VIEW = { w: GAME_W, h: GAME_H };
