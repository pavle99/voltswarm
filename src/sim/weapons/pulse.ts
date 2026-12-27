import { cooldown, damageEnemy } from "../combat.ts";
import { DT } from "../constants.ts";
import { anchored, MAX_ENEMY_RADIUS } from "../enemies/enemy-core.ts";
import type { Enemy, Ring, World, WeaponState } from "../types.ts";
import { falloff } from "./falloff.ts";
import { distanceInReach, toughest } from "./focus.ts";

const SPEED = 520;
/** Distance between the rings Splitter adds, so they arrive one after another. */
const ECHO_GAP = 90;
const KNOCKBACK = 16;

export function pulseStats(level: number) {
  return { damage: 40 + 23 * (level - 1), radius: 230 + 18 * (level - 1), cooldown: 2.8 };
}

/** A plain ring hits hardest up close: full damage out to CORE of its radius, EDGE of it from FAR on. */
export const PULSE_CORE = 0.52;
const PULSE_FAR = 0.7;
const PULSE_EDGE = 0.15;
/** Damage of each extra ring Splitter adds, as a share of the first. */
export const ECHO_SHARE = 0.35;

/**
 * Undertow, the control path: the ring goes out and comes back to the player, dragging in what it
 * strikes (no closer than `hold`) and erasing enemy shots.
 */
export const UNDERTOW = { damage: 42, radius: 340, cooldown: 2.4, pullOut: 40, pullBack: 75, hold: 130 };

/**
 * Nova, the focus path: after a long charge, one blast. The toughest enemy, the boss and elites
 * take all of it, everyone else in reach only `splash` of it. Each Splitter ring adds `echo`.
 */
export const NOVA = { damage: 780, radius: 360, cooldown: 4, splash: 0.16, echo: 0.2 };
/** Share of the gap to the player a returning ring closes each tick. */
const HOMING = 0.12;

/** One instant blast around the player. It waits, charged, until something is in reach. */
function nova(world: World, weapon: WeaponState): void {
  const target = toughest(world, NOVA.radius);
  if (!target) {
    weapon.timer = 0.1;
    return;
  }
  const { x, y } = world.player;
  const damage = NOVA.damage * weapon.boost * (1 + NOVA.echo * world.stats.extraProjectiles);
  world.events.push("fire", x, y, NOVA.radius, "nova");
  for (let i = 0; i < world.enemies.count; i++) {
    const e = world.enemies.items[i];
    const d = distanceInReach(e, x, y, NOVA.radius);
    if (d < 0) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    const full = e === target || e.elite || anchored(e);
    const k = d > 0 ? (KNOCKBACK * 3) / d : 0;
    damageEnemy(world, e, full ? damage : damage * NOVA.splash, "pulse", dx * k, dy * k);
  }
  weapon.timer = cooldown(world, NOVA.cooldown);
}

export function updatePulse(world: World, weapon: WeaponState): void {
  if (weapon.timer > 0) return;
  if (weapon.evolved === "nova") return nova(world, weapon);
  const stats = weapon.evolved === "undertow" ? UNDERTOW : pulseStats(weapon.level);
  const { x, y } = world.player;
  for (let i = 0; i <= world.stats.extraProjectiles; i++) {
    const ring = world.rings.acquire();
    if (!ring) break;
    ring.x = x;
    ring.y = y;
    // Echoes start "below zero" and become visible once they grow past it.
    ring.radius = ring.prevRadius = -i * ECHO_GAP;
    ring.maxRadius = stats.radius;
    ring.speed = SPEED;
    ring.damage = stats.damage * weapon.boost * (i > 0 ? ECHO_SHARE : 1);
    ring.id = world.nextId++;
    ring.hits.clear();
    ring.undertow = weapon.evolved === "undertow";
    ring.returning = false;
    ring.dead = false;
  }
  world.events.push("fire", x, y, 0, "pulse");
  weapon.timer = cooldown(world, stats.cooldown);
}

function strike(world: World, ring: Ring, e: Enemy): void {
  if (e.dead || ring.hits.has(e.id)) return;
  const dx = e.x - ring.x;
  const dy = e.y - ring.y;
  const d = Math.hypot(dx, dy);
  // Inside the band the ring swept through this tick.
  if (d > Math.max(ring.radius, ring.prevRadius) + e.radius || d < Math.min(ring.radius, ring.prevRadius) - e.radius)
    return;
  ring.hits.add(e.id);
  if (ring.undertow) {
    const pull = Math.min(ring.returning ? UNDERTOW.pullBack : UNDERTOW.pullOut, Math.max(0, d - UNDERTOW.hold));
    const k = d > 0 ? -pull / d : 0;
    damageEnemy(world, e, ring.damage, "pulse", dx * k, dy * k);
    return;
  }
  const k = d > 0 ? KNOCKBACK / d : 0;
  const share = falloff(d, ring.maxRadius * PULSE_CORE, ring.maxRadius * PULSE_FAR, PULSE_EDGE);
  damageEnemy(world, e, ring.damage * share, "pulse", dx * k, dy * k);
}

/** Removes enemy shots the ring swept over this tick. */
function eraseShots(world: World, ring: Ring): void {
  const { shots } = world;
  const inner = Math.min(ring.radius, ring.prevRadius);
  const outer = Math.max(ring.radius, ring.prevRadius);
  for (let i = shots.count - 1; i >= 0; i--) {
    const s = shots.items[i];
    const d = Math.hypot(s.x - ring.x, s.y - ring.y);
    if (d <= outer + s.radius && d >= inner - s.radius) shots.release(i);
  }
}

/** Grows the ring, or shrinks it back towards the player. */
function moveRing(world: World, ring: Ring): void {
  ring.prevRadius = ring.radius;
  if (ring.returning) {
    ring.x += (world.player.x - ring.x) * HOMING;
    ring.y += (world.player.y - ring.y) * HOMING;
    ring.radius = Math.max(0, ring.radius - ring.speed * DT);
  } else ring.radius = Math.min(ring.maxRadius, ring.radius + ring.speed * DT);
}

function strikeSwept(world: World, ring: Ring): void {
  const { grid, enemies, boss } = world;
  const n = grid.query(ring.x, ring.y, ring.radius + MAX_ENEMY_RADIUS);
  for (let k = 0; k < n; k++) {
    const e = enemies.items[grid.found[k]];
    if (e.kind !== "boss") strike(world, ring, e);
  }
  if (boss) strike(world, ring, boss);
  if (ring.undertow) eraseShots(world, ring);
}

/** True once the ring is spent. An Undertow ring turns round first. */
function ringDone(ring: Ring): boolean {
  if (ring.returning) return ring.radius <= 0;
  if (ring.radius < ring.maxRadius) return false;
  if (!ring.undertow) return true;
  // It may strike everything once more on the way back.
  ring.returning = true;
  ring.hits.clear();
  return false;
}

export function updateRings(world: World): void {
  const { rings } = world;
  for (let i = rings.count - 1; i >= 0; i--) {
    const ring = rings.items[i];
    moveRing(world, ring);
    if (ring.radius > 0) strikeSwept(world, ring);
    if (ringDone(ring)) rings.release(i);
  }
}
