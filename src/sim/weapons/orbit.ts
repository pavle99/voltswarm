import { cooldown, damageEnemy } from '../combat.ts';
import { DT, MAX_BLADES } from '../constants.ts';
import { MAX_ENEMY_RADIUS, touches } from '../enemies.ts';
import type { Enemy, World, WeaponState } from '../types.ts';

const BLADE_RADIUS = 14;
const SPIN = 3.2;

export function orbitStats(level: number) {
  return { damage: 9 + 3 * (level - 1), blades: 2 + Math.floor(level / 2), radius: 92 + 9 * level, rehit: 0.45 };
}

function hit(world: World, e: Enemy, damage: number, rehit: number): void {
  e.bladeCd = cooldown(world, rehit);
  const dx = e.x - world.player.x;
  const dy = e.y - world.player.y;
  const d = Math.hypot(dx, dy) || 1;
  damageEnemy(world, e, damage, 'orbit', (dx / d) * 10, (dy / d) * 10);
}

/** Blades circling the player, cutting whatever they touch. */
export function updateOrbit(world: World, weapon: WeaponState): void {
  const stats = orbitStats(weapon.level);
  const count = Math.min(MAX_BLADES, stats.blades + world.stats.extraProjectiles);
  const { blades, player, grid, enemies, boss } = world;
  const base = world.time * SPIN;

  // A new blade has no previous position, so it must not interpolate from one.
  const before = blades.count;
  while (blades.count < count) blades.acquire();

  for (let i = 0; i < blades.count; i++) {
    const b = blades.items[i]!;
    b.angle = base + (i / count) * Math.PI * 2;
    b.px = b.x;
    b.py = b.y;
    b.x = player.x + Math.cos(b.angle) * stats.radius;
    b.y = player.y + Math.sin(b.angle) * stats.radius;
    if (i >= before) {
      b.px = b.x;
      b.py = b.y;
    }
    const n = grid.query(b.x, b.y, BLADE_RADIUS + MAX_ENEMY_RADIUS);
    for (let k = 0; k < n; k++) {
      const e = enemies.items[grid.found[k]!]!;
      if (!e.dead && e.bladeCd <= 0 && e.kind !== 'boss' && touches(e, b.x, b.y, BLADE_RADIUS)) {
        hit(world, e, stats.damage * weapon.boost, stats.rehit);
      }
    }
    if (boss && !boss.dead && boss.bladeCd <= 0 && touches(boss, b.x, b.y, BLADE_RADIUS)) {
      hit(world, boss, stats.damage * weapon.boost, stats.rehit);
    }
  }
  if (weapon.timer <= 0) {
    // The hum, once per turn.
    world.events.push('fire', player.x, player.y, 0, 'orbit');
    weapon.timer = (Math.PI * 2) / SPIN - DT / 2;
  }
}
