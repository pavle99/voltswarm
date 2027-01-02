/**
 * Wake: the ship lays a burning trail, and sparks jump from it. The trail follows the ship in flight.
 * Once the ship stands still, the fire runs out from it and circles round it instead.
 */
import { isBoss } from "../bosses/fight.ts";
import { cooldown, damageEnemy } from "../combat.ts";
import { DT } from "../constants.ts";
import { airborne } from "../dash.ts";
import { MAX_ENEMY_RADIUS } from "../enemies/enemy-core.ts";
import type { Ember, Enemy, World, WeaponState } from "../types.ts";
import { bossFirst } from "./focus.ts";
import { rekindle } from "./rekindle.ts";
import { SNARE, updateSnare } from "./snare.ts";
import { closestEmber, gapTo, onEmber, throwSparks } from "./wake-sparks.ts";

/** World units between embers: less than any radius, so the trail has no gaps. */
const SPACING = 18;
/** A longer hop than any dash makes in a tick is a blink or a leap: the trail breaks there. */
const BREAK = 60;
/** Extra width per Splitter level. Each one also adds a spark. */
const WIDEN = 0.1;
/** Ticks the ship stands before the fire leaves it, so a short stop while steering changes nothing. */
export const SETTLE = 30;
/** Radius of the circle round a standing ship: narrow enough to burn what presses against it. */
export const RING = 64;
/** Enemies burn in turns, a share of them at a time, so a big crowd doesn't all flash at once. */
const TURNS = 4;

/**
 * `life` is how long the trail burns, `width` its half width, `rehit` the seconds between two burns of one enemy.
 * Every `rehit`, `sparks` sparks jump up to `reach` from the edge of the trail for `spark` of the damage.
 */
export function wakeStats(level: number) {
  return {
    damage: 6 + 8 * (level - 1),
    life: 1.6 + 0.35 * (level - 1),
    width: 38 + 6 * (level - 1),
    sparks: 1 + level,
    rehit: 0.4,
    reach: 140,
    spark: 0.6,
  };
}

/** Livewire, the crowd path: a long, wide trail that stays and throws sparks all along it. */
export const LIVEWIRE = { damage: 28, life: 6, width: 72, sparks: 12, rehit: 0.4, reach: 170, spark: 0.7 };

/**
 * Afterburner, the focus path: a short trail. Each `rehit` a jet leaps from it to the toughest enemy within
 * `strike` and deals the full damage. The others only take `spark` of it, from touching the trail or from a spark.
 * Round a standing ship the crowd is packed onto the trail, so touching it is only worth `pressed`.
 */
export const AFTERBURNER = {
  damage: 210,
  life: 0.9,
  width: 56,
  sparks: 3,
  rehit: 0.3,
  reach: 140,
  spark: 0.3,
  pressed: 0.1,
  strike: 240,
};

function formStats(weapon: WeaponState) {
  if (weapon.evolved === "livewire") return LIVEWIRE;
  if (weapon.evolved === "snare") return SNARE;
  return weapon.evolved === "afterburner" ? AFTERBURNER : wakeStats(weapon.level);
}

/** A free ember, or the one closest to burning out. */
function nextEmber(world: World): Ember {
  const { embers } = world;
  const free = embers.acquire();
  if (free) return free;
  let oldest = embers.items[0];
  for (let i = 1; i < embers.count; i++) if (embers.items[i].life < oldest.life) oldest = embers.items[i];
  return oldest;
}

/** The ship takes off again: the trail starts over from where it stood, and no loop runs through the circle. */
function leave(world: World, weapon: WeaponState): void {
  weapon.trailX = world.player.px;
  weapon.trailY = world.player.py;
  world.rigs.wake.path.length = 0;
}

/** Counts how long the ship has stood, and how far round it the fire has run since. */
function settle(world: World, weapon: WeaponState): void {
  const { x, y, px, py } = world.player;
  const stride = world.stats.moveSpeed * DT;
  // Anything slower than half speed, such as a drag towards an enemy, is not flying: the circle comes along.
  if (airborne(world) || Math.hypot(x - px, y - py) > stride / 2) {
    if (weapon.ran) leave(world, weapon);
    weapon.rest = weapon.ran = 0;
    return;
  }
  weapon.rest = (weapon.rest ?? 0) + 1;
  if (weapon.rest <= SETTLE) return;
  // A loop never runs from the flown trail into the circle.
  if (!weapon.ran) world.rigs.wake.path.length = 0;
  weapon.ran = (weapon.ran ?? 0) + stride;
}

/** Where the trail is laid: at the ship, or for a standing one out from it the way it faces, then round. */
function head(world: World, weapon: WeaponState): { x: number; y: number } {
  const { x, y, faceX, faceY } = world.player;
  const ran = weapon.ran ?? 0;
  if (!ran) return { x, y };
  const out = Math.min(ran, RING);
  const angle = Math.atan2(faceY, faceX) + Math.max(0, ran - RING) / RING;
  return { x: x + Math.cos(angle) * out, y: y + Math.sin(angle) * out };
}

/** Round a standing ship one lap is the whole circle, so nothing burns longer than that and piles up. */
function burnTime(world: World, weapon: WeaponState, life: number): number {
  return weapon.ran ? Math.min(life, (2 * Math.PI * RING) / world.stats.moveSpeed + 0.1) : life;
}

/** One ember, for the stretch from (fromX, fromY) to (x, y). */
function drop(
  world: World,
  weapon: WeaponState,
  stretch: Pick<Ember, "fromX" | "fromY" | "x" | "y">,
  life: number,
  width: number,
): void {
  const ember = Object.assign(nextEmber(world), stretch);
  ember.width = width * (1 + WIDEN * world.stats.extraProjectiles);
  ember.life = ember.full = burnTime(world, weapon, life);
}

/** A blink or a leap: the trail breaks, and the fire starts from the ship anew. */
function restart(world: World, weapon: WeaponState): void {
  weapon.rest = weapon.ran = 0;
  weapon.trailX = world.player.x;
  weapon.trailY = world.player.y;
}

/** Drops an ember for every stretch covered since the last one. */
function lay(world: World, weapon: WeaponState, life: number, width: number): void {
  settle(world, weapon);
  const { x, y } = head(world, weapon);
  const fromX = weapon.trailX ?? x;
  const fromY = weapon.trailY ?? y;
  const moved = Math.hypot(x - fromX, y - fromY);
  if (moved > BREAK || airborne(world)) return restart(world, weapon);
  if (weapon.trailX !== undefined && moved < SPACING) return;
  weapon.trailX = x;
  weapon.trailY = y;
  if (moved >= SPACING) drop(world, weapon, { fromX, fromY, x, y }, life, width);
}

function fade(world: World): void {
  const { embers } = world;
  for (let i = embers.count - 1; i >= 0; i--) {
    embers.items[i].life -= DT;
    if (embers.items[i].life <= 0) embers.release(i);
  }
}

const burnt = new Set<number>();

const due = (e: Enemy, turn: number): boolean => e.id % TURNS === turn && !e.dead && !burnt.has(e.id);

/** Burns the enemies on one ember that have not burnt this turn. Bosses are handled apart. */
function burnOn(world: World, weapon: WeaponState, ember: Ember, damage: number, turn: number): void {
  const { enemies, grid } = world;
  const n = grid.query(ember.x, ember.y, ember.width + MAX_ENEMY_RADIUS);
  for (let k = 0; k < n; k++) {
    const e = enemies.items[grid.found[k]];
    if (e.kind === "boss" || !due(e, turn) || !onEmber(e, ember)) continue;
    burnt.add(e.id);
    damageEnemy(world, e, damage, "wake");
    rekindle(world, weapon, e);
  }
}

/** Burns this turn's share of the enemies on the trail, each once however many embers it touches. */
function burn(world: World, weapon: WeaponState, damage: number, turn: number): void {
  const { embers, bosses } = world;
  burnt.clear();
  for (let i = 0; i < embers.count; i++) burnOn(world, weapon, embers.items[i], damage, turn);
  for (const boss of bosses) {
    if (!due(boss, turn) || gapTo(world, boss) > 0) continue;
    burnt.add(boss.id);
    damageEnemy(world, boss, damage, "wake");
  }
  if (burnt.size > 0) world.events.push("fire", world.player.x, world.player.y, 0, "wake");
}

/** A boss first, then the most health. */
function outranks(e: Enemy, best: Enemy | null): boolean {
  if (!best) return true;
  if (isBoss(best)) return isBoss(e) && bossFirst(e, best);
  return isBoss(e) || e.maxHp > best.maxHp;
}

const touching: Enemy[] = [];

/** What the rest of those on the trail take of a strike. */
function splash(world: World, weapon: WeaponState, damage: number, struck: Enemy): void {
  const share = weapon.ran ? AFTERBURNER.pressed : AFTERBURNER.spark;
  for (const e of touching) {
    if (e === struck) continue;
    damageEnemy(world, e, damage * share, "wake");
    rekindle(world, weapon, e);
  }
}

/** The Afterburner's strike. Returns its target, or null when nothing is in reach. */
function scorch(world: World, weapon: WeaponState, damage: number): Enemy | null {
  const { enemies } = world;
  let target: Enemy | null = null;
  touching.length = 0;
  for (let i = 0; i < enemies.count; i++) {
    const e = enemies.items[i];
    if (e.dead) continue;
    const gap = gapTo(world, e);
    if (gap <= 0) touching.push(e);
    if (gap <= AFTERBURNER.strike && outranks(e, target)) target = e;
  }
  if (!target) return null;
  const from = closestEmber(world, target);
  world.events.push("fire", from.x, from.y, 0, "afterburner", target.x, target.y);
  damageEnemy(world, target, damage, "wake");
  rekindle(world, weapon, target);
  splash(world, weapon, damage, target);
  return target;
}

/** The Afterburner strikes and throws its sparks together. Without a target it looks again shortly. */
function jet(world: World, weapon: WeaponState): void {
  const damage = AFTERBURNER.damage * weapon.boost;
  const target = scorch(world, weapon, damage);
  if (!target) {
    weapon.timer = 0.1;
    return;
  }
  weapon.timer = cooldown(world, AFTERBURNER.rehit);
  throwSparks(world, AFTERBURNER, damage, target);
}

export function updateWake(world: World, weapon: WeaponState): void {
  const stats = formStats(weapon);
  fade(world);
  lay(world, weapon, stats.life, stats.width);
  if (weapon.evolved === "snare") updateSnare(world, weapon);
  if (world.embers.count === 0) {
    weapon.timer = Math.max(weapon.timer, 0);
    return;
  }
  if (weapon.timer > 0) return;
  if (weapon.evolved === "afterburner") {
    jet(world, weapon);
    return;
  }
  weapon.turn = ((weapon.turn ?? 0) + 1) % TURNS;
  burn(world, weapon, stats.damage * weapon.boost, weapon.turn);
  if (weapon.turn === 0) throwSparks(world, stats, stats.damage * weapon.boost);
  // Added to what is left, so turns shorter than a few ticks still keep their pace.
  weapon.timer += cooldown(world, stats.rehit) / TURNS;
}
