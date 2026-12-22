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

export function updatePulse(world: World, weapon: WeaponState): void {
  if (weapon.timer > 0) return;
  const stats = pulseStats(weapon.level);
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
  if (d > ring.radius + e.radius || d < ring.prevRadius - e.radius) return;
  ring.hits.add(e.id);
  const k = d > 0 ? KNOCKBACK / d : 0;
  damageEnemy(world, e, ring.damage, 'pulse', dx * k, dy * k);
}

export function updateRings(world: World): void {
  const { rings, grid, enemies, boss } = world;
  for (let i = rings.count - 1; i >= 0; i--) {
    const ring = rings.items[i]!;
    ring.prevRadius = ring.radius;
    ring.radius = Math.min(ring.maxRadius, ring.radius + ring.speed * DT);
    if (ring.radius > 0) {
      const n = grid.query(ring.x, ring.y, ring.radius + MAX_ENEMY_RADIUS);
      for (let k = 0; k < n; k++) {
        const e = enemies.items[grid.found[k]!]!;
        if (e.kind !== 'boss') strike(world, ring, e);
      }
      if (boss) strike(world, ring, boss);
    }
    if (ring.radius >= ring.maxRadius) rings.release(i);
  }
}
