/** Gem Volley: every gem collected fires bolts at the enemies closest to the ship. */
import { damageEnemy } from "../combat.ts";
import { MAX_ENEMY_RADIUS } from "../enemies/enemy-core.ts";
import type { Enemy, World } from "../types.ts";
import { strength } from "./strength.ts";
import { VOLLEY } from "./tuning.ts";

function closest(world: World): Enemy | null {
  const { grid, enemies, bosses, player } = world;
  let best: Enemy | null = null;
  let gap = VOLLEY.reach;
  const consider = (e: Enemy): void => {
    if (e.dead) return;
    const next = Math.hypot(e.x - player.x, e.y - player.y) - e.radius;
    if (next >= gap) return;
    gap = next;
    best = e;
  };
  for (const boss of bosses) consider(boss);
  const n = grid.query(player.x, player.y, VOLLEY.reach + MAX_ENEMY_RADIUS);
  for (let k = 0; k < n; k++) consider(enemies.items[grid.found[k]]);
  return best;
}

export function updateVolley(world: World): void {
  const state = world.mythicState;
  for (let i = 0; i < VOLLEY.perTick && state.bolts > 0; i++) {
    const e = closest(world);
    // With nothing in reach they wait.
    if (!e) return;
    state.bolts--;
    world.events.push("fire", world.player.x, world.player.y, 0, "volley", e.x, e.y);
    damageEnemy(world, e, VOLLEY.damage * strength(world), "volley");
  }
}
