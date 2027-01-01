/** Prism, lance's third form: one beam that bounces from enemy to enemy, lighter with every bounce. */
import { cooldown, damageEnemy } from "../combat.ts";
import type { Enemy, World, WeaponState } from "../types.ts";
import { bossInReach, distanceInReach } from "./focus.ts";
import { layBurn } from "./lance-afterglow.ts";

export const PRISM = {
  damage: 260,
  width: 20,
  cooldown: 1,
  reach: 520,
  hop: 260,
  bounces: 9,
  /** Share of a leg's damage and width the next one keeps. */
  fade: 0.92,
  /** Bounces each extra projectile adds. */
  perExtra: 3,
};

/** Struck by the shot being traced. */
const struck = new Set<number>();

/** The nearest enemy, by its edge, that this shot has not crossed yet. A boss goes first if `bossFirst`. */
function nextEnemy(world: World, x: number, y: number, range: number, bossFirst: boolean): Enemy | null {
  const boss = bossFirst && bossInReach(world, x, y, range, struck);
  if (boss) return boss;
  let best: Enemy | null = null;
  let gap = Infinity;
  for (let i = 0; i < world.enemies.count; i++) {
    const e = world.enemies.items[i];
    const d = distanceInReach(e, x, y, range);
    if (d < 0 || struck.has(e.id)) continue;
    if (d - e.radius >= gap) continue;
    best = e;
    gap = d - e.radius;
  }
  return best;
}

/** One straight leg: hurts whatever lies on it that the shot has not hurt already. */
function leg(world: World, x: number, y: number, to: Enemy, damage: number, width: number): void {
  const { x: x2, y: y2 } = to;
  const length = Math.hypot(x2 - x, y2 - y) || 1;
  const dx = (x2 - x) / length;
  const dy = (y2 - y) / length;
  world.events.push("beam", x, y, width, "lance", x2, y2);
  for (let i = 0; i < world.enemies.count; i++) {
    const e = world.enemies.items[i];
    if (e.dead || struck.has(e.id)) continue;
    const along = Math.min(length, Math.max(0, (e.x - x) * dx + (e.y - y) * dy));
    if (e !== to && Math.hypot(e.x - x - dx * along, e.y - y - dy * along) > e.radius + width) continue;
    struck.add(e.id);
    damageEnemy(world, e, damage, "lance", dx * 10, dy * 10);
  }
}

export function updatePrism(world: World, weapon: WeaponState): void {
  if (weapon.timer > 0) return;
  let { x, y } = world.player;
  struck.clear();
  let to = nextEnemy(world, x, y, PRISM.reach, true);
  if (!to) {
    weapon.timer = 0.1;
    return;
  }
  world.events.push("fire", x, y, 0, "prism");
  const legs = 1 + PRISM.bounces + PRISM.perExtra * world.stats.extraProjectiles;
  let share = 1;
  for (let i = 0; i < legs && to; i++) {
    const damage = PRISM.damage * share * weapon.boost;
    leg(world, x, y, to, damage, PRISM.width * share);
    layBurn(world, weapon, x, y, to.x, to.y, PRISM.width * share, damage);
    ({ x, y } = to);
    share *= PRISM.fade;
    to = nextEnemy(world, x, y, PRISM.hop, false);
  }
  weapon.timer = cooldown(world, PRISM.cooldown);
}
