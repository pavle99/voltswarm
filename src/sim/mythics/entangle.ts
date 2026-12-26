/** Entangle: critical hits slow enemies, and slowed or hooked ones pass part of every hit on to a neighbour. */
import { damageEnemy } from "../combat.ts";
import { MAX_ENEMY_RADIUS } from "../enemies/enemy-core.ts";
import type { DamageSource, Enemy, World } from "../types.ts";

/** At most `most` hits are passed on per tick, so a screenful of them stays cheap. */
export const ENTANGLE = { share: 0.4, slow: 1.5, reach: 140, most: 40 };

const hooked = ({ hooks }: World, e: Enemy): boolean => {
  for (let i = 0; i < hooks.count; i++) if (hooks.items[i].target === e.id && hooks.items[i].size > 0) return true;
  return false;
};

/** `damage` is the hit before any bonus: those are added when it lands on the neighbour. */
export function entangle(world: World, e: Enemy, damage: number, source: DamageSource, crit: boolean): void {
  if (source === "entangle" || source === "chain") return;
  if (crit) e.slow = Math.max(e.slow, ENTANGLE.slow);
  const { passes } = world.mythicState;
  if (passes.length >= ENTANGLE.most || !(e.slow > 0 || hooked(world, e))) return;
  passes.push({ x: e.x, y: e.y, damage: damage * ENTANGLE.share, from: e.id });
}

function neighbour(world: World, x: number, y: number, from: number): Enemy | null {
  const { grid, enemies, boss } = world;
  let best: Enemy | null = null;
  let gap = ENTANGLE.reach;
  const consider = (e: Enemy): void => {
    if (e.dead || e.id === from) return;
    const next = Math.hypot(e.x - x, e.y - y) - e.radius;
    if (next >= gap) return;
    gap = next;
    best = e;
  };
  if (boss) consider(boss);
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
