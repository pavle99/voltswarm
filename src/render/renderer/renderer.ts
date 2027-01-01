import { Application, Container } from "pixi.js";

import { Budget, effectOpacity } from "../../feel.ts";
import {
  DT,
  MAX_BLADES,
  MAX_CHESTS,
  MAX_EMBERS,
  MAX_ENEMIES,
  MAX_GEMS,
  MAX_PICKUPS,
  MAX_RINGS,
  MAX_SHOTS,
} from "../../sim/constants.ts";
import type { ShipId } from "../../sim/meta/meta.ts";
import type { Boss, World } from "../../sim/types.ts";
import { createAtlas, type Atlas } from "../art/atlas.ts";
import { BossArmour } from "../art/bossParts.ts";
import { PART_LIMIT } from "../art/parts.ts";
import { cutPieces, Debris, MAX_DEBRIS, type Piece } from "../effects/debris.ts";
import { EFFECT_PARTICLES, Effects } from "../effects/effects.ts";
import { DamageNumbers, NUMBER_PARTICLES } from "../effects/numbers.ts";
import { STRAND_PARTICLES, Strands } from "../effects/strands.ts";
import { Layer, MAX_CIRCLE_SEGMENTS, WHITE } from "../layer.ts";
import { SiteView } from "../sites.ts";
import { TerrainView } from "../terrain.ts";
import { Blackout } from "./blackout.ts";
import { updateAftershocks } from "./deaths.ts";
import { DECOY_PARTICLES, drawDecoys } from "./decoys.ts";
import { DRONE_PARTICLES, drawDrones } from "./drones.ts";
import { drawEmbers, EMBER_PARTICLES } from "./embers.ts";
import { drawEnemies } from "./enemies.ts";
import { readEvents } from "./events.ts";
import { createFlares, drawFloor, FLOOR_PARTICLES } from "./foundry.ts";
import { drawHarpoons, HARPOON_PARTICLES } from "./harpoon.ts";
import { createMotes, drawChests, drawGems, drawMotes, drawPickups, drawShots, drawSites, MOTES } from "./items.ts";
import { drawMastery, MASTERY_PARTICLES } from "./mastery.ts";
import { drawMines, MINE_PARTICLES } from "./mines.ts";
import { drawMythicGround, MYTHIC_GROUND_PARTICLES } from "./mythic-ground.ts";
import { drawMythics, MYTHIC_PARTICLES } from "./mythics.ts";
import { ENRAGED_COLORS, KILL_COLORS, type KillKind } from "./palette.ts";
import { drawScars } from "./scars.ts";
import type { Scene } from "./scene.ts";
import { Screen } from "./screen.ts";
import { AURA_SPOKES, drawAura, drawGhosts, drawPlayer, drawTrail } from "./ship.ts";
import { GHOSTS, TRAIL_POINTS, Wake } from "./state.ts";
import { drawTerrain } from "./terrain.ts";
import { View } from "./view.ts";
import { DAYBREAK_GHOSTS, drawBlades, drawCharges, drawDaybreak, drawRings } from "./weapons.ts";

export interface Renderer {
  /** alpha = interpolation factor between previous (px,py) and current (x,y); frameDt in seconds. Reads world.events (do not clear it). */
  draw(world: World, alpha: number, frameDt: number): void;
  /** Clear transient effects (particles, shake, flashes) for a new run. */
  reset(): void;
  setOptions(options: RenderOptions): void;
  /** Off, only the arena is drawn: the ship and everything else of a run stay out from behind the menu. */
  showRun(shown: boolean): void;
  /** The boss dropped below half health, or the one it came with fell. */
  enraged(world: World, boss: Boss): void;
  /** Where the ship is from the middle of the window, in CSS pixels. */
  readonly shipOffset: { readonly x: number; readonly y: number };
  /** The canvas in device pixels, which is what the GPU has to fill. */
  canvasSize(): string;
}

export interface RenderOptions {
  shake: boolean;
  flash: boolean;
  numbers: boolean;
  bars: boolean;
}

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
  TRAIL_POINTS +
  // Its bright core at full momentum.
  TRAIL_POINTS +
  // Wake's trail.
  MAX_EMBERS * EMBER_PARTICLES +
  MINE_PARTICLES.fx +
  DRONE_PARTICLES.fx +
  HARPOON_PARTICLES.fx +
  MYTHIC_GROUND_PARTICLES.fx +
  MYTHIC_PARTICLES.fx +
  DECOY_PARTICLES.fx +
  MASTERY_PARTICLES.fx +
  STRAND_PARTICLES;

type Layers = Pick<
  Scene,
  | "floor"
  | "motes"
  | "gems"
  | "enemies"
  | "warnings"
  | "boss"
  | "fx"
  | "pickups"
  | "top"
  | "arrows"
  | "bars"
  | "numbers"
>;

function createLayers(atlas: Atlas): Layers & { sites: SiteView; terrain: TerrainView } {
  const base = atlas.base;
  return {
    motes: new Layer(MOTES, base, "add"),
    // The boss charges half the plates at once.
    floor: new Layer(FLOOR_PARTICLES, base),
    sites: new SiteView(atlas),
    terrain: new TerrainView(atlas),
    // Mines and what the Mythics leave lie on the ground among the gems.
    gems: new Layer(MAX_GEMS + MINE_PARTICLES.ground + MYTHIC_GROUND_PARTICLES.ground, base),
    // Extra room for moving parts, which stop above PART_LIMIT, and the elites' auras.
    enemies: new Layer(MAX_ENEMIES * 2 + PART_LIMIT + 64, base),
    // One aim line per winding-up dart, plus the boss telegraph.
    warnings: new Layer(MAX_ENEMIES + 1024, base),
    // Glow, hull, core and flash, for two of them.
    boss: new Layer(10, base),
    fx: new Layer(EFFECT_PARTICLES + MAX_RINGS * MAX_CIRCLE_SEGMENTS * 2 + FX_EXTRA + MAX_CHESTS, base, "add"),
    pickups: new Layer(MAX_PICKUPS * 2 + MAX_CHESTS, base),
    top: new Layer(
      MAX_BLADES +
        MAX_SHOTS * 2 +
        MAX_CIRCLE_SEGMENTS +
        DRONE_PARTICLES.top +
        HARPOON_PARTICLES.top +
        MYTHIC_PARTICLES.top +
        DECOY_PARTICLES.top +
        MASTERY_PARTICLES.top +
        32,
      base,
    ),
    arrows: new Layer(MAX_PICKUPS * 2 + MAX_CHESTS * 2 + 32, base),
    // Background, fill and Breaker's crack per enemy.
    bars: new Layer(MAX_ENEMIES * 3, base),
    numbers: new Layer(NUMBER_PARTICLES, base),
  };
}

function cutShips({ ships }: Atlas): Record<ShipId, Piece[]> {
  return {
    spark: cutPieces(ships.spark),
    wisp: cutPieces(ships.wisp),
    bastion: cutPieces(ships.bastion),
    mirage: cutPieces(ships.mirage),
  };
}

function cutEnemies(atlas: Atlas): Map<KillKind, Piece[]> {
  const pieces = new Map<KillKind, Piece[]>();
  for (const kind of Object.keys(KILL_COLORS) as KillKind[])
    if (kind !== "boss") pieces.set(kind, cutPieces(atlas[kind].normal));
  return pieces;
}

/** Whether a boss is telegraphing or carrying out an attack. */
function attacking(boss: Boss): boolean {
  return !boss.dead && boss.phase !== "chase" && boss.phase !== "recover";
}

class PixiRenderer implements Renderer {
  private readonly app: Application;
  private readonly view = new View();
  private readonly screen: Screen;
  private readonly effects = new Effects();
  private readonly strands = new Strands();
  private readonly armour = new BossArmour();
  private readonly debris = new Debris();
  private readonly damage = new DamageNumbers();
  private readonly scene: Scene;
  private readonly sites: SiteView;
  private readonly terrain: TerrainView;
  /** All that lies on the arena during a run, so it can be hidden as one. */
  private readonly field = new Container();
  private readonly blackout = new Blackout();
  /** Back to front. */
  private readonly layers: readonly Layer[];
  private readonly moteData: Float32Array;

  constructor(app: Application) {
    this.app = app;
    this.screen = new Screen(app, this.view);
    const atlas = createAtlas();
    const shipPieces = cutShips(atlas);
    const enemyPieces = cutEnemies(atlas);
    const { sites, terrain, ...layers } = createLayers(atlas);
    this.sites = sites;
    this.terrain = terrain;
    this.scene = {
      ...layers,
      atlas,
      view: this.view,
      wake: new Wake(),
      aftershocks: { left: 0, timer: 0, x: 0, y: 0 },
      flares: createFlares(),
      effects: this.effects,
      strands: this.strands,
      armour: this.armour,
      debris: this.debris,
      damage: this.damage,
      hitSparks: new Budget(1200, 80),
      deaths: new Budget(220, 30),
      enemyPieces,
      shipPieces,
    };
    this.layers = [
      layers.floor,
      layers.motes,
      terrain.ground,
      sites.ground,
      layers.gems,
      layers.enemies,
      layers.boss,
      this.armour.layer,
      // The player's own effects stay under everything that warns of or deals damage.
      layers.fx,
      layers.bars,
      layers.numbers,
      layers.warnings,
      layers.pickups,
      layers.top,
      layers.arrows,
    ];
    this.moteData = createMotes();
    this.mount();
    this.warmUp();
  }

  private mount(): void {
    const { camera, floor, overlay } = this.screen;
    const { motes, arrows } = this.scene;
    // The motes are part of the arena, so they stay outside the field.
    camera.addChild(floor, motes.view, this.field);
    this.screen.showStage("grid");
    for (const layer of this.layers) {
      if (layer !== motes && layer !== arrows) this.field.addChild(layer.view);
    }
    this.field.addChild(this.sites.labels);
    // Over the Foundry's live floor and under everything that moves.
    this.field.addChildAt(this.terrain.solid, 1);
    // Under the whole field: only the backdrop goes dark, and all that lies or warns on it stays lit.
    this.field.addChildAt(this.blackout.view, 0);
    overlay.addChild(arrows.view);
    this.screen.mount();
  }

  private warmUp(): void {
    for (const layer of this.layers) layer.prewarm();
    this.app.render();
    for (const layer of this.layers) {
      layer.begin();
      layer.end();
    }
  }

  get shipOffset() {
    return this.screen.shipOffset;
  }

  canvasSize(): string {
    return `${this.app.canvas.width}x${this.app.canvas.height}`;
  }

  setOptions(options: RenderOptions): void {
    this.view.numbersEnabled = options.numbers;
    this.view.barsEnabled = options.bars;
    if (!options.numbers) this.damage.clear();
    this.view.shakeEnabled = options.shake;
    this.view.flashEnabled = options.flash;
  }

  showRun(shown: boolean): void {
    this.field.visible = shown;
    // Holds the off-screen arrows.
    this.screen.overlay.visible = shown;
  }

  reset(): void {
    this.effects.clear();
    this.strands.clear();
    this.armour.clear();
    this.debris.clear();
    this.damage.clear();
    this.scene.wake.reset();
    this.scene.flares.fill(0);
    this.view.lagX = 0;
    this.view.lagY = 0;
    this.view.trauma = 0;
    this.view.hurt = 0;
    this.view.intro = 0;
    this.scene.aftershocks.left = 0;
    this.scene.fx.view.alpha = 1;
    this.view.spin = 0;
    this.view.lastTime = 0;
    this.screen.clearTints();
  }

  draw(world: World, alpha: number, frameDt: number): void {
    const dt = Math.min(frameDt, 0.1);
    this.advance(world, alpha, dt);
    for (const layer of this.layers) layer.begin();
    this.drawWorld(world, alpha, dt);
    for (const layer of this.layers) layer.end();
    this.app.render();
  }

  /** Moves the clocks, takes in the events and places the camera. */
  private advance(world: World, alpha: number, dt: number): void {
    this.tick(world, alpha, dt);
    this.screen.showStage(world.loadout.stage);
    this.focusShip(world);
    readEvents(this.scene, world);
    this.screen.update(world, alpha, dt);
    this.scene.hitSparks.refill(dt);
    this.scene.deaths.refill(dt);
    updateAftershocks(this.scene, dt);
  }

  private tick(world: World, alpha: number, dt: number): void {
    const view = this.view;
    view.clock += dt;
    const time = world.time + alpha * DT;
    if (world.buffs.stasis <= 0) {
      view.spin += Math.max(0, time - view.lastTime);
      view.drift += dt;
    }
    view.still = time === view.lastTime ? view.still + dt : 0;
    view.lastTime = time;
  }

  /** Fills the layers, back to front. */
  private drawWorld(world: World, alpha: number, dt: number): void {
    const scene = this.scene;
    this.blackout.draw(world, alpha);
    drawMotes(scene, world, this.moteData);
    drawFloor(scene, world, dt);
    drawTerrain(scene, world, this.terrain);
    drawMythicGround(scene, world, alpha);
    drawGems(scene, world, alpha);
    drawMines(scene, world, alpha);
    drawEnemies(scene, world, alpha);
    this.armour.drawDebris(dt);
    drawEmbers(scene, world);
    drawRings(scene, world, alpha);
    drawDaybreak(scene, world, alpha);
    drawCharges(scene, world, alpha);
    drawTrail(scene, world, alpha, dt);
    drawGhosts(scene, world, alpha, dt);
    drawAura(scene, world, alpha, dt);
    this.effects.draw(dt, scene.fx, scene.atlas);
    this.strands.draw(dt, scene.fx, scene.atlas.line);
    this.debris.draw(dt, scene.fx);
    this.dimEffects(world, dt);
    drawChests(scene, world);
    drawSites(scene, world, this.sites);
    drawPickups(scene, world, alpha);
    drawBlades(scene, world, alpha);
    drawHarpoons(scene, world, alpha);
    drawDrones(scene, world, alpha);
    drawMastery(scene, world, alpha);
    drawMythics(scene, world, alpha);
    drawDecoys(scene, world);
    drawPlayer(scene, world, alpha);
    drawScars(scene, world, alpha);
    // Last, so nothing of the player's covers an enemy shot.
    drawShots(scene, world, alpha);
    this.damage.draw(dt, scene.numbers, scene.atlas);
  }

  enraged(world: World, boss: Boss): void {
    const color = ENRAGED_COLORS[world.loadout.stage];
    this.effects.wave(boss.x, boss.y, boss.radius, 440, 0.6, 12, color);
    this.effects.wave(boss.x, boss.y, boss.radius, 300, 0.45, 5, WHITE);
    this.effects.burst(boss.x, boss.y, 90, 560, 0.7, 5.5, color, true);
    this.view.jolt(0.6);
  }

  /** Effects and damage numbers give way around the ship, while there is one. */
  private focusShip(world: World): void {
    const lost = world.status === "lost";
    const x = lost ? Infinity : world.player.x;
    const y = lost ? Infinity : world.player.y;
    this.effects.focus(x, y);
    this.damage.focus(x, y);
  }

  /** Turns the additive effects down when they would compete with what has to be read. */
  private dimEffects(world: World, dt: number): void {
    const target = effectOpacity(this.effects.load, world.bosses.some(attacking));
    const view = this.scene.fx.view;
    view.alpha += (target - view.alpha) * (1 - Math.exp(-8 * dt));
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
