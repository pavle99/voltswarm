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
    const e = world.enemies.items[world.grid.found[k]];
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

/** Stormweb: how many enemies it can reach, and how many ways it forks at each. */
export const WEB = { targets: 13, forks: 2, cooldown: 0.9 };
/** Struck enemies still waiting to fork. */
const web: Enemy[] = [];

/** Every struck enemy passes the charge on, so the bolt spreads as a tree. */
function updateWeb(world: World, weapon: WeaponState): void {
  const targets = WEB.targets + 2 * world.stats.extraProjectiles;
  const damage = arcStats(weapon.level).damage * weapon.boost;
  const { x, y } = world.player;
  hit.clear();
  web.length = 0;
  const strike = (fromX: number, fromY: number, e: Enemy) => {
    world.events.push('arc', fromX, fromY, 0, 'stormweb', e.x, e.y);
    hit.add(e.id);
    web.push(e);
    damageEnemy(world, e, damage, 'arc');
  };
  const first = nearest(world, x, y, RANGE, hit);
  if (first) {
    world.events.push('fire', x, y, 0, 'arc');
    strike(x, y, first);
  }
  for (let i = 0; i < web.length; i++) {
    const from = web[i];
    for (let f = 0; f < WEB.forks && hit.size < targets; f++) {
      const e = nearest(world, from.x, from.y, JUMP, hit);
      if (!e) break;
      strike(from.x, from.y, e);
    }
  }
  weapon.timer = first ? cooldown(world, WEB.cooldown) : 0.1;
}

/** Chain lightning: strikes the nearest enemy, then jumps between neighbours. */
export function updateArc(world: World, weapon: WeaponState): void {
  if (weapon.timer > 0) return;
  if (weapon.evolved === 'stormweb') return updateWeb(world, weapon);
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
