/**
 * Aegis, the Drones' third form: escorts that never leave the ship's side. They dart at what comes near,
 * ram it away and return to their place, and each snaps up an enemy shot that reaches it.
 */
import { cooldown, damageEnemy } from "../combat.ts";
import { DT } from "../constants.ts";
import { anchored, touches } from "../enemies/enemy-core.ts";
import { OVERLOAD } from "../mods/tuning.ts";
import { eachNear } from "../near.ts";
import type { Enemy, World, WeaponState } from "../types.ts";
import { MAX_DRONES, muster, type Drone } from "./drone-state.ts";
import { burst, PAYLOAD } from "./payload.ts";

export const AEGIS = {
  escorts: 8,
  /** What one ram does. */
  damage: 150,
  /** Seconds between two hits of one escort, and before it hits the same enemy again. */
  gap: 0.08,
  again: 0.4,
  /** How far from the ship they wait, and radians a second the ring turns. */
  station: 80,
  turn: 1.6,
  /** How far from the ship they go for an enemy, and how much further they chase it. */
  reach: 320,
  leash: 70,
  speed: 650,
  size: 18,
  knockback: 18,
  /** Seconds after a ram before the next one. */
  rest: 0.45,
  /** How close a shot must come to be caught, and the seconds before that escort can catch another. */
  catch: 24,
  recover: 1.4,
};

/** Share of the way to its place a waiting escort covers per tick. */
const SETTLE = 0.3;

/** Living enemies in reach this tick. */
const near: Enemy[] = [];
/** Ids of those an escort is already after. */
const hunted = new Set<number>();

function look(world: World): void {
  const { enemies, drones, player } = world;
  near.length = 0;
  hunted.clear();
  for (let i = 0; i < enemies.count; i++) {
    const e = enemies.items[i];
    if (!e.dead && touches(e, player.x, player.y, AEGIS.reach + AEGIS.leash)) near.push(e);
  }
  for (let i = 0; i < drones.count; i++) if (drones.items[i].phase === "out") hunted.add(drones.items[i].target);
}

/** The nearest enemy in reach no other escort is after. The boss and the mini-boss have room for all. */
function choose(world: World, d: Drone): Enemy | null {
  const { player } = world;
  let best: Enemy | null = null;
  let least = Infinity;
  for (const e of near) {
    if (e.dead || !touches(e, player.x, player.y, AEGIS.reach)) continue;
    if (hunted.has(e.id) && !anchored(e)) continue;
    const away = Math.hypot(e.x - d.x, e.y - d.y) - e.radius;
    if (away >= least) continue;
    best = e;
    least = away;
  }
  return best;
}

const place = { x: 0, y: 0, angle: 0 };

/** Its place in the ring round the ship. */
function stationOf(world: World, index: number): typeof place {
  const { player, drones } = world;
  place.angle = (index / drones.count) * Math.PI * 2 + world.tick * DT * AEGIS.turn;
  place.x = player.x + Math.cos(place.angle) * AEGIS.station;
  place.y = player.y + Math.sin(place.angle) * AEGIS.station;
  return place;
}

/** Flies straight at (x, y). True once it is there. */
function dart(d: Drone, x: number, y: number, speed: number): boolean {
  const dx = x - d.x;
  const dy = y - d.y;
  const away = Math.hypot(dx, dy);
  const move = speed * DT;
  d.angle = Math.atan2(dy, dx);
  if (away <= move) {
    d.x = x;
    d.y = y;
    return true;
  }
  d.x += (dx / away) * move;
  d.y += (dy / away) * move;
  return false;
}

/** What the escort has run into: its target if that is there, else any it has not just hit. */
function touched(world: World, d: Drone): Enemy | null {
  let any: Enemy | null = null;
  eachNear(world, d.x, d.y, AEGIS.size, (e) => {
    if (e.dead || (e.id === d.last && d.again > 0) || !touches(e, d.x, d.y, AEGIS.size)) return;
    if (e.id === d.target || !any) any = e;
  });
  return any;
}

/** Payload for escorts, which never run out: every so many rams one bursts. */
function payload(world: World, d: Drone, index: number, damage: number): void {
  const { rams } = world.rigs.drones;
  rams[index] = (rams[index] + 1) % PAYLOAD.every;
  if (rams[index] === 0) burst(world, d.x, d.y, damage);
}

/**
 * Rams what the escort touches, on its way or in its place, and knocks it away from the ship. Reaching the one
 * it went for sends it back to rest. True if it hit something.
 */
function ram(world: World, weapon: WeaponState, d: Drone, index: number): boolean {
  if (d.gap > 0) return false;
  const e = touched(world, d);
  if (!e) return false;
  const { player } = world;
  const damage = AEGIS.damage * weapon.boost;
  const away = Math.hypot(e.x - player.x, e.y - player.y) || 1;
  const push = AEGIS.knockback / away;
  d.gap = AEGIS.gap;
  d.last = e.id;
  d.again = AEGIS.again;
  damageEnemy(world, e, damage, "drones", (e.x - player.x) * push, (e.y - player.y) * push);
  if (d.phase === "out" && e.id === d.target) {
    d.phase = "back";
    d.target = -1;
    d.timer = cooldown(world, AEGIS.rest);
    if (weapon.mods?.includes("payload")) payload(world, d, index, damage);
  }
  return true;
}

/** Waits in its place, and darts out once rested if something is near. */
function wait(world: World, d: Drone, index: number): void {
  const { x, y, angle } = stationOf(world, index);
  d.x += (x - d.x) * SETTLE;
  d.y += (y - d.y) * SETTLE;
  d.angle = angle;
  if (d.timer > 0) return;
  const e = choose(world, d);
  if (!e) return;
  d.phase = "out";
  d.target = e.id;
  hunted.add(e.id);
  world.events.push("fire", d.x, d.y, 0, "aegis", e.x, e.y);
}

function fly(world: World, d: Drone, index: number, speed: number): void {
  if (d.phase === "docked") {
    wait(world, d, index);
    return;
  }
  if (d.phase === "out") {
    const target = near.find((e) => e.id === d.target && !e.dead);
    if (target) {
      dart(d, target.x, target.y, speed);
      return;
    }
    d.phase = "back";
    d.target = -1;
  }
  const { x, y } = stationOf(world, index);
  if (dart(d, x, y, speed)) d.phase = "docked";
}

/** Each escort that has recovered takes the first shot that reaches it. */
function catchShots(world: World, tick: number): void {
  const { drones, shots } = world;
  const { catching } = world.rigs.drones;
  for (let i = 0; i < drones.count; i++) {
    catching[i] = Math.max(0, catching[i] - tick);
    if (catching[i] > 0) continue;
    const d = drones.items[i];
    for (let k = shots.count - 1; k >= 0; k--) {
      const s = shots.items[k];
      if (Math.hypot(s.x - d.x, s.y - d.y) > AEGIS.catch + s.radius) continue;
      world.events.push("block", s.x, s.y);
      shots.release(k);
      catching[i] = cooldown(world, AEGIS.recover);
      break;
    }
  }
}

export function updateAegis(world: World, weapon: WeaponState): void {
  const { drones, rigs } = world;
  muster(world, Math.min(MAX_DRONES, AEGIS.escorts + world.stats.extraProjectiles));
  const { catching, rams } = rigs.drones;
  while (catching.length < drones.count) {
    catching.push(0);
    // Staggered, so Payload's bursts don't all come at once.
    rams.push(rams.length % PAYLOAD.every);
  }
  // It has no recharge to stretch, so Overload slows its rest between rams instead.
  const tick = weapon.mods?.includes("overload") ? DT * OVERLOAD.rate : DT;
  const speed = Math.max(AEGIS.speed, world.stats.moveSpeed * 1.5);
  look(world);
  let shown = false;
  for (let i = 0; i < drones.count; i++) {
    const d = drones.items[i];
    d.px = d.x;
    d.py = d.y;
    d.timer -= tick;
    d.gap -= tick;
    d.again -= tick;
    fly(world, d, i, speed);
    if (!ram(world, weapon, d, i) || shown) continue;
    shown = true;
    world.events.push("fire", d.x, d.y, 0, "aegisram", d.x + Math.cos(d.angle), d.y + Math.sin(d.angle));
  }
  catchShots(world, tick);
}
