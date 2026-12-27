/** Magnet's charge: collected gems fill it, and full it sends a shockwave out from the ship. */
import { damageEnemy } from "../combat.ts";
import { DT } from "../constants.ts";
import { MAX_ENEMY_RADIUS } from "../enemies/enemy-core.ts";
import { strength } from "../mythics/strength.ts";
import type { Enemy, World } from "../types.ts";
import { chargeNeeded } from "./charge.ts";
import { SHOCKWAVE } from "./tuning.ts";

/** Every enemy in reach, and the boss, which is too big for the grid query's margin. */
function inReach(world: World): Enemy[] {
  const { grid, enemies, boss, player } = world;
  const reaches = (e: Enemy) => !e.dead && Math.hypot(e.x - player.x, e.y - player.y) <= SHOCKWAVE.radius + e.radius;
  const found: Enemy[] = [];
  const n = grid.query(player.x, player.y, SHOCKWAVE.radius + MAX_ENEMY_RADIUS);
  for (let k = 0; k < n; k++) {
    const e = enemies.items[grid.found[k]];
    if (e.kind !== "boss" && reaches(e)) found.push(e);
  }
  if (boss && reaches(boss)) found.push(boss);
  return found;
}

function pulse(world: World, targets: readonly Enemy[]): void {
  const { x, y } = world.player;
  world.events.push("shockwave", x, y, SHOCKWAVE.radius);
  const damage = SHOCKWAVE.damage * (world.power.magnet ?? 0) * strength(world);
  for (const e of targets) {
    const dx = e.x - x;
    const dy = e.y - y;
    const push = SHOCKWAVE.knockback / (Math.hypot(dx, dy) || 1);
    damageEnemy(world, e, damage, "magnet", dx * push, dy * push);
  }
}

/** Needs this tick's enemy grid. A full charge waits until something is in reach. */
export function updateShockwave(world: World): void {
  const state = world.passiveState;
  if (state.wait > 0) state.wait -= DT;
  const need = chargeNeeded(world);
  if (!world.power.magnet || state.wait > 0 || state.charge < need) return;
  const targets = inReach(world);
  if (targets.length === 0) return;
  state.charge -= need;
  state.wait = SHOCKWAVE.gap;
  pulse(world, targets);
}
