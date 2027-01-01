/** Entangle: critical hits slow enemies, and slowed or hooked ones pass part of every hit on to a neighbour. */
import { damageEnemy } from "../combat.ts";
import { MAX_ENEMY_RADIUS } from "../enemies/enemy-core.ts";
import type { Enemy, World } from "../types.ts";
import { ENTANGLE } from "./tuning.ts";

function neighbour(world: World, x: number, y: number, from: number): Enemy | null {
  const { grid, enemies, bosses } = world;
  let best: Enemy | null = null;
  let gap = ENTANGLE.reach;
  const consider = (e: Enemy): void => {
    if (e.dead || e.id === from) return;
    const next = Math.hypot(e.x - x, e.y - y) - e.radius;
    if (next >= gap) return;
    gap = next;
    best = e;
  };
  for (const boss of bosses) consider(boss);
  const n = grid.query(x, y, ENTANGLE.reach + MAX_ENEMY_RADIUS);
  for (let k = 0; k < n; k++) consider(enemies.items[grid.found[k]]);
  return best;
}

export function updateEntangle(world: World): void {
  const { passes } = world.mythicState;
  for (const p of passes) {
    const e = neighbour(world, p.x, p.y, p.from);
    if (!e) continue;
    world.events.push("arc", p.x, p.y, 0, "entangle", e.x, e.y);
    damageEnemy(world, e, p.damage, "entangle", 0, 0, false);
  }
  passes.length = 0;
}
