/** Enemies, the boss and the ship coming apart. */
import { breedOf } from "../../sim/enemies/breeds.ts";
import { ENEMY_KINDS } from "../../sim/enemies/enemy-core.ts";
import type { World } from "../../sim/types.ts";
import { BASE } from "../art/metrics.ts";
import { PART_LIMIT } from "../art/parts.ts";
import { SHIP_SCALE } from "../art/ships.ts";
import { WHITE } from "../layer.ts";
import { HURT_COLOR, KILL_COLORS, PLAYER_COLOR, TAU, WARN_HOT, type KillKind } from "./palette.ts";
import type { Scene } from "./scene.ts";

/** Explosions that follow the boss's death, and the seconds between them. */
const AFTERSHOCKS = 5;
const AFTERSHOCK_GAP = 0.13;
/** Live sparks above which dead enemies no longer break into pieces. */
const DEBRIS_MAX_LOAD = 1100;

/** A regular enemy came apart: its shape flashes outwards, then breaks into pieces. */
export function enemyKilled(scene: Scene, world: World, x: number, y: number, kind: KillKind): void {
  if (!scene.view.visible(x, y, 60)) return;
  const color = killColor(kind);
  const heavy = isHeavy(kind);
  echoShape(scene, x, y, kind);
  // Over budget, the echo alone says it died.
  if (!heavy && !scene.deaths.take()) return;
  deathFlash(scene, x, y, color, heavy);
  breakApart(scene, world, x, y, kind, color, heavy);
}

function isHeavy(kind: KillKind): boolean {
  const breed = breedOf(kind);
  return breed === "bulwark" || breed === "reaver";
}

function killColor(kind: KillKind): number {
  return KILL_COLORS[kind] ?? KILL_COLORS.drifter;
}

function echoShape(scene: Scene, x: number, y: number, kind: KillKind): void {
  if (kind === "boss") return;
  const set = scene.atlas[kind] ?? scene.atlas.drifter;
  const texture = scene.view.flashEnabled ? set.flash : set.normal;
  scene.effects.echo(texture, x, y, ENEMY_KINDS[kind].radius / BASE.enemy);
}

function deathFlash(scene: Scene, x: number, y: number, color: number, heavy: boolean): void {
  const fx = scene.effects;
  fx.pop(x, y, heavy ? 60 : 30, 0.22, color, scene.view.flashed(0.8, 0.35));
  fx.burst(x, y, heavy ? 8 : 4, 320, 0.3, 4, color, true);
}

/** Pieces take the place of the slow sparks, unless the screen is already busy. */
function breakApart(
  scene: Scene,
  world: World,
  x: number,
  y: number,
  kind: KillKind,
  color: number,
  heavy: boolean,
): void {
  const busy = screenBusy(scene, world);
  if (!busy) shatter(scene, x, y, kind, heavy);
  slowSparks(scene, x, y, color, heavy, busy);
  if (heavy) scene.effects.wave(x, y, 10, 70, 0.3, 4, color);
}

function screenBusy(scene: Scene, world: World): boolean {
  return world.enemies.count > PART_LIMIT || scene.effects.load > DEBRIS_MAX_LOAD;
}

function shatter(scene: Scene, x: number, y: number, kind: KillKind, heavy: boolean): void {
  const pieces = scene.enemyPieces.get(kind);
  if (!pieces) return;
  // Only regular enemies have pieces.
  const scale = ENEMY_KINDS[kind as Exclude<KillKind, "boss">].radius / BASE.enemy;
  scene.debris.break(pieces, x, y, scale, Math.random() * TAU, heavy ? 260 : 210, heavy ? 0.55 : 0.4);
}

function slowSparks(scene: Scene, x: number, y: number, color: number, heavy: boolean, busy: boolean): void {
  if (heavy || busy) scene.effects.burst(x, y, heavy ? 6 : 3, 170, 0.45, 3.2, color);
}

export function bossDown(scene: Scene, x: number, y: number): void {
  const { effects: fx, view, aftershocks } = scene;
  fx.burst(x, y, 220, 620, 1.3, 7, KILL_COLORS.boss);
  fx.burst(x, y, 80, 360, 1, 6, WARN_HOT, true);
  fx.pop(x, y, 320, 0.8, WARN_HOT, view.flashed(0.9, 0.35));
  fx.wave(x, y, 40, 520, 0.9, 14, KILL_COLORS.boss);
  fx.wave(x, y, 20, 320, 0.6, 7, WHITE);
  view.trauma = 1;
  view.intro = 0;
  aftershocks.left = AFTERSHOCKS;
  aftershocks.timer = AFTERSHOCK_GAP;
  aftershocks.x = x;
  aftershocks.y = y;
}

export function updateAftershocks(scene: Scene, dt: number): void {
  const shocks = scene.aftershocks;
  if (shocks.left <= 0) return;
  shocks.timer -= dt;
  if (shocks.timer > 0) return;
  shocks.timer += AFTERSHOCK_GAP;
  shocks.left--;
  const fx = scene.effects;
  const x = shocks.x + (Math.random() - 0.5) * 150;
  const y = shocks.y + (Math.random() - 0.5) * 150;
  fx.burst(x, y, 30, 380, 0.6, 5, WARN_HOT, true);
  fx.pop(x, y, 90, 0.25, KILL_COLORS.boss, scene.view.flashed(0.8, 0.3));
  fx.wave(x, y, 6, 110, 0.35, 5, KILL_COLORS.boss);
  scene.view.jolt(0.25);
}

export function shipDown(scene: Scene, world: World, x: number, y: number): void {
  const { effects: fx, view } = scene;
  const { ship } = world.loadout;
  const scale = (world.player.radius * SHIP_SCALE) / BASE.player;
  const heading = Math.atan2(world.player.faceY, world.player.faceX);
  scene.debris.break(scene.shipPieces[ship], x, y, scale, heading, 130, 1.3);
  fx.burst(x, y, 140, 440, 1.4, 6, PLAYER_COLOR);
  fx.burst(x, y, 40, 200, 1.1, 5, HURT_COLOR);
  view.trauma = 1;
  view.hurt = 1;
}
