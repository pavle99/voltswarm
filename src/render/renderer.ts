import { Application, Container, Sprite } from "pixi.js";

import { Budget, effectOpacity, INTRO_SECONDS, introPan } from "../feel.ts";
import {
  BOMB_RADIUS,
  DT,
  MAX_BLADES,
  MAX_CHESTS,
  MAX_ENEMIES,
  MAX_GEMS,
  MAX_PICKUPS,
  MAX_RINGS,
  MAX_SHOTS,
  VIEW_HEIGHT,
} from "../sim/constants.ts";
import { airborne, dashCooldown, DASHES, SLAM_RADIUS } from "../sim/dash.ts";
import { ENEMY_KINDS } from "../sim/enemies.ts";
import { HERALD_RADIUS } from "../sim/foes.ts";
import type { ShipId } from "../sim/meta.ts";
import { burstRadius, PULL_RADIUS } from "../sim/rift.ts";
import { CLEAVE_HALF_WIDTH, CLEAVE_LENGTH, cleaveSpokes, COLLAPSE_RADIUS, collapseProgress } from "../sim/sunderer.ts";
import type { Enemy, PickupKind, StageId, World, WeaponState } from "../sim/types.ts";
import { DAYBREAK, DAYBREAK_FADE, DAYBREAK_TURN, LENGTH as BEAM_LENGTH, RAILGUN } from "../sim/weapons/lance.ts";
import { GRINDER, MAELSTROM } from "../sim/weapons/orbit.ts";
import { NOVA, PULSE_CORE } from "../sim/weapons/pulse.ts";
import {
  BASE,
  createAtlas,
  PICKUP_COLORS,
  SOLID_SIZE,
  type Atlas,
  type EnemyTextures,
  type PartKind,
  DIGIT_ADVANCE,
} from "./atlas.ts";
import { BACKDROPS, createArena, Parallax, vignetteTexture } from "./background.ts";
import { BossArmour } from "./bossParts.ts";
import { SOFT_FLASH_RADIUS } from "./clarity.ts";
import { cutPieces, Debris, MAX_DEBRIS, type Piece } from "./debris.ts";
import { EFFECT_PARTICLES, Effects } from "./effects.ts";
import { bgr, Layer, MAX_CIRCLE_SEGMENTS, WHITE } from "./layer.ts";
import { DamageNumbers, NUMBER_PARTICLES } from "./numbers.ts";
import { enemyPose, PART_LIMIT, type Pose } from "./parts.ts";
import { SHIP_SCALE, TRAILS } from "./ships.ts";
import { SiteView } from "./sites.ts";

export interface Renderer {
  /** alpha = interpolation factor between previous (px,py) and current (x,y); frameDt in seconds. Reads world.events (do not clear it). */
  draw(world: World, alpha: number, frameDt: number): void;
  /** Clear transient effects (particles, shake, flashes) for a new run. */
  reset(): void;
  setOptions(options: RenderOptions): void;
  /** The boss dropped below half health. */
  enraged(world: World): void;
  /** The canvas in device pixels, which is what the GPU has to fill. */
  canvasSize(): string;
}

export interface RenderOptions {
  shake: boolean;
  flash: boolean;
  numbers: boolean;
  bars: boolean;
}

const TAU = Math.PI * 2;
/** World units a blade is drawn with; blades carry no radius of their own. */
const BLADE_RADIUS = 14;
const GRINDER_COLOR = bgr(0xffa53d);
const THUNDER_COLOR = bgr(0xffd84a);
const SLOWED_TINT = bgr(0xc59bff);
const LANE_LENGTH = 700;
const NOVA_REACH = 220;
const SHAKE_UNITS = 16;
/** Furthest the camera leans towards an arriving boss: the ship stays well on screen. */
const INTRO_PAN = 220;
/** Explosions that follow the boss's death, and the seconds between them. */
const AFTERSHOCKS = 5;
const AFTERSHOCK_GAP = 0.13;
const MOTES = 140;
/** Live sparks above which dead enemies no longer break into pieces. */
const DEBRIS_MAX_LOAD = 1100;
const TRAIL_POINTS = 18;
const AURA_SPOKES = 6;
/** World radius of a pickup badge. */
const PICKUP_RADIUS = 19;
/** Afterimages left by a dash or blink. */
const GHOSTS = 16;
const GHOST_LIFE = 0.35;
/** World units a leap rises above its shadow. */
const LEAP_HEIGHT = 90;
/** Seconds of pickup life during which it blinks. */
const PICKUP_WARN = 5;
/** Distance of the off-screen arrows from the view edge; vertical also clears the HUD. */
const ARROW_INSET_X = 46;
const ARROW_INSET_Y = 74;
/** Fading copies behind each Daybreak beam. */
const DAYBREAK_GHOSTS = 3;
/** Room for eight beams. */
const DAYBREAK_PARTICLES = 8 * (DAYBREAK_GHOSTS + 4);
/** Room for the Nova and Railgun charge-ups. */
const CHARGE_PARTICLES = MAX_CIRCLE_SEGMENTS + 16;
/** Particles in the additive layer besides effects and weapon rings: glows, trail, aura. */
const FX_EXTRA =
  MAX_PICKUPS +
  TRAIL_POINTS +
  AURA_SPOKES +
  GHOSTS +
  8 +
  MAX_BLADES * 2 +
  MAX_CIRCLE_SEGMENTS +
  DAYBREAK_PARTICLES +
  CHARGE_PARTICLES +
  MAX_DEBRIS +
  // The second ribbon of a two-engined trail.
  TRAIL_POINTS;

const KILL_COLORS = {
  drifter: bgr(0xff7a45),
  dart: bgr(0xffca3a),
  bulwark: bgr(0xff3d68),
  boss: bgr(0xff2d5e),
  spitter: bgr(0xe45cff),
  cluster: bgr(0x35f0c8),
  shard: bgr(0x35f0c8),
  herald: bgr(0xe9f2ff),
  blinker: bgr(0x8f7bff),
  burster: bgr(0xff4fa0),
  siphon: bgr(0x4d7dff),
};
const RIFT_COLOR = bgr(0x2affc8);
const CHEST_COLORS = [bgr(0xe8894a), bgr(0xcfe0ff), bgr(0xffc23d)];
const VITAL_WIDTH = 46;
const VITAL_TEXT = 18;
const VITAL_HP = bgr(0x5dff9e);
const VITAL_READY = bgr(0x35e6ff);
const VITAL_CHARGING = bgr(0x6b7a99);
const SHIELD_COLOR = bgr(0x9fdcff);
const BAR_BACK = bgr(0x05070f);
const BAR_FILL = bgr(0xff4f7d);
const MYTHIC_COLOR = bgr(0xff4d5e);
const CRIT_COLOR = bgr(0xff5ce1);
const ELITE_COLOR = bgr(0xffd86b);
const HIT_COLOR = bgr(0xfff1d0);
const HURT_COLOR = bgr(0xff4a4a);
const PICKUP_COLOR = bgr(0x9dff5c);
const PLAYER_COLOR = bgr(0x6af0ff);
const WARN_COLOR = bgr(0xff3355);
const WARN_HOT = bgr(0xffb13d);
const RING_COLOR = bgr(0x4fc3ff);
const BLINK_COLOR = bgr(0xb98bff);
const SLAM_COLOR = bgr(0xffb13d);
const UNDERTOW_COLOR = bgr(0x3dffd0);
const UNDERTOW_BACK = bgr(0xffd35c);
const STORM_COLOR = bgr(0xd04bff);
const DAY_COLOR = bgr(0xffc23d);
const DAY_CORE = bgr(0xfff6d6);
const NOVA_COLOR = bgr(0x8fd8ff);
const RAIL_COLOR = bgr(0x7dffea);
const SURGE_COLOR = bgr(PICKUP_COLORS.surge);
const ICE_COLOR = bgr(PICKUP_COLORS.stasis);
const MOTE_COLOR = bgr(0x7f9cff);
const PICKUP_BGR: Record<PickupKind, number> = {
  heal: bgr(PICKUP_COLORS.heal),
  magnet: bgr(PICKUP_COLORS.magnet),
  surge: SURGE_COLOR,
  bomb: bgr(PICKUP_COLORS.bomb),
  stasis: ICE_COLOR,
};

function progress(e: Enemy): number {
  if (e.phaseDur <= 0) return 1;
  return Math.min(1, Math.max(0, 1 - e.phaseT / e.phaseDur));
}

class PixiRenderer implements Renderer {
  private readonly app: Application;
  private readonly atlas: Atlas;
  /** Each stage's backdrop, built the first time it is shown. */
  private readonly backdrops = new Map<StageId, { parallax: Parallax; arena: Container }>();
  private readonly sky = new Container();
  private readonly floor = new Container();
  private stage: StageId | null = null;
  private parallax!: Parallax;
  private readonly camera = new Container();
  /** Follows the camera but sits above the screen tints. */
  private readonly overlay = new Container();
  private readonly motes: Layer;
  private readonly sites: SiteView;
  private readonly gems: Layer;
  private readonly enemies: Layer;
  private readonly warnings: Layer;
  private readonly boss: Layer;
  private readonly fx: Layer;
  private readonly pickups: Layer;
  private readonly top: Layer;
  private readonly arrows: Layer;
  /** Back to front. */
  private readonly layers: readonly Layer[];
  private readonly effects = new Effects();
  private readonly armour = new BossArmour();
  private readonly debris = new Debris();
  private readonly enemyPieces = new Map<keyof typeof KILL_COLORS, Piece[]>();
  private readonly shipPieces: Record<ShipId, Piece[]>;
  /** Reused for every enemy. */
  private readonly pose: Pose = { sx: 1, sy: 1, partAngle: 0, partScale: 1 };
  private readonly damage = new DamageNumbers();
  // Caps on the minor effects, so thousands of hits can't bury the screen or overwrite the big ones.
  private readonly hitSparks = new Budget(1200, 80);
  private readonly deaths = new Budget(220, 30);
  /** Real seconds left of the boss's arrival. */
  private intro = 0;
  private aftershocks = 0;
  private aftershockT = 0;
  private aftershockX = 0;
  private aftershockY = 0;
  private readonly bars: Layer;
  private readonly numbers: Layer;
  private numbersEnabled = true;
  private barsEnabled = true;
  private readonly shade = new Sprite(vignetteTexture("0,0,6", 80, 0.7));
  private readonly frost = new Sprite(vignetteTexture("150,222,255", 60, 0.75));
  private readonly vignette = new Sprite(vignetteTexture("255,30,60", 70, 1));
  /** x, y, vx, vy, size per mote. */
  private readonly moteData = new Float32Array(MOTES * 5);
  /** Recent player positions, newest at trailHead. */
  private readonly trail = new Float32Array(TRAIL_POINTS * 2);
  private trailHead = 0;
  private trailTimer = 0;
  private trailStale = true;
  private readonly ghosts = Array.from({ length: GHOSTS }, () => ({ x: 0, y: 0, angle: 0, life: 0, color: 0 }));
  private nextGhost = 0;
  /** After a blink the camera starts where it was and catches up. */
  private lagX = 0;
  private lagY = 0;

  private shakeEnabled = true;
  private flashEnabled = true;
  private trauma = 0;
  private hurt = 0;
  private clock = 0;
  /** Animation times that stand still during stasis. */
  private spin = 0;
  private drift = 0;
  private lastTime = 0;

  // Visible half extents around the camera, for culling.
  private camX = 0;
  private camY = 0;
  private halfW = 0;
  private halfH = 0;

  constructor(app: Application) {
    this.app = app;
    this.atlas = createAtlas();
    const base = this.atlas.base;
    const { ships } = this.atlas;
    this.shipPieces = { spark: cutPieces(ships.spark), wisp: cutPieces(ships.wisp), bastion: cutPieces(ships.bastion) };
    for (const kind of Object.keys(KILL_COLORS) as (keyof typeof KILL_COLORS)[])
      if (kind !== "boss") this.enemyPieces.set(kind, cutPieces(this.atlas[kind].normal));
    this.motes = new Layer(MOTES, base, "add");
    this.sites = new SiteView(this.atlas);
    this.gems = new Layer(MAX_GEMS, base);
    // Extra room for moving parts, which stop above PART_LIMIT, and the elites' auras.
    this.enemies = new Layer(MAX_ENEMIES + PART_LIMIT + 64, base);
    // One aim line per winding-up dart, plus the boss telegraph.
    this.warnings = new Layer(MAX_ENEMIES + 1024, base);
    this.boss = new Layer(5, base);
    this.fx = new Layer(EFFECT_PARTICLES + MAX_RINGS * MAX_CIRCLE_SEGMENTS * 2 + FX_EXTRA + MAX_CHESTS, base, "add");
    this.pickups = new Layer(MAX_PICKUPS * 2 + MAX_CHESTS, base);
    this.top = new Layer(MAX_BLADES + MAX_SHOTS * 2 + MAX_CIRCLE_SEGMENTS + 32, base);
    this.arrows = new Layer(MAX_PICKUPS * 2 + MAX_CHESTS * 2 + 32, base);
    // Background, fill per enemy.
    this.bars = new Layer(MAX_ENEMIES * 2, base);
    this.numbers = new Layer(NUMBER_PARTICLES, base);
    this.layers = [
      this.motes,
      this.sites.ground,
      this.gems,
      this.enemies,
      this.boss,
      this.armour.layer,
      // The player's own effects stay under everything that warns of or deals damage.
      this.fx,
      this.bars,
      this.numbers,
      this.warnings,
      this.pickups,
      this.top,
      this.arrows,
    ];

    for (let i = 0; i < MOTES; i++) {
      const m = this.moteData;
      m[i * 5] = Math.random() * 4000;
      m[i * 5 + 1] = Math.random() * 4000;
      m[i * 5 + 2] = (Math.random() - 0.5) * 24;
      m[i * 5 + 3] = -4 - Math.random() * 16;
      m[i * 5 + 4] = 1.2 + Math.random() * 2.2;
    }

    this.camera.addChild(this.floor);
    this.showStage("grid");
    for (const layer of this.layers) {
      if (layer !== this.arrows) this.camera.addChild(layer.view);
    }
    this.camera.addChild(this.sites.labels);
    this.overlay.addChild(this.arrows.view);
    this.frost.visible = false;
    this.vignette.visible = false;
    app.stage.addChild(this.sky, this.camera, this.shade, this.frost, this.vignette, this.overlay);

    for (const layer of this.layers) layer.prewarm();
    app.render();
    for (const layer of this.layers) {
      layer.begin();
      layer.end();
    }
  }

  private showStage(stage: StageId): void {
    if (stage === this.stage) return;
    this.stage = stage;
    let backdrop = this.backdrops.get(stage);
    if (!backdrop) {
      backdrop = { parallax: new Parallax(stage), arena: createArena(stage) };
      this.backdrops.set(stage, backdrop);
    }
    this.parallax = backdrop.parallax;
    this.sky.removeChildren();
    this.sky.addChild(backdrop.parallax.view);
    this.floor.removeChildren();
    this.floor.addChild(backdrop.arena);
    this.app.renderer.background.color = BACKDROPS[stage].clear;
  }

  canvasSize(): string {
    return `${this.app.canvas.width}x${this.app.canvas.height}`;
  }

  setOptions(options: RenderOptions): void {
    this.numbersEnabled = options.numbers;
    this.barsEnabled = options.bars;
    if (!options.numbers) this.damage.clear();
    this.shakeEnabled = options.shake;
    this.flashEnabled = options.flash;
  }

  reset(): void {
    this.effects.clear();
    this.armour.clear();
    this.debris.clear();
    this.damage.clear();
    for (const g of this.ghosts) g.life = 0;
    this.lagX = 0;
    this.lagY = 0;
    this.trauma = 0;
    this.hurt = 0;
    this.intro = 0;
    this.aftershocks = 0;
    this.fx.view.alpha = 1;
    this.spin = 0;
    this.lastTime = 0;
    this.trailStale = true;
    this.vignette.visible = false;
    this.frost.visible = false;
  }

  draw(world: World, alpha: number, frameDt: number): void {
    const dt = Math.min(frameDt, 0.1);
    this.clock += dt;
    const time = world.time + alpha * DT;
    if (world.buffs.stasis <= 0) {
      this.spin += Math.max(0, time - this.lastTime);
      this.drift += dt;
    }
    this.lastTime = time;
    this.showStage(world.loadout.stage);
    this.focusShip(world);
    this.readEvents(world);
    this.updateCamera(world, alpha, dt);
    this.hitSparks.refill(dt);
    this.deaths.refill(dt);
    this.updateAftershocks(dt);

    for (const layer of this.layers) layer.begin();
    this.drawMotes(world);
    this.drawGems(world, alpha);
    this.drawEnemies(world, alpha);
    this.armour.drawDebris(dt);
    this.drawRings(world, alpha);
    this.drawDaybreak(world, alpha);
    this.drawCharges(world, alpha);
    this.drawTrail(world, alpha, dt);
    this.drawGhosts(world, alpha, dt);
    this.drawAura(world, alpha, dt);
    this.effects.draw(dt, this.fx, this.atlas);
    this.debris.draw(dt, this.fx);
    this.dimEffects(world, dt);
    this.drawChests(world);
    this.drawSites(world);
    this.drawPickups(world, alpha);
    this.drawBlades(world, alpha);
    this.drawPlayer(world, alpha);
    // Last, so nothing of the player's covers an enemy shot.
    this.drawShots(world, alpha);
    this.damage.draw(dt, this.numbers, this.atlas);
    for (const layer of this.layers) layer.end();

    this.app.render();
  }

  /** Effects and damage numbers give way around the ship, while there is one. */
  private focusShip(world: World): void {
    const lost = world.status === "lost";
    const x = lost ? Infinity : world.player.x;
    const y = lost ? Infinity : world.player.y;
    this.effects.focus(x, y);
    this.damage.focus(x, y);
  }

  private readEvents(world: World): void {
    const { events } = world;
    const fx = this.effects;
    for (let i = 0; i < events.count; i++) {
      const e = events.items[i];
      switch (e.type) {
        case "arc":
          if (e.kind === "thunderhead") this.thunder(e.x2, e.y2, e.value);
          else fx.arc(e.x, e.y, e.x2, e.y2, e.kind === "stormweb" ? "web" : "arc");
          break;
        case "block":
          fx.burst(e.x, e.y, 6, 200, 0.2, 2.5, WHITE, true);
          break;
        case "fire":
          if (e.kind === "nova") this.novaBlast(e.x, e.y, e.value);
          else if (e.kind === "railgun") this.railShot(e.x, e.y, e.x2, e.y2, e.value);
          break;
        case "evolve":
          fx.burst(e.x, e.y, 90, 520, 0.9, 5, UNDERTOW_BACK, true);
          fx.wave(e.x, e.y, 10, 320, 0.7, 10, UNDERTOW_BACK);
          fx.wave(e.x, e.y, 10, 220, 0.5, 5, WHITE);
          break;
        case "blast":
          fx.wave(e.x, e.y, 8, e.value, 0.28, 3, MYTHIC_COLOR);
          break;
        case "revive":
          fx.burst(e.x, e.y, 120, 620, 1, 6, MYTHIC_COLOR, true);
          fx.wave(e.x, e.y, 20, 420, 0.6, 8, MYTHIC_COLOR);
          break;
        case "dash":
          this.dashed(e.x, e.y, e.x2, e.y2, e.kind, world);
          break;
        case "land":
          fx.wave(e.x, e.y, 20, e.value, 0.32, 12, SLAM_COLOR);
          fx.wave(e.x, e.y, 10, e.value * 0.7, 0.45, 5, WHITE);
          fx.burst(e.x, e.y, 34, 520, 0.45, 4.5, SLAM_COLOR, true);
          fx.pop(e.x, e.y, e.value, 0.3, SLAM_COLOR, this.flashEnabled ? 0.8 : 0.25);
          this.trauma = Math.min(1, this.trauma + 0.5);
          break;
        case "warp":
          fx.wave(e.x, e.y, 30, 4, 0.25, 3, KILL_COLORS.blinker);
          fx.wave(e.x2, e.y2, 4, 40, 0.3, 3, KILL_COLORS.blinker);
          fx.burst(e.x2, e.y2, 10, 220, 0.3, 3, KILL_COLORS.blinker, true);
          break;
        case "burst":
          fx.wave(e.x, e.y, 10, e.value, 0.3, 9, KILL_COLORS.burster);
          fx.burst(e.x, e.y, 26, 420, 0.4, 4.5, KILL_COLORS.burster, true);
          fx.pop(e.x, e.y, e.value, 0.25, KILL_COLORS.burster, this.flashEnabled ? 0.8 : 0.3);
          break;
        case "cleave":
          fx.beam(e.x, e.y, e.x2, e.y2, e.value, RIFT_COLOR);
          this.trauma = Math.min(1, this.trauma + 0.15);
          break;
        case "collapse":
          fx.wave(e.x, e.y, e.value, 10, 0.3, 10, RIFT_COLOR);
          fx.burst(e.x, e.y, 40, 380, 0.5, 4.5, RIFT_COLOR, true);
          this.trauma = Math.min(1, this.trauma + 0.3);
          break;
        case "beam":
          fx.beam(e.x, e.y, e.x2, e.y2, e.value);
          break;
        case "crit":
          if (this.numbersEnabled && this.visible(e.x, e.y, 0)) this.damage.add(e.x, e.y, e.value, "crit");
          if (!this.visible(e.x, e.y, 40) || !this.hitSparks.take(6)) break;
          fx.burst(e.x, e.y, 5, 320, 0.22, 3.4, CRIT_COLOR, true);
          fx.pop(e.x, e.y, 26, 0.12, CRIT_COLOR, this.flashEnabled ? 0.9 : 0.4);
          break;
        case "hit":
          // Numbers only for what is on screen, or they'd crowd out the visible ones.
          if (this.numbersEnabled && this.visible(e.x, e.y, 0))
            this.damage.add(e.x, e.y, e.value, world.buffs.surge > 0 ? "surge" : "normal");
          if (!this.visible(e.x, e.y, 40) || !this.hitSparks.take(3)) break;
          // Thrown away from the player, with a bright point where it landed.
          fx.spray(e.x, e.y, 3, Math.atan2(e.y - world.player.y, e.x - world.player.x), 340, 0.18, 3, HIT_COLOR);
          fx.pop(e.x, e.y, 13, 0.08, HIT_COLOR, this.flashEnabled ? 0.8 : 0.3);
          break;
        case "kill":
          if (e.kind === "boss") this.bossDown(e.x, e.y);
          else this.killed(world, e.x, e.y, e.kind as keyof typeof KILL_COLORS);
          break;
        case "elite":
          this.trauma = Math.min(1, this.trauma + 0.25);
          break;
        case "eliteDown":
          fx.burst(e.x, e.y, 60, 460, 0.8, 5, ELITE_COLOR, true);
          fx.wave(e.x, e.y, 20, 220, 0.5, 8, ELITE_COLOR);
          fx.wave(e.x, e.y, 10, 130, 0.3, 5, WHITE);
          fx.pop(e.x, e.y, 150, 0.35, ELITE_COLOR, this.flashEnabled ? 0.9 : 0.35);
          this.trauma = Math.min(1, this.trauma + 0.5);
          break;
        case "muster":
          fx.wave(e.x, e.y, 34, 4, 0.3, 3, WARN_HOT);
          break;
        case "siteDone":
          fx.burst(e.x, e.y, 70, 480, 0.9, 5, ELITE_COLOR, true);
          fx.wave(e.x, e.y, 20, 240, 0.5, 8, ELITE_COLOR);
          break;
        case "chest":
          fx.burst(e.x, e.y, 80, 520, 1, 5, ELITE_COLOR, true);
          fx.pop(e.x, e.y, 120, 0.4, ELITE_COLOR, this.flashEnabled ? 0.8 : 0.35);
          break;
        case "hurt":
          fx.burst(e.x, e.y, 18, 300, 0.4, 4, HURT_COLOR, false, true);
          this.hurt = 1;
          this.trauma = Math.min(1, this.trauma + 0.45);
          break;
        case "pickup":
          fx.burst(e.x, e.y, 2, 90, 0.25, 2.5, PICKUP_COLOR);
          break;
        case "levelup":
          fx.burst(world.player.x, world.player.y, 60, 420, 0.7, 4.5, PLAYER_COLOR);
          fx.wave(world.player.x, world.player.y, 10, 170, 0.5, 6, PLAYER_COLOR);
          break;
        case "drop": {
          const color = PICKUP_BGR[e.kind as PickupKind] ?? WHITE;
          fx.wave(e.x, e.y, 110, 24, 0.45, 4, color);
          fx.pop(e.x, e.y, 70, 0.45, color, this.flashEnabled ? 0.8 : 0.4);
          fx.burst(e.x, e.y, 14, 170, 0.5, 3, color);
          break;
        }
        case "collect":
          this.collect(e.x, e.y, e.kind as PickupKind);
          break;
        case "bossSpawn":
          fx.burst(e.x, e.y, 90, 500, 0.9, 6, KILL_COLORS.boss);
          fx.wave(e.x, e.y, 520, 80, 0.7, 10, WARN_COLOR);
          fx.wave(e.x, e.y, 360, 80, 0.5, 6, WARN_HOT);
          fx.wave(e.x, e.y, 70, 420, 0.9, 5, WHITE);
          fx.pop(e.x, e.y, 260, 0.6, WARN_COLOR, this.flashEnabled ? 0.8 : 0.3);
          this.intro = INTRO_SECONDS;
          this.trauma = Math.min(1, this.trauma + 0.6);
          break;
        case "bossShield":
          if (world.boss) this.armour.shed(world, world.boss, world.time, fx, this.flashEnabled);
          fx.wave(e.x, e.y, 60, 320, 0.5, 9, SHIELD_COLOR);
          fx.wave(e.x, e.y, 40, 220, 0.4, 4, WHITE);
          this.trauma = Math.min(1, this.trauma + 0.5);
          break;
        case "bossAttack":
          this.trauma = Math.min(1, this.trauma + 0.5);
          break;
        case "death": {
          const { ship } = world.loadout;
          const scale = (world.player.radius * SHIP_SCALE) / BASE.player;
          const heading = Math.atan2(world.player.faceY, world.player.faceX);
          this.debris.break(this.shipPieces[ship], e.x, e.y, scale, heading, 130, 1.3);
          fx.burst(e.x, e.y, 140, 440, 1.4, 6, PLAYER_COLOR);
          fx.burst(e.x, e.y, 40, 200, 1.1, 5, HURT_COLOR);
          this.trauma = 1;
          this.hurt = 1;
          break;
        }
        case "win":
          fx.burst(world.player.x, world.player.y, 160, 520, 1.6, 5, PLAYER_COLOR);
          break;
        default:
          break;
      }
    }
  }

  /** A regular enemy came apart: its shape flashes outwards, then breaks into pieces. */
  private killed(world: World, x: number, y: number, kind: keyof typeof KILL_COLORS): void {
    if (!this.visible(x, y, 60)) return;
    const fx = this.effects;
    const color = KILL_COLORS[kind] ?? KILL_COLORS.drifter;
    const heavy = kind === "bulwark";
    if (kind !== "boss") {
      const set = this.atlas[kind] ?? this.atlas.drifter;
      fx.echo(this.flashEnabled ? set.flash : set.normal, x, y, ENEMY_KINDS[kind].radius / BASE.enemy);
    }
    // Over budget, the echo alone says it died.
    if (!heavy && !this.deaths.take()) return;
    fx.pop(x, y, heavy ? 60 : 30, 0.22, color, this.flashEnabled ? 0.8 : 0.35);
    fx.burst(x, y, heavy ? 8 : 4, 320, 0.3, 4, color, true);
    // Pieces take the place of the slow sparks, unless the screen is already busy.
    const pieces = this.enemyPieces.get(kind);
    const busy = world.enemies.count > PART_LIMIT || fx.load > DEBRIS_MAX_LOAD;
    if (pieces && !busy) {
      const scale = ENEMY_KINDS[kind].radius / BASE.enemy;
      this.debris.break(pieces, x, y, scale, Math.random() * TAU, heavy ? 260 : 210, heavy ? 0.55 : 0.4);
    }
    if (heavy || busy) fx.burst(x, y, heavy ? 6 : 3, 170, 0.45, 3.2, color);
    if (heavy) fx.wave(x, y, 10, 70, 0.3, 4, color);
  }

  private bossDown(x: number, y: number): void {
    const fx = this.effects;
    fx.burst(x, y, 220, 620, 1.3, 7, KILL_COLORS.boss);
    fx.burst(x, y, 80, 360, 1, 6, WARN_HOT, true);
    fx.pop(x, y, 320, 0.8, WARN_HOT, this.flashEnabled ? 0.9 : 0.35);
    fx.wave(x, y, 40, 520, 0.9, 14, KILL_COLORS.boss);
    fx.wave(x, y, 20, 320, 0.6, 7, WHITE);
    this.trauma = 1;
    this.intro = 0;
    this.aftershocks = AFTERSHOCKS;
    this.aftershockT = AFTERSHOCK_GAP;
    this.aftershockX = x;
    this.aftershockY = y;
  }

  private updateAftershocks(dt: number): void {
    if (this.aftershocks <= 0) return;
    this.aftershockT -= dt;
    if (this.aftershockT > 0) return;
    this.aftershockT += AFTERSHOCK_GAP;
    this.aftershocks--;
    const fx = this.effects;
    const x = this.aftershockX + (Math.random() - 0.5) * 150;
    const y = this.aftershockY + (Math.random() - 0.5) * 150;
    fx.burst(x, y, 30, 380, 0.6, 5, WARN_HOT, true);
    fx.pop(x, y, 90, 0.25, KILL_COLORS.boss, this.flashEnabled ? 0.8 : 0.3);
    fx.wave(x, y, 6, 110, 0.35, 5, KILL_COLORS.boss);
    this.trauma = Math.min(1, this.trauma + 0.25);
  }

  enraged(world: World): void {
    const boss = world.boss;
    if (!boss) return;
    const color = world.loadout.stage === "rift" ? RIFT_COLOR : WARN_COLOR;
    this.effects.wave(boss.x, boss.y, boss.radius, 440, 0.6, 12, color);
    this.effects.wave(boss.x, boss.y, boss.radius, 300, 0.45, 5, WHITE);
    this.effects.burst(boss.x, boss.y, 90, 560, 0.7, 5.5, color, true);
    this.trauma = Math.min(1, this.trauma + 0.6);
  }

  /** Turns the additive effects down when they would compete with what has to be read. */
  private dimEffects(world: World, dt: number): void {
    const boss = world.boss;
    const attacking = boss !== null && !boss.dead && boss.phase !== "chase" && boss.phase !== "recover";
    const target = effectOpacity(this.effects.load, attacking);
    const view = this.fx.view;
    view.alpha += (target - view.alpha) * (1 - Math.exp(-8 * dt));
  }

  private ghost(x: number, y: number, angle: number, life: number, color: number): void {
    const g = this.ghosts[this.nextGhost];
    this.nextGhost = (this.nextGhost + 1) % GHOSTS;
    g.x = x;
    g.y = y;
    g.angle = angle;
    g.life = life;
    g.color = color;
  }

  private dashed(x: number, y: number, tx: number, ty: number, ship: string, world: World): void {
    const fx = this.effects;
    const angle = Math.atan2(world.player.faceY, world.player.faceX);
    if (ship === "wisp") {
      // The afterimage stays where it was, fading out along the way to the new spot.
      for (let i = 0; i < 5; i++) {
        const k = i / 5;
        this.ghost(x + (tx - x) * k, y + (ty - y) * k, angle, GHOST_LIFE * (1.4 - k), BLINK_COLOR);
      }
      fx.wave(x, y, 34, 4, 0.25, 4, BLINK_COLOR);
      fx.wave(tx, ty, 4, 46, 0.3, 4, BLINK_COLOR);
      fx.burst(tx, ty, 16, 240, 0.35, 3.2, BLINK_COLOR, true);
      if (this.flashEnabled) fx.pop(tx, ty, 70, 0.25, BLINK_COLOR, 0.8);
      this.lagX += x - tx;
      this.lagY += y - ty;
      this.trailStale = true;
    } else if (ship === "bastion") {
      fx.wave(x, y, 10, 60, 0.3, 5, SLAM_COLOR);
      fx.burst(x, y, 14, 220, 0.4, 3.5, SLAM_COLOR);
    } else {
      fx.burst(x, y, 12, 260, 0.3, 3, PLAYER_COLOR, true);
    }
  }

  private drawGhosts(world: World, alpha: number, dt: number): void {
    const p = world.player;
    // Spark leaves copies of itself behind while it rushes.
    if (dt > 0 && world.status === "playing" && world.loadout.ship === "spark" && world.dash.ticks > 0) {
      this.ghost(
        p.px + (p.x - p.px) * alpha,
        p.py + (p.y - p.py) * alpha,
        Math.atan2(p.faceY, p.faceX),
        GHOST_LIFE * 0.6,
        PLAYER_COLOR,
      );
    }
    const scale = (p.radius * SHIP_SCALE) / BASE.player;
    const hull = this.atlas.ships[world.loadout.ship];
    const strength = this.flashEnabled ? 1 : 0.6;
    for (const g of this.ghosts) {
      if (g.life <= 0) continue;
      this.fx.push(hull, g.x, g.y, scale, scale, g.angle, g.color, Math.min(1, g.life / GHOST_LIFE) * strength);
      g.life -= dt;
    }
  }

  private collect(x: number, y: number, kind: PickupKind): void {
    const fx = this.effects;
    const color = PICKUP_BGR[kind] ?? WHITE;
    fx.burst(x, y, 30, 340, 0.55, 4, color);
    fx.pop(x, y, 90, 0.35, color, this.flashEnabled ? 0.8 : 0.35);
    switch (kind) {
      case "bomb":
        fx.wave(x, y, 0, BOMB_RADIUS, 0.65, 34, color);
        fx.wave(x, y, 0, BOMB_RADIUS, 0.8, 10, WHITE);
        fx.wave(x, y, 0, BOMB_RADIUS * 0.7, 0.55, 12, WARN_HOT);
        fx.burst(x, y, 140, 1500, 0.7, 7, color, true);
        if (this.flashEnabled) fx.pop(x, y, 560, 0.45, color, 0.7);
        this.trauma = 1;
        break;
      case "magnet":
        // Closing rings read as "everything comes to you".
        fx.wave(x, y, 620, 20, 0.6, 7, color);
        fx.wave(x, y, 420, 20, 0.45, 4, color);
        break;
      case "stasis":
        fx.wave(x, y, 0, 800, 0.7, 12, color);
        fx.burst(x, y, 60, 800, 0.8, 4, color, true);
        break;
      default:
        fx.wave(x, y, 10, 120, 0.4, 6, color);
        break;
    }
  }

  private updateCamera(world: World, alpha: number, dt: number): void {
    const { width, height } = this.app.screen;
    const scale = height / VIEW_HEIGHT;
    const p = world.player;
    const catchUp = Math.exp(-14 * dt);
    this.lagX *= catchUp;
    this.lagY *= catchUp;
    this.camX = p.px + (p.x - p.px) * alpha + this.lagX;
    this.camY = p.py + (p.y - p.py) * alpha + this.lagY;
    this.halfW = width / scale / 2;
    this.halfH = VIEW_HEIGHT / 2;

    // Lean towards an arriving boss. It is camera motion, so it follows the shake setting.
    this.intro = Math.max(0, this.intro - dt);
    const boss = world.boss;
    if (this.intro > 0 && boss && this.shakeEnabled) {
      const dx = boss.x - this.camX;
      const dy = boss.y - this.camY;
      const far = Math.hypot(dx, dy) || 1;
      const lean = (Math.min(INTRO_PAN, far * 0.35) * introPan(1 - this.intro / INTRO_SECONDS)) / far;
      this.camX += dx * lean;
      this.camY += dy * lean;
    }

    this.trauma = Math.max(0, this.trauma - dt * 1.8);
    const shake = this.shakeEnabled ? this.trauma * this.trauma * SHAKE_UNITS : 0;
    const sx = shake * (Math.random() * 2 - 1);
    const sy = shake * (Math.random() * 2 - 1);
    this.camera.scale.set(scale);
    this.camera.position.set(width / 2 - (this.camX + sx) * scale, height / 2 - (this.camY + sy) * scale);
    this.overlay.scale.set(scale);
    this.overlay.position.set(width / 2 - this.camX * scale, height / 2 - this.camY * scale);
    this.parallax.update(width, height, this.camX + sx, this.camY + sy, scale);
    this.shade.width = width;
    this.shade.height = height;

    const frost = Math.min(1, Math.max(0, world.buffs.stasis));
    this.frost.visible = frost > 0.005;
    this.frost.alpha = frost * 0.65;
    this.frost.width = width;
    this.frost.height = height;

    this.hurt = Math.max(0, this.hurt - dt * 2.5);
    const flash = this.flashEnabled ? this.hurt * 0.35 : 0;
    this.vignette.visible = flash > 0.005;
    this.vignette.alpha = flash;
    this.vignette.width = width;
    this.vignette.height = height;
  }

  private visible(x: number, y: number, margin: number): boolean {
    return Math.abs(x - this.camX) < this.halfW + margin && Math.abs(y - this.camY) < this.halfH + margin;
  }

  private drawGems(world: World, alpha: number): void {
    const { items, count } = world.gems;
    const { gem, gemBig } = this.atlas;
    for (let i = 0; i < count; i++) {
      const g = items[i];
      if (g.dead) continue;
      const x = g.px + (g.x - g.px) * alpha;
      const y = g.py + (g.y - g.py) * alpha;
      if (!this.visible(x, y, 40)) continue;
      const big = g.value >= 5;
      const scale = Math.min(11, 4 + Math.log2(1 + g.value) * 1.5) / BASE.gem;
      const mx = g.x - g.px;
      const my = g.y - g.py;
      if (g.pulled && mx * mx + my * my > 4) {
        // Stretched along its flight path.
        this.gems.push(big ? gemBig : gem, x, y, scale * 0.75, scale * 1.7, Math.atan2(my, mx) + Math.PI / 2, WHITE, 1);
        continue;
      }
      // Phase from position, so neighbours don't pulse in step.
      const pulse = scale * (1 + 0.12 * Math.sin(this.clock * 4 + g.x * 0.13 + g.y * 0.07));
      this.gems.push(big ? gemBig : gem, x, y, pulse, pulse, 0, WHITE, 1);
    }
  }

  private drawEnemies(world: World, alpha: number): void {
    const { items, count } = world.enemies;
    const atlas = this.atlas;
    const time = this.spin;
    const frozen = world.buffs.stasis > 0;
    const player = world.player;
    const pose = this.pose;
    const crowded = count > PART_LIMIT;
    for (let i = 0; i < count; i++) {
      const e = items[i];
      if (e.dead) continue;
      const x = e.px + (e.x - e.px) * alpha;
      const y = e.py + (e.y - e.py) * alpha;

      if (e.kind === "boss") {
        this.drawBoss(world, e, x, y);
        continue;
      }
      if (e.elite && !this.visible(x, y, e.radius)) {
        const angle = Math.atan2(y - this.camY, x - this.camX);
        const { ax, ay } = this.edgePoint(x, y);
        const ring = 16 / BASE.pickupRing;
        const icon = 9 / BASE.enemy;
        const tip = 15 / BASE.arrow;
        this.arrows.push(atlas.pickupRing, ax, ay, ring, ring, this.clock * 2, ELITE_COLOR, 1);
        this.arrows.push(atlas[e.kind].normal, ax, ay, icon, icon, 0, WHITE, 1);
        this.arrows.push(
          atlas.arrow,
          ax + Math.cos(angle) * 27,
          ay + Math.sin(angle) * 27,
          tip,
          tip,
          angle,
          ELITE_COLOR,
          1,
        );
      }
      // Before culling: the landing spot can be on screen when the blinker is not.
      if (e.phase === "blinkWindup") this.drawLanding(e, x, y);
      // Wide margin: an off-screen dart's aim line can reach the view.
      let margin = e.kind === "herald" ? HERALD_RADIUS : 60;
      if (e.phase === "windup" || e.phase === "aim") margin = 260;
      else if (e.phase === "fuse") margin = burstRadius(e);
      else if (e.phase === "pullWindup" || e.phase === "pull") margin = PULL_RADIUS;
      if (!this.visible(x, y, margin)) continue;

      let set: EnemyTextures;
      let rotation = 0;
      let scale = e.radius / BASE.enemy;
      if (e.kind === "dart") {
        set = atlas.dart;
        let dx = e.x - e.px;
        let dy = e.y - e.py;
        if (e.phase === "windup") {
          dx = e.dirX;
          dy = e.dirY;
        } else if (dx * dx + dy * dy < 1e-4) {
          dx = player.x - e.x;
          dy = player.y - e.y;
        }
        rotation = Math.atan2(dy, dx);
        if (e.phase === "windup") {
          const t = progress(e);
          const pulse = this.flashEnabled ? 0.5 + 0.5 * Math.sin(this.clock * TAU * 4) : 1;
          scale *= 1.15 + 0.25 * t;
          this.warnings.segment(
            atlas.line,
            x,
            y,
            x + e.dirX * (60 + 140 * t),
            y + e.dirY * (60 + 140 * t),
            2.5,
            WARN_HOT,
            0.45 + 0.4 * t * (0.6 + 0.4 * pulse),
          );
          this.enemies.push(atlas.halo, x, y, e.radius / 30, e.radius / 30, 0, bgr(0xff9030), 0.5 + 0.3 * pulse);
        }
      } else if (e.kind === "bulwark") {
        set = atlas.bulwark;
        rotation = time * 0.4 + e.id;
      } else if (e.kind === "spitter") {
        set = atlas.spitter;
        rotation = e.phase === "aim" ? Math.atan2(e.dirY, e.dirX) : Math.atan2(player.y - e.y, player.x - e.x);
        if (e.phase === "aim") this.drawAim(e, x, y);
      } else if (e.kind === "cluster") {
        set = atlas.cluster;
        rotation = time * 0.7 + e.id;
      } else if (e.kind === "shard") {
        set = atlas.shard;
        rotation = time * 4 + e.id;
      } else if (e.kind === "herald") {
        set = atlas.herald;
        rotation = time * 0.9 + e.id;
        const beat = this.flashEnabled ? 0.5 + 0.5 * Math.sin(this.clock * 4 + e.id) : 0.5;
        this.warnings.circle(atlas.line, x, y, HERALD_RADIUS, 2, KILL_COLORS.herald, 0.16 + 0.14 * beat);
      } else if (e.kind === "blinker") {
        set = atlas.blinker;
        rotation = time * 2 + e.id;
        // Flickers out as it prepares to jump.
        if (e.phase === "blinkWindup") scale *= 1 - 0.45 * progress(e);
      } else if (e.kind === "burster") {
        set = atlas.burster;
        rotation = time * 0.8 + e.id;
        if (e.phase === "fuse") {
          this.drawFuse(e, x, y);
          scale *= 1 + 0.35 * progress(e);
        }
      } else if (e.kind === "siphon") {
        set = atlas.siphon;
        rotation = -time * 1.5 - e.id;
        if (e.phase === "pullWindup" || e.phase === "pull") this.drawPull(e, x, y);
      } else {
        set = atlas.drifter;
        rotation = time * 1.2 + e.id;
      }

      if (e.elite) {
        const pulse = 0.5 + 0.5 * Math.sin(this.clock * 4);
        const glow = (e.radius * 2.6) / BASE.glow;
        const ring = (e.radius * (1.5 + 0.08 * pulse)) / BASE.pickupRing;
        this.enemies.push(atlas.glow, x, y, glow, glow, 0, ELITE_COLOR, 0.4 + 0.2 * pulse);
        this.enemies.push(atlas.pickupRing, x, y, ring, ring, this.clock * 1.5, ELITE_COLOR, 1);
      }
      // A white flash right beside the ship would hide it.
      const bright = this.flashEnabled && (x - player.x) ** 2 + (y - player.y) ** 2 > SOFT_FLASH_RADIUS ** 2;
      enemyPose(pose, e.kind, e.phase, progress(e), time, e.id);
      const tint = e.slow > 0 ? SLOWED_TINT : WHITE;
      // Shut jaws look like the whole crescent, so a spitter only needs them while it shoots.
      const jointed =
        (e.elite || !crowded) &&
        (e.kind === "spitter"
          ? pose.partAngle > 0
          : e.kind === "drifter" || e.kind === "bulwark" || e.kind === "herald" || e.kind === "siphon");
      if (jointed) set = atlas.shells[e.kind as PartKind];
      const state = e.flash > 0 ? (bright ? "flash" : "soft") : frozen ? "ice" : "normal";
      this.enemies.push(set[state], x, y, scale * pose.sx, scale * pose.sy, rotation, tint, 1);
      if (jointed) {
        const part = atlas.parts[e.kind as PartKind][state];
        if (e.kind === "spitter") {
          this.enemies.push(part, x, y, scale, scale, rotation + pose.partAngle, tint, 1);
          this.enemies.push(part, x, y, scale, -scale, rotation - pose.partAngle, tint, 1);
        } else {
          const size = scale * pose.partScale;
          this.enemies.push(part, x, y, size, size, pose.partAngle, tint, 1);
        }
      }
      // Only the tough ones, and only once hurt; elites wear theirs from the start.
      if (this.barsEnabled && e.elite) this.drawBar(x, y - e.radius * 1.5 - 8, e.radius * 2.4, e.hp / e.maxHp);
      else if (
        this.barsEnabled &&
        (e.kind === "bulwark" || e.kind === "cluster" || e.kind === "herald" || e.kind === "siphon") &&
        e.hp < e.maxHp
      )
        this.drawBar(x, y - e.radius - 9, e.radius * 1.8, e.hp / e.maxHp);
    }
  }

  /** Spitter telegraph: a line along the shot's path that grows until it fires. */
  private drawAim(e: Enemy, x: number, y: number): void {
    const t = progress(e);
    const reach = 90 + 290 * t;
    this.warnings.segment(
      this.atlas.line,
      x,
      y,
      x + e.dirX * reach,
      y + e.dirY * reach,
      2.5,
      KILL_COLORS.spitter,
      0.35 + 0.5 * t,
    );
    this.enemies.push(this.atlas.halo, x, y, e.radius / 30, e.radius / 30, 0, KILL_COLORS.spitter, 0.4 + 0.5 * t);
  }

  /** Blinker telegraph: a closing ring where it will appear, tied to it by a faint line. */
  private drawLanding(e: Enemy, x: number, y: number): void {
    const { dirX, dirY } = e;
    if (!this.visible(dirX, dirY, 60)) return;
    const t = progress(e);
    const { line } = this.atlas;
    this.warnings.circle(line, dirX, dirY, e.radius + 4, 3, KILL_COLORS.blinker, 0.9);
    this.warnings.circle(line, dirX, dirY, e.radius + 4 + 34 * (1 - t), 2, KILL_COLORS.blinker, 0.4 + 0.5 * t);
    this.warnings.segment(line, x, y, dirX, dirY, 1.5, KILL_COLORS.blinker, 0.2 + 0.2 * t);
  }

  /** Burster telegraph: its blast radius, filling until it goes off. */
  private drawFuse(e: Enemy, x: number, y: number): void {
    const t = progress(e);
    const radius = burstRadius(e);
    const fill = (radius * t) / BASE.disc;
    this.warnings.push(this.atlas.disc, x, y, fill, fill, 0, KILL_COLORS.burster, 0.22);
    this.warnings.circle(this.atlas.line, x, y, radius, 2.5, KILL_COLORS.burster, 0.55 + 0.4 * t);
  }

  /** Siphon: rings closing in on it, faint while it warns and bright while it drags. */
  private drawPull(e: Enemy, x: number, y: number): void {
    const { line } = this.atlas;
    const pulling = e.phase === "pull";
    this.warnings.circle(line, x, y, PULL_RADIUS, 2, KILL_COLORS.siphon, pulling ? 0.55 : 0.2 + 0.4 * progress(e));
    for (let i = 0; i < 2; i++) {
      const k = (this.spin * (pulling ? 1.4 : 0.6) + i / 2) % 1;
      const radius = e.radius + (PULL_RADIUS - e.radius) * (1 - k);
      this.warnings.circle(line, x, y, radius, pulling ? 3 : 1.5, KILL_COLORS.siphon, (pulling ? 0.6 : 0.25) * k);
    }
  }

  private drawBar(x: number, y: number, width: number, left: number): void {
    const { solid } = this.atlas;
    const fill = width * Math.max(0, left);
    this.bars.push(solid, x, y, (width + 3) / SOLID_SIZE, 7 / SOLID_SIZE, 0, BAR_BACK, 0.9);
    this.bars.push(
      solid,
      x - (width - fill) / 2,
      y,
      fill / SOLID_SIZE,
      4 / SOLID_SIZE,
      0,
      left > 0.35 ? BAR_FILL : WARN_HOT,
      1,
    );
  }

  /** Stasis does not stop the boss, so it keeps its colours and keeps turning. */
  private drawBoss(world: World, e: Enemy, x: number, y: number): void {
    const atlas = this.atlas;
    const time = this.lastTime;
    const rift = world.loadout.stage === "rift";
    const matriarch = !rift && world.loadout.boss === "matriarch";
    const set = rift ? atlas.sunderer : matriarch ? atlas.matriarch : atlas.boss;
    const core = rift ? atlas.sundererCore : matriarch ? atlas.matriarchCore : atlas.bossCore;
    const t = progress(e);

    if (e.phase === "cleaveWindup" || e.phase === "cleaveEcho") {
      const spokes = cleaveSpokes(e);
      const base = Math.atan2(e.dirY, e.dirX);
      for (let i = 0; i < spokes; i++) {
        const a = base + (i / spokes) * TAU;
        this.drawLane(x, y, Math.cos(a), Math.sin(a), CLEAVE_HALF_WIDTH, t, CLEAVE_LENGTH);
      }
    } else if (e.phase === "collapse") {
      const filled = collapseProgress(e);
      const radius = (COLLAPSE_RADIUS * filled) / BASE.disc;
      this.warnings.push(atlas.disc, e.dirX, e.dirY, radius, radius, 0, RIFT_COLOR, 0.2);
      this.warnings.circle(atlas.line, e.dirX, e.dirY, COLLAPSE_RADIUS, 3, RIFT_COLOR, 0.6 + 0.35 * filled);
    } else if (e.phase === "chargeWindup") {
      this.drawLane(x, y, e.dirX, e.dirY, e.radius, t);
    } else if (e.phase === "novaWindup" || e.phase === "broodWindup" || e.phase === "spiralWindup") {
      const reach = e.radius + NOVA_REACH;
      const radius = e.radius + NOVA_REACH * t;
      const scale = radius / BASE.disc;
      this.warnings.push(atlas.disc, x, y, scale, scale, 0, WARN_COLOR, 0.12 + 0.14 * t);
      this.warnings.circle(atlas.line, x, y, reach, 2, WARN_COLOR, 0.45);
      this.warnings.circle(atlas.line, x, y, radius, 4, WARN_HOT, 0.95);
    }

    if (!this.visible(x, y, e.radius * 2)) return;
    if (world.guard.shield > 0) {
      const radius = e.radius * 1.25;
      const scale = radius / BASE.disc;
      this.warnings.push(atlas.disc, x, y, scale, scale, 0, SHIELD_COLOR, 0.18);
      this.warnings.circle(atlas.line, x, y, radius, 5, SHIELD_COLOR, 0.9);
    }
    const texture = e.flash > 0 ? (this.flashEnabled ? set.flash : set.soft) : set.normal;
    // A flash on every hit would strobe something this big, so it is blended over the normal shape.
    // Arrives oversized and settles: never drawn smaller than its hitbox.
    const arriving = Math.max(0, (this.intro - INTRO_SECONDS * 0.6) / (INTRO_SECONDS * 0.4));
    const scale = (e.radius / BASE.boss) * (1 + 0.7 * arriving * arriving);
    const rotation = time * 0.5;
    this.boss.push(set.normal, x, y, scale, scale, rotation, WHITE, 1);
    this.armour.drawCore(world, this.boss, atlas, core, e, x, y, scale, time, this.clock, this.flashEnabled);
    if (e.flash > 0) this.boss.push(texture, x, y, scale, scale, rotation, WHITE, this.flashEnabled ? 0.45 : 0.25);
    this.armour.draw(world, e, x, y, scale, time, t, this.flashEnabled);
  }

  /** Dash warning: a lane along (dx, dy) that fills up as the windup runs out. */
  private drawLane(x: number, y: number, dx: number, dy: number, half: number, t: number, length = LANE_LENGTH): void {
    const { solid, line } = this.atlas;
    const layer = this.warnings;
    const angle = Math.atan2(dy, dx);
    const width = (half * 2) / SOLID_SIZE;
    const filled = length * t;
    layer.push(
      solid,
      x + (dx * length) / 2,
      y + (dy * length) / 2,
      length / SOLID_SIZE,
      width,
      angle,
      WARN_COLOR,
      0.14,
    );
    layer.push(
      solid,
      x + (dx * filled) / 2,
      y + (dy * filled) / 2,
      filled / SOLID_SIZE,
      width,
      angle,
      WARN_COLOR,
      0.28,
    );
    const ox = -dy * half;
    const oy = dx * half;
    const ex = x + dx * length;
    const ey = y + dy * length;
    layer.segment(line, x + ox, y + oy, ex + ox, ey + oy, 3, WARN_COLOR, 0.95);
    layer.segment(line, x - ox, y - oy, ex - ox, ey - oy, 3, WARN_COLOR, 0.95);
    layer.segment(line, ex + ox, ey + oy, ex - ox, ey - oy, 3, WARN_COLOR, 0.95);
    const fx = x + dx * filled;
    const fy = y + dy * filled;
    layer.segment(line, fx + ox, fy + oy, fx - ox, fy - oy, 4, WARN_HOT, 1);
  }

  private novaBlast(x: number, y: number, radius: number): void {
    const fx = this.effects;
    fx.pop(x, y, radius, 0.35, NOVA_COLOR, this.flashEnabled ? 0.85 : 0.3);
    fx.wave(x, y, 20, radius, 0.35, 18, NOVA_COLOR);
    fx.wave(x, y, 10, radius * 0.7, 0.5, 7, WHITE);
    fx.burst(x, y, 60, 700, 0.45, 5, NOVA_COLOR, true);
    this.trauma = Math.min(1, this.trauma + 0.4);
  }

  private railShot(x: number, y: number, tx: number, ty: number, width: number): void {
    const fx = this.effects;
    fx.beam(x, y, tx, ty, width * 1.3, RAIL_COLOR);
    fx.burst(x, y, 24, 420, 0.3, 4, RAIL_COLOR, true);
    fx.wave(x, y, 60, 6, 0.2, 5, WHITE);
    this.trauma = Math.min(1, this.trauma + 0.25);
  }

  /** Nova gathering light, and the Railgun's sight narrowing onto its target. */
  private drawCharges(world: World, alpha: number): void {
    if (world.status === "lost") return;
    const p = world.player;
    const x = p.px + (p.x - p.px) * alpha;
    const y = p.py + (p.y - p.py) * alpha;
    const { line, glow } = this.atlas;
    for (const w of world.weapons) {
      if (w.evolved === "nova") {
        const full = NOVA.cooldown * world.stats.cooldownMul;
        const t = Math.min(1, Math.max(0, 1 - w.timer / full));
        const size = (20 + 50 * t * t) / BASE.glow;
        this.fx.push(glow, x, y, size, size, 0, NOVA_COLOR, 0.15 + 0.5 * t * t);
        // Over the last third a ring closes in on the ship.
        if (t < 0.65) continue;
        const k = (t - 0.65) / 0.35;
        this.fx.circle(line, x, y, NOVA.radius * (1 - k) + 30, 2 + 4 * k, NOVA_COLOR, 0.15 + 0.6 * k);
      } else if (w.evolved === "railgun" && w.sweep) {
        const t = 1 - w.sweep / RAILGUN.charge;
        const angle = w.sweepAngle!;
        const spread = 60 * (1 - t);
        const ex = x + Math.cos(angle) * RAILGUN.range;
        const ey = y + Math.sin(angle) * RAILGUN.range;
        const ox = -Math.sin(angle) * spread;
        const oy = Math.cos(angle) * spread;
        this.fx.segment(line, x, y, ex + ox, ey + oy, 1 + 3 * t, RAIL_COLOR, 0.2 + 0.5 * t);
        this.fx.segment(line, x, y, ex - ox, ey - oy, 1 + 3 * t, RAIL_COLOR, 0.2 + 0.5 * t);
        const size = (16 + 40 * t) / BASE.glow;
        this.fx.push(glow, x, y, size, size, 0, RAIL_COLOR, 0.3 + 0.6 * t);
      }
    }
  }

  private drawRings(world: World, alpha: number): void {
    const { items, count } = world.rings;
    for (let i = 0; i < count; i++) {
      const r = items[i];
      if (r.dead) continue;
      const radius = r.prevRadius + (r.radius - r.prevRadius) * alpha;
      if (radius <= 1) continue;
      const fade = 1 - 0.65 * Math.min(1, radius / Math.max(1, r.maxRadius));
      if (!r.undertow) {
        // Thick while it hits at full strength, thin once it has spent itself.
        const near = radius <= r.maxRadius * PULSE_CORE;
        this.fx.circle(this.atlas.line, r.x, r.y, radius, near ? 6 : 3, RING_COLOR, 0.75 * fade);
        continue;
      }
      // A double crest, gold on the way back.
      const color = r.returning ? UNDERTOW_BACK : UNDERTOW_COLOR;
      this.fx.circle(this.atlas.line, r.x, r.y, radius, 7, color, 0.8);
      this.fx.circle(this.atlas.line, r.x, r.y, Math.max(1, radius + (r.returning ? 18 : -18)), 3, color, 0.4);
    }
  }

  /** Drawn from the weapon's state, as the beam lasts many frames. */
  private drawDaybreak(world: World, alpha: number): void {
    for (const w of world.weapons) {
      if (w.evolved !== "daybreak" || !w.sweep || world.status === "lost") continue;
      const p = world.player;
      const x = p.px + (p.x - p.px) * alpha;
      const y = p.py + (p.y - p.py) * alpha;
      const beams = 1 + world.stats.extraProjectiles;
      // The stored angle is where the sweep goes next.
      const head = w.sweepAngle! - DAYBREAK_TURN * (2 - alpha);
      const turned = (DAYBREAK.ticks - w.sweep) * DAYBREAK_TURN;
      const { line } = this.atlas;
      // It sweeps the whole view over and over, so it stays faint, and fainter the more beams pass.
      const dim = (this.flashEnabled ? 1 : 0.6) / Math.sqrt(beams);
      for (let i = 0; i < beams; i++) {
        const angle = head + (i / beams) * TAU;
        for (let g = 0; g <= DAYBREAK_GHOSTS; g++) {
          const back = g * 0.09;
          if (back > turned) break;
          const cos = Math.cos(angle - back);
          const sin = Math.sin(angle - back);
          const ex = x + cos * BEAM_LENGTH;
          const ey = y + sin * BEAM_LENGTH;
          const k = 1 - g / (DAYBREAK_GHOSTS + 1);
          if (g > 0) {
            this.fx.segment(line, x, y, ex, ey, DAYBREAK.width * 0.6 * k, DAY_COLOR, 0.08 * k * dim);
            continue;
          }
          // Brighter only where it burns at full strength.
          const nx = x + cos * DAYBREAK_FADE.core;
          const ny = y + sin * DAYBREAK_FADE.core;
          this.fx.segment(line, x, y, ex, ey, DAYBREAK.width * 0.3, DAY_COLOR, 0.22 * dim);
          this.fx.segment(line, x, y, nx, ny, DAYBREAK.width * 0.55, DAY_COLOR, 0.4 * dim);
          this.fx.segment(line, x, y, nx, ny, DAYBREAK.width * 0.15, DAY_CORE, 0.7 * dim);
        }
      }
    }
  }

  private drawMotes(world: World): void {
    const spanX = this.halfW * 2 + 120;
    const spanY = this.halfH * 2 + 120;
    const frozen = world.buffs.stasis > 0;
    const color = frozen ? ICE_COLOR : MOTE_COLOR;
    const m = this.moteData;
    for (let i = 0; i < MOTES * 5; i += 5) {
      // Scrolls slightly faster than the floor, wrapped around the view.
      let x = (m[i] + m[i + 2] * this.drift - this.camX * 0.25) % spanX;
      let y = (m[i + 1] + m[i + 3] * this.drift - this.camY * 0.25) % spanY;
      if (x < 0) x += spanX;
      if (y < 0) y += spanY;
      const scale = m[i + 4] / BASE.spark;
      this.motes.push(
        this.atlas.spark,
        this.camX + x - spanX / 2,
        this.camY + y - spanY / 2,
        scale,
        scale,
        0,
        color,
        frozen ? 0.6 : 0.35,
      );
    }
  }

  private drawTrail(world: World, alpha: number, dt: number): void {
    if (world.status === "lost") return;
    const p = world.player;
    const trail = TRAILS[world.loadout.ship];
    const color = bgr(trail.color);
    const x = p.px + (p.x - p.px) * alpha - p.faceX * p.radius * trail.back;
    const y = p.py + (p.y - p.py) * alpha - p.faceY * p.radius * trail.back;
    const t = this.trail;
    if (this.trailStale) {
      for (let i = 0; i < TRAIL_POINTS; i++) {
        t[i * 2] = x;
        t[i * 2 + 1] = y;
      }
      this.trailStale = false;
    }
    this.trailTimer += dt;
    if (this.trailTimer >= DT) {
      this.trailTimer %= DT;
      this.trailHead = (this.trailHead + 1) % TRAIL_POINTS;
      t[this.trailHead * 2] = x;
      t[this.trailHead * 2 + 1] = y;
      if (world.status === "playing" && (p.x !== p.px || p.y !== p.py))
        this.effects.burst(x, y, 1, 45, 0.35, 2.4, color);
    }
    let ax = x;
    let ay = y;
    for (let i = 0; i < trail.points; i++) {
      const j = (this.trailHead - i + TRAIL_POINTS) % TRAIL_POINTS;
      const bx = t[j * 2];
      const by = t[j * 2 + 1];
      const k = 1 - i / trail.points;
      const length = Math.hypot(bx - ax, by - ay);
      if (length > 0) {
        // Unit normal, for ribbons that run beside the path.
        const nx = (ay - by) / length;
        const ny = (bx - ax) / length;
        const sway = trail.weave * Math.sin(this.clock * 14 - i * 0.8);
        for (const strand of trail.strands) {
          const off = strand.offset + Math.sign(strand.offset) * sway;
          const ox = nx * off;
          const oy = ny * off;
          this.fx.segment(
            this.atlas.line,
            ax + ox,
            ay + oy,
            bx + ox,
            by + oy,
            strand.width * k,
            color,
            trail.alpha * k,
          );
        }
      }
      ax = bx;
      ay = by;
    }
  }

  /** Surge: a gold glow with spinning spokes around the player, blinking as it runs out. */
  private drawAura(world: World, alpha: number, dt: number): void {
    const left = world.buffs.surge;
    if (left <= 0 || world.status === "lost") return;
    const p = world.player;
    const x = p.px + (p.x - p.px) * alpha;
    const y = p.py + (p.y - p.py) * alpha;
    let fade = 1;
    if (left < 2) fade = this.flashEnabled ? ((left * 4) % 1 < 0.6 ? 1 : 0.3) : 0.3 + 0.35 * left;
    const glow = 62 / BASE.glow;
    this.fx.push(this.atlas.glow, x, y, glow, glow, 0, SURGE_COLOR, 0.65 * fade);
    for (let i = 0; i < AURA_SPOKES; i++) {
      const a = this.clock * 5 + (i / AURA_SPOKES) * TAU;
      const inner = p.radius + 8;
      const outer = inner + (i % 2 === 0 ? 17 : 10);
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      this.fx.segment(
        this.atlas.line,
        x + cos * inner,
        y + sin * inner,
        x + cos * outer,
        y + sin * outer,
        4,
        SURGE_COLOR,
        fade,
      );
    }
    // Roughly 30 embers a second, at any frame rate.
    if (Math.random() < dt * 30) this.effects.burst(x, y, 1, 130, 0.5, 3.2, SURGE_COLOR);
  }

  private drawPickups(world: World, alpha: number): void {
    const { items, count } = world.pickups;
    const atlas = this.atlas;
    for (let i = 0; i < count; i++) {
      const p = items[i];
      if (p.dead) continue;
      const x = p.px + (p.x - p.px) * alpha;
      const y = p.py + (p.y - p.py) * alpha;
      const color = PICKUP_BGR[p.kind];
      let opacity = 1;
      if (p.life < PICKUP_WARN) {
        if (this.flashEnabled) opacity = (p.life * 4) % 1 < 0.6 ? 1 : 0.2;
        else opacity = 0.4 + (0.6 * Math.max(0, p.life)) / PICKUP_WARN;
      }
      const badge = atlas.pickups[p.kind];

      if (!this.visible(x, y, PICKUP_RADIUS)) {
        const { ax, ay } = this.edgePoint(x, y);
        const angle = Math.atan2(y - this.camY, x - this.camX);
        const small = 13 / BASE.pickup;
        const tip = 13 / BASE.arrow;
        this.arrows.push(badge, ax, ay, small, small, 0, WHITE, opacity);
        this.arrows.push(
          atlas.arrow,
          ax + Math.cos(angle) * 24,
          ay + Math.sin(angle) * 24,
          tip,
          tip,
          angle,
          color,
          opacity,
        );
        continue;
      }

      const phase = this.clock * 3 + p.x * 0.05;
      const by = y + Math.sin(phase) * 4;
      const scale = PICKUP_RADIUS / BASE.pickup;
      const ring = (PICKUP_RADIUS * 1.65 * (1 + 0.06 * Math.sin(phase * 1.7))) / BASE.pickupRing;
      const glow = 60 / BASE.glow;
      this.fx.push(atlas.glow, x, by, glow, glow, 0, color, 0.55 * opacity);
      this.pickups.push(atlas.pickupRing, x, by, ring, ring, this.clock * 1.8, color, opacity);
      this.pickups.push(badge, x, by, scale, scale, 0, WHITE, opacity);
    }
  }

  /** Where the line from the view centre to (x, y) crosses the rectangle the arrows sit on. */
  private edgePoint(x: number, y: number): { ax: number; ay: number } {
    const dx = x - this.camX;
    const dy = y - this.camY;
    const k = Math.min(
      (this.halfW - ARROW_INSET_X) / Math.max(1e-3, Math.abs(dx)),
      (this.halfH - ARROW_INSET_Y) / Math.max(1e-3, Math.abs(dy)),
      1,
    );
    return { ax: this.camX + dx * k, ay: this.camY + dy * k };
  }

  private drawSites(world: World): void {
    this.sites.draw(
      world,
      this.clock,
      (x, y, margin) => this.visible(x, y, margin),
      (x, y, icon, iconScale, color, alpha) => {
        const angle = Math.atan2(y - this.camY, x - this.camX);
        const { ax, ay } = this.edgePoint(x, y);
        const tip = 14 / BASE.arrow;
        const core = 14 / BASE.glow;
        this.arrows.push(icon, ax, ay, iconScale, iconScale, this.clock * 2, color, alpha);
        this.arrows.push(this.atlas.glow, ax, ay, core, core, 0, color, alpha);
        this.arrows.push(
          this.atlas.arrow,
          ax + Math.cos(angle) * 27,
          ay + Math.sin(angle) * 27,
          tip,
          tip,
          angle,
          color,
          alpha,
        );
      },
    );
  }

  private drawChests(world: World): void {
    const { items, count } = world.chests;
    const atlas = this.atlas;
    for (let i = 0; i < count; i++) {
      const { x, y, size } = items[i];
      const texture = atlas.chests[(size || 1) - 1];
      const color = CHEST_COLORS[(size || 1) - 1];
      if (!this.visible(x, y, 30)) {
        const angle = Math.atan2(y - this.camY, x - this.camX);
        const { ax, ay } = this.edgePoint(x, y);
        const tip = 13 / BASE.arrow;
        this.arrows.push(texture, ax, ay, 0.45, 0.45, 0, WHITE, 1);
        this.arrows.push(atlas.arrow, ax + Math.cos(angle) * 26, ay + Math.sin(angle) * 26, tip, tip, angle, color, 1);
        continue;
      }
      const glow = 80 / BASE.glow;
      const bob = 1 + 0.06 * Math.sin(this.clock * 5);
      this.fx.push(atlas.glow, x, y, glow, glow, 0, color, 0.6);
      this.pickups.push(texture, x, y, 0.75 * bob, 0.75 * bob, 0, WHITE, 1);
    }
  }

  /** A Thunderhead strike from overhead, heavier as the ramp (0 to 1) builds. */
  private thunder(x: number, y: number, ramp: number): void {
    const fx = this.effects;
    fx.arc(x + (Math.random() - 0.5) * 60, y - 300, x, y, "thunder", 1 + ramp);
    fx.pop(x, y, 34 + 36 * ramp, 0.18, THUNDER_COLOR, this.flashEnabled ? 0.8 : 0.3);
    fx.burst(x, y, 4 + Math.round(6 * ramp), 260, 0.25, 3, THUNDER_COLOR, true);
  }

  private drawBlades(world: World, alpha: number): void {
    const { items, count } = world.blades;
    let form: WeaponState["evolved"];
    for (const w of world.weapons) if (w.id === "orbit") form = w.evolved;
    const storm = form === "maelstrom";
    const grinder = form === "grinder";
    const scale = (storm ? MAELSTROM.size : grinder ? GRINDER.size : BLADE_RADIUS) / BASE.blade;
    const texture = storm ? this.atlas.stormBlade : grinder ? this.atlas.grinderBlade : this.atlas.blade;
    if (grinder && count > 0) {
      // The edge that stops shots.
      const p = world.player;
      const x = p.px + (p.x - p.px) * alpha;
      const y = p.py + (p.y - p.py) * alpha;
      this.fx.circle(this.atlas.line, x, y, GRINDER.radius + GRINDER.size, 3, GRINDER_COLOR, 0.4);
    }
    const glow = 44 / BASE.glow;
    for (let i = 0; i < count; i++) {
      const b = items[i];
      const x = b.px + (b.x - b.px) * alpha;
      const y = b.py + (b.y - b.py) * alpha;
      if (storm) this.fx.push(this.atlas.glow, x, y, glow, glow, 0, STORM_COLOR, 0.55);
      if (grinder) this.fx.push(this.atlas.glow, x, y, glow, glow, 0, GRINDER_COLOR, 0.45);
      this.top.push(texture, x, y, scale, scale, b.angle + Math.PI / 2, WHITE, 1);
    }
  }

  private drawPlayer(world: World, alpha: number): void {
    if (world.status === "lost") return;
    const p = world.player;
    const x = p.px + (p.x - p.px) * alpha;
    const y = p.py + (p.y - p.py) * alpha;
    let scale = p.radius / BASE.player;
    let lift = 0;
    if (airborne(world)) {
      const { ticks } = DASHES.bastion;
      const arc = Math.sin(Math.PI * Math.min(1, Math.max(0, (ticks - world.dash.ticks - 1 + alpha) / ticks)));
      lift = arc * LEAP_HEIGHT;
      // The shadow stays on the ground, inside the reach of the slam to come.
      const shadow = (p.radius * (1.4 - 0.5 * arc)) / BASE.disc;
      this.top.push(this.atlas.disc, x, y, shadow, shadow * 0.6, 0, 0, 0.5);
      this.top.circle(this.atlas.line, x, y, SLAM_RADIUS, 2.5, SLAM_COLOR, 0.25 + 0.35 * arc);
      scale *= 1 + 0.45 * arc;
    }
    let opacity = 1;
    if (p.invuln > 0) opacity = this.flashEnabled ? 0.7 + 0.3 * Math.cos(this.clock * TAU * 5) : 0.75;
    const tint = this.flashEnabled && this.hurt > 0.4 ? bgr(0xff9a9a) : WHITE;
    const angle = Math.atan2(p.faceY, p.faceX);
    // Darkness clears a space in the crowd, the halo marks it, and a black rim cuts the hull out of both.
    const shade = (p.radius * 4.5) / BASE.glow;
    const back = (p.radius * 1.8) / BASE.disc;
    this.top.push(this.atlas.glow, x, y - lift, shade, shade, 0, 0, 0.85);
    this.top.push(this.atlas.disc, x, y - lift, back, back, 0, 0, 0.5);
    this.top.push(this.atlas.halo, x, y - lift, scale * 1.4, scale * 1.4, 0, WHITE, 0.9);
    const hull = this.atlas.ships[world.loadout.ship];
    this.top.push(hull, x, y - lift, scale * SHIP_SCALE * 1.3, scale * SHIP_SCALE * 1.3, angle, 0, 0.9);
    this.top.push(hull, x, y - lift, scale * SHIP_SCALE, scale * SHIP_SCALE, angle, tint, opacity);
    this.drawVitals(world, x, y - lift + p.radius * 2.2);
  }

  /** Health and the ship ability sit under the ship, where the eyes already are. */
  private drawVitals(world: World, x: number, y: number): void {
    const p = world.player;
    const hp = Math.max(0, Math.min(1, p.hp / p.maxHp));
    const total = dashCooldown(world);
    const charge = Math.max(0, Math.min(1, 1 - world.dash.cooldown / total));
    const low = hp < 0.3;
    this.drawVital(x, y, 7, hp, low ? WARN_HOT : VITAL_HP);
    this.drawVital(x, y + 8, 4, charge, charge >= 1 ? VITAL_READY : VITAL_CHARGING);
    // Shrines ask for a number of HP, so show the number.
    this.drawHealthText(x, y + 21, `${Math.max(Math.ceil(p.hp), 0)}/${Math.round(p.maxHp)}`, low ? WARN_HOT : VITAL_HP);
  }

  private drawHealthText(x: number, y: number, text: string, color: number): void {
    const { digits } = this.atlas;
    const scale = VITAL_TEXT / digits[0].height;
    const advance = DIGIT_ADVANCE * scale;
    let at = x - (advance * (text.length - 1)) / 2;
    for (const glyph of text) {
      this.top.push(digits[glyph === "/" ? 11 : Number(glyph)], at, y, scale, scale, 0, color, 1);
      at += advance;
    }
  }

  private drawVital(x: number, y: number, height: number, share: number, color: number): void {
    const { solid } = this.atlas;
    const fill = VITAL_WIDTH * share;
    this.top.push(solid, x, y, (VITAL_WIDTH + 3) / SOLID_SIZE, (height + 2) / SOLID_SIZE, 0, BAR_BACK, 0.85);
    this.top.push(solid, x - (VITAL_WIDTH - fill) / 2, y, fill / SOLID_SIZE, (height - 1) / SOLID_SIZE, 0, color, 1);
  }

  /** Above all weapon effects: enemy shots must stay visible. */
  private drawShots(world: World, alpha: number): void {
    const { items, count } = world.shots;
    const texture = world.buffs.stasis > 0 ? this.atlas.shotIce : this.atlas.shot;
    for (let i = 0; i < count; i++) {
      const s = items[i];
      if (s.dead) continue;
      const x = s.px + (s.x - s.px) * alpha;
      const y = s.py + (s.y - s.py) * alpha;
      if (!this.visible(x, y, 40)) continue;
      const scale = (s.radius * 1.2) / BASE.shot;
      // A dark rim keeps a shot readable over bright effects.
      const rim = (s.radius * 1.7) / BASE.disc;
      this.top.push(this.atlas.disc, x, y, rim, rim, 0, 0, 0.55);
      this.top.push(texture, x, y, scale, scale, 0, WHITE, 1);
    }
  }
}

export async function createRenderer(container: HTMLElement): Promise<Renderer> {
  const app = new Application();
  await app.init({
    preference: "webgl",
    // The UI is plain DOM: skip Pixi's events, filters, accessibility and DOM extensions.
    skipExtensionImports: true,
    background: 0x070a17,
    antialias: true,
    autoDensity: true,
    resolution: window.devicePixelRatio || 1,
    width: container.clientWidth || window.innerWidth,
    height: container.clientHeight || window.innerHeight,
    // The game loop calls draw(); Pixi must not render on its own.
    autoStart: false,
  });
  app.canvas.style.display = "block";
  container.appendChild(app.canvas);

  const renderer = new PixiRenderer(app);

  const resize = (): void => {
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (width > 0 && height > 0) app.renderer.resize(width, height, window.devicePixelRatio || 1);
  };
  new ResizeObserver(resize).observe(container);
  // Also fires when only devicePixelRatio changes (zoom, moving between monitors).
  window.addEventListener("resize", resize);
  return renderer;
}
