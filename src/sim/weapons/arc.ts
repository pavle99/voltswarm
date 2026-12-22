import { cooldown, damageEnemy } from '../combat.ts';
import type { Enemy, World, WeaponState } from '../types.ts';

const RANGE = 340;
const JUMP = 170;

export function arcStats(level: number) {
  return { damage: 12 + 5 * (level - 1), targets: 2 + level, cooldown: 1.15 - 0.08 * (level - 1) };
}

/** Closest living enemy within range that this bolt has not hit yet. */
function nearest(world: World, x: number, y: number, range: number, hit: Set<number>): Enemy | null {
  const n = world.grid.query(x, y, range);
  let best: Enemy | null = null;
  let bestD = range * range;
  for (let k = 0; k < n; k++) {
    const e = world.enemies.items[world.grid.found[k]!]!;
    if (e.dead || hit.has(e.id)) continue;
    const d = (e.x - x) ** 2 + (e.y - y) ** 2;
    if (d < bestD) {
      best = e;
      bestD = d;
    }
  }
  // The boss is large, so measure to its edge.
  const boss = world.boss;
  if (boss && !boss.dead && !hit.has(boss.id)) {
    const edge = Math.max(0, Math.hypot(boss.x - x, boss.y - y) - boss.radius);
    if (edge < range && (!best || edge * edge < bestD)) return boss;
  }
  return best;
}

const hit = new Set<number>();

/** Chain lightning: strikes the nearest enemy, then jumps between neighbours. */
export function updateArc(world: World, weapon: WeaponState): void {
  if (weapon.timer > 0) return;
  const stats = arcStats(weapon.level);
  const targets = stats.targets + world.stats.extraProjectiles;
  hit.clear();
  let x = world.player.x;
  let y = world.player.y;
  let range = RANGE;
  for (let i = 0; i < targets; i++) {
    const e = nearest(world, x, y, range, hit);
    if (!e) break;
    if (i === 0) world.events.push('fire', x, y, 0, 'arc');
    world.events.push('arc', x, y, 0, 'arc', e.x, e.y);
    hit.add(e.id);
    x = e.x;
    y = e.y;
    range = JUMP;
    damageEnemy(world, e, stats.damage * weapon.boost, 'arc');
  }
  // Nothing in range: look again shortly.
  weapon.timer = hit.size > 0 ? cooldown(world, stats.cooldown) : 0.1;
}
