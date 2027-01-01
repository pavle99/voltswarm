/** Drones: small craft that leave the ship, ram enemies of their own choosing and come back to recharge. */
import { isBoss } from "../bosses/fight.ts";
import { cooldown, damageEnemy } from "../combat.ts";
import { DT } from "../constants.ts";
import { MAX_ENEMY_RADIUS, touches } from "../enemies/enemy-core.ts";
import type { Enemy, World, WeaponState } from "../types.ts";
import { updateAegis } from "./aegis.ts";
import { coast, flyHome, flyTo, hover } from "./drone-flight.ts";
import { MAX_DRONES, muster, type Drone } from "./drone-state.ts";
import { bossInReach, toughest } from "./focus.ts";
import { burst, PAYLOAD } from "./payload.ts";

interface Form {
  /** What a drone does to an enemy it rams. */
  damage: number;
  drones: number;
  /** Seconds it stays out, and seconds it then recharges. */
  flight: number;
  recharge: number;
  /** How far from the ship it looks for enemies. */
  reach: number;
  speed: number;
  /** Radians per second it can turn. */
  turn: number;
  /** How far around it bites. */
  size: number;
  /** Seconds between two bites of one drone. */
  gap: number;
  /** Seconds before one drone bites the same enemy again: at least as long as it takes to cross the boss. */
  again: number;
  /** Seconds it shoots on past its target. */
  coast: number;
}

export function droneStats(level: number) {
  return {
    damage: 11 + 10 * (level - 1) + 3 * (level - 1) ** 2,
    drones: 2 + Math.floor((level - 1) / 2),
    flight: 2.4 + 0.3 * (level - 1),
    recharge: 1.2 - 0.1 * (level - 1),
  };
}

/** What stays the same at every level. */
const PLAIN = { reach: 340, speed: 480, turn: 7, size: 12, gap: 0.1, again: 0.35, coast: 0.14 };

/** Hive, the crowd path: a cloud of quick little drones that are nearly always out. */
export const HIVE: Form = {
  damage: 56,
  drones: 16,
  flight: 6,
  recharge: 0.7,
  reach: 380,
  speed: 560,
  turn: 9,
  size: 10,
  gap: 0.1,
  // Long, so a lone enemy is no feast for the whole cloud.
  again: 0.9,
  coast: 0.1,
};

/**
 * Wolfpack, the focus path: heavy drones that all hunt the toughest enemy. Every bite in a row on the same
 * one adds `step` of the damage to the next, up to `most` bites. They shove through whatever is in the way:
 * all others within `wide` of a drone take `graze` of the damage.
 */
export const WOLFPACK: Form & { step: number; most: number; wide: number; graze: number } = {
  damage: 74,
  drones: 4,
  flight: 5,
  recharge: 0.9,
  reach: 380,
  speed: 540,
  turn: 8,
  size: 17,
  gap: 0.1,
  again: 0.35,
  coast: 0.18,
  step: 0.08,
  most: 15,
  wide: 44,
  graze: 0.45,
};

/** Beyond its reach by this much a drone gives up and heads for the ship. */
const LEASH = 120;
/** Launches are spread over this share of a drone's round, so some are always out. */
const SPREAD = 0.6;
/** Choosing a target looks at every enemy in reach, so only this many drones choose in one tick. */
const CHOICES = 5;
const KNOCKBACK = 7;

const plain: Form = { ...PLAIN, ...droneStats(1) };

function formStats(weapon: WeaponState): Form {
  if (weapon.evolved === "hive") return HIVE;
  return weapon.evolved === "wolfpack" ? WOLFPACK : Object.assign(plain, droneStats(weapon.level));
}

/** Living enemies in reach of the ship this tick. */
const near: Enemy[] = [];
/** Those of them that a drone is after, by id. */
const hunted = new Map<number, Enemy | null>();
let choices = 0;

/** Finds the enemies in reach and the drones' targets among them. */
function look(world: World, reach: number): void {
  const { enemies, drones, player } = world;
  near.length = 0;
  hunted.clear();
  choices = CHOICES;
  for (let i = 0; i < drones.count; i++) if (drones.items[i].target >= 0) hunted.set(drones.items[i].target, null);
  for (let i = 0; i < enemies.count; i++) {
    const e = enemies.items[i];
    if (e.dead || !touches(e, player.x, player.y, reach)) continue;
    near.push(e);
    if (hunted.has(e.id)) hunted.set(e.id, e);
  }
}

/** The closest enemy for this drone, rather one ahead than one behind. Those others are after only if none is free. */
function nextTarget(d: Drone): Enemy | null {
  const dx = Math.cos(d.angle);
  const dy = Math.sin(d.angle);
  let best: Enemy | null = null;
  let least = Infinity;
  for (const e of near) {
    if (e.dead) continue;
    const x = e.x - d.x;
    const y = e.y - d.y;
    const away = Math.sqrt(x * x + y * y);
    const taken = hunted.has(e.id) || (e.id === d.last && d.again > 0);
    const cost = away * 1.4 - (x * dx + y * dy) * 0.4 - e.radius + (taken ? 1e4 : 0);
    if (cost >= least) continue;
    best = e;
    least = cost;
  }
  return best;
}

/** The enemy the whole pack is after: a boss, else the one it is already on, else the toughest. */
function prey(world: World, weapon: WeaponState): Enemy | null {
  const boss = bossInReach(world, world.player.x, world.player.y, WOLFPACK.reach);
  if (boss) return boss;
  return near.find((e) => e.id === weapon.target && !e.dead) ?? toughest(world, WOLFPACK.reach);
}

/** Settles what the pack hunts. A new target starts the ramp over. */
function stalk(world: World, weapon: WeaponState): Enemy | null {
  const found = near.length ? prey(world, weapon) : null;
  if (found && found.id !== weapon.target) {
    weapon.target = found.id;
    weapon.ramp = 0;
  }
  return found;
}

function choose(d: Drone, pack: Enemy | null): Enemy | null {
  if (choices <= 0) return null;
  choices--;
  const e = pack && !pack.dead ? pack : nextTarget(d);
  if (!e) return null;
  d.target = e.id;
  d.chase = 0;
  hunted.set(e.id, e);
  return e;
}

/** Sends out the next drone that has recharged, off to one side so it swoops in. */
function launch(world: World, weapon: WeaponState, stats: Form, pack: Enemy | null): void {
  const { drones } = world;
  if (weapon.timer > 0 || near.length === 0) return;
  for (let i = 0; i < drones.count; i++) {
    const d = drones.items[i];
    if (d.phase !== "docked" || d.timer > 0) continue;
    const e = choose(d, pack);
    if (!e) return;
    d.phase = "out";
    d.timer = stats.flight;
    d.coast = 0;
    d.angle = Math.atan2(e.y - d.y, e.x - d.x) + (i % 2 ? 0.8 : -0.8);
    weapon.timer = ((stats.flight + cooldown(world, stats.recharge)) / drones.count) * SPREAD;
    world.events.push("fire", d.x, d.y, 0, "drones", e.x, e.y);
    return;
  }
}

function canBite(d: Drone, e: Enemy, size: number): boolean {
  return !e.dead && (e.id !== d.last || d.again <= 0) && touches(e, d.x, d.y, size);
}

/** What the drone runs into: its target if that is there, else any. */
function touched(world: World, d: Drone, size: number): Enemy | null {
  const { enemies, grid, bosses } = world;
  // Too big for the grid query's margin. One it is not after only gets in the way.
  const inWay = bosses.filter((b) => canBite(d, b, size));
  if (inWay.length > 0) return inWay.find((b) => b.id === d.target) ?? inWay[0];
  let any: Enemy | null = null;
  const n = grid.query(d.x, d.y, size + MAX_ENEMY_RADIUS);
  for (let k = 0; k < n; k++) {
    const e = enemies.items[grid.found[k]];
    if (e.kind === "boss" || !canBite(d, e, size)) continue;
    if (e.id === d.target) return e;
    any ??= e;
  }
  return any;
}

/** Damage of a bite. The pack's bites on its target build up, the others are light. */
function force(weapon: WeaponState, stats: Form, e: Enemy): number {
  const damage = stats.damage * weapon.boost;
  if (weapon.evolved !== "wolfpack") return damage;
  if (e.id !== weapon.target) return damage * WOLFPACK.graze;
  const ramp = weapon.ramp ?? 0;
  weapon.ramp = Math.min(WOLFPACK.most, ramp + 1);
  return damage * (1 + WOLFPACK.step * ramp);
}

/** A heavy drone hurts everything around it but the pack's target, which only takes real bites. */
function shove(world: World, d: Drone, damage: number, spared: Enemy, target: number | undefined): void {
  const { enemies, grid, bosses } = world;
  const n = grid.query(d.x, d.y, WOLFPACK.wide + MAX_ENEMY_RADIUS);
  for (let k = 0; k < n; k++) {
    const e = enemies.items[grid.found[k]];
    if (e === spared || e.dead || e.kind === "boss" || e.id === target) continue;
    if (touches(e, d.x, d.y, WOLFPACK.wide)) damageEnemy(world, e, damage, "drones");
  }
  if (!isBoss(spared)) return;
  for (const boss of bosses)
    if (boss !== spared && boss.id !== target && touches(boss, d.x, d.y, WOLFPACK.wide))
      damageEnemy(world, boss, damage, "drones");
}

/** Payload: a bite this close to the end of the flight is the last one. It bursts and the drone turns back. */
function lastBite(world: World, d: Drone, damage: number): void {
  if (d.phase !== "out" || d.timer > PAYLOAD.within) return;
  burst(world, d.x, d.y, damage);
  d.phase = "back";
  d.target = -1;
  d.chase = d.coast = 0;
}

/** Bites what the drone touches. True if it did. */
function bite(world: World, weapon: WeaponState, d: Drone, stats: Form): boolean {
  d.gap -= DT;
  d.again -= DT;
  if (d.gap > 0) return false;
  const e = touched(world, d, stats.size);
  if (!e) return false;
  d.gap = stats.gap;
  d.last = e.id;
  d.again = stats.again;
  damageEnemy(
    world,
    e,
    force(weapon, stats, e),
    "drones",
    Math.cos(d.angle) * KNOCKBACK,
    Math.sin(d.angle) * KNOCKBACK,
  );
  if (weapon.evolved === "wolfpack") shove(world, d, stats.damage * weapon.boost * WOLFPACK.graze, e, weapon.target);
  if (e.id === d.target) {
    d.target = -1;
    d.coast = stats.coast;
  }
  if (weapon.mods?.includes("payload")) lastBite(world, d, stats.damage * weapon.boost);
  return true;
}

/** Back at the ship: it only recharges for the time it was out. */
function dock(world: World, d: Drone, stats: Form): void {
  d.phase = "docked";
  d.target = -1;
  d.timer = cooldown(world, stats.recharge) * (1 - Math.max(0, d.timer) / stats.flight);
}

/** The enemy the drone is after, or a new one if that is gone. */
function aim(d: Drone, pack: Enemy | null): Enemy | null {
  const e = hunted.get(d.target);
  return e && !e.dead ? e : choose(d, pack);
}

/** Flies one drone that is out: past what it rammed, at its target, or home if there is none. */
function hunt(world: World, d: Drone, index: number, stats: Form, speed: number, pack: Enemy | null): void {
  const { player } = world;
  if (Math.hypot(d.x - player.x, d.y - player.y) > stats.reach + LEASH) {
    d.target = -1;
    d.coast = 0;
    flyHome(d, index, player, speed, stats.turn);
    return;
  }
  if (d.coast > 0) {
    coast(d, index, speed);
    return;
  }
  const e = aim(d, pack);
  if (e) flyTo(d, e.x, e.y, speed, stats.turn);
  else if (flyHome(d, index, player, speed, stats.turn) && near.length === 0) dock(world, d, stats);
}

/** Moves one drone. */
function fly(world: World, d: Drone, index: number, stats: Form, pack: Enemy | null): void {
  d.px = d.x;
  d.py = d.y;
  if (d.phase === "docked") {
    d.timer -= DT;
    hover(d, index, world.player);
    return;
  }
  // Always clearly faster than the ship.
  const speed = Math.max(stats.speed, world.stats.moveSpeed * 1.5);
  if (d.phase === "out") {
    d.timer -= DT;
    if (d.timer <= 0) {
      d.phase = "back";
      d.target = -1;
      d.chase = 0;
    } else hunt(world, d, index, stats, speed, pack);
  }
  if (d.phase === "back" && flyHome(d, index, world.player, speed, stats.turn)) dock(world, d, stats);
}

export function updateDrones(world: World, weapon: WeaponState): void {
  if (weapon.evolved === "aegis") return updateAegis(world, weapon);
  const { drones } = world;
  const stats = formStats(weapon);
  muster(world, Math.min(MAX_DRONES, stats.drones + world.stats.extraProjectiles));
  look(world, stats.reach);
  const pack = weapon.evolved === "wolfpack" ? stalk(world, weapon) : null;
  launch(world, weapon, stats, pack);
  // One event a tick is enough to see and hear.
  let shown = false;
  for (let i = 0; i < drones.count; i++) {
    const d = drones.items[i];
    fly(world, d, i, stats, pack);
    if (d.phase === "docked" || !bite(world, weapon, d, stats) || shown) continue;
    shown = true;
    const ramp = weapon.evolved === "wolfpack" ? (weapon.ramp ?? 0) / WOLFPACK.most : 0;
    world.events.push("fire", d.x, d.y, ramp, "dronebite", d.x + Math.cos(d.angle), d.y + Math.sin(d.angle));
  }
}
