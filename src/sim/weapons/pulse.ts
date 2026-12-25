import { cooldown, damageEnemy } from '../combat.ts';
import { DT } from '../constants.ts';
import { MAX_ENEMY_RADIUS } from '../enemies.ts';
import type { Enemy, Ring, World, WeaponState } from '../types.ts';

const SPEED = 520;
/** Distance between the rings Splitter adds, so they arrive one after another. */
const ECHO_GAP = 90;
const KNOCKBACK = 16;

export function pulseStats(level: number) {
  return { damage: 14 + 7 * (level - 1), radius: 190 + 34 * level, cooldown: 3.2 - 0.25 * (level - 1) };
}

/** Undertow: the ring goes out and comes back to the player. */
export const UNDERTOW = { damage: 36, radius: 390, cooldown: 2.5 };
/** Share of the gap to the player a returning ring closes each tick. */
const HOMING = 0.12;

export function updatePulse(world: World, weapon: WeaponState): void {
  if (weapon.timer > 0) return;
  const stats = weapon.evolved === 'undertow' ? UNDERTOW : pulseStats(weapon.level);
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
    ring.damage = stats.damage * weapon.boost;
    ring.id = world.nextId++;
    ring.hits.clear();
    ring.undertow = weapon.evolved === 'undertow';
    ring.returning = false;
    ring.dead = false;
  }
  world.events.push('fire', x, y, 0, 'pulse');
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
  const k = d > 0 ? KNOCKBACK / d : 0;
  damageEnemy(world, e, ring.damage, 'pulse', dx * k, dy * k);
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

export function updateRings(world: World): void {
  const { rings, grid, enemies, boss } = world;
  for (let i = rings.count - 1; i >= 0; i--) {
    const ring = rings.items[i];
    ring.prevRadius = ring.radius;
    if (ring.returning) {
      ring.x += (world.player.x - ring.x) * HOMING;
      ring.y += (world.player.y - ring.y) * HOMING;
      ring.radius = Math.max(0, ring.radius - ring.speed * DT);
    } else ring.radius = Math.min(ring.maxRadius, ring.radius + ring.speed * DT);
    if (ring.radius > 0) {
      const n = grid.query(ring.x, ring.y, ring.radius + MAX_ENEMY_RADIUS);
      for (let k = 0; k < n; k++) {
        const e = enemies.items[grid.found[k]];
        if (e.kind !== 'boss') strike(world, ring, e);
      }
      if (boss) strike(world, ring, boss);
      if (ring.undertow) eraseShots(world, ring);
    }
    if (ring.returning) {
      if (ring.radius <= 0) rings.release(i);
    } else if (ring.radius >= ring.maxRadius) {
      // It may strike everything once more on the way back.
      if (ring.undertow) {
        ring.returning = true;
        ring.hits.clear();
      } else rings.release(i);
    }
  }
}
