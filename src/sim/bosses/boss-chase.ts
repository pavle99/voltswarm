import { moveAlong } from "../enemies/enemy-core.ts";
import type { Boss, World } from "../types.ts";
import { mustWait, RAGE, raging } from "./fight.ts";

/** Unit vector and distance to the player, from before the boss's last step. Reused every tick. */
export const aim = { x: 0, y: 0, dist: 0 };

/** Two bosses closer than this, centre to centre, drift apart, so that neither hides the other. */
const ELBOW_ROOM = 420;

/** Steps toward the player, bent away from the other boss while that is close. */
function walk(world: World, boss: Boss): void {
  let x = aim.x;
  let y = aim.y;
  let pushed = false;
  for (const other of world.bosses) {
    if (other === boss || other.dead) continue;
    const dx = boss.x - other.x;
    const dy = boss.y - other.y;
    const gap = Math.hypot(dx, dy) || 1;
    if (gap >= ELBOW_ROOM) continue;
    pushed = true;
    const push = 1.5 * (1 - gap / ELBOW_ROOM);
    x += (dx / gap) * push;
    y += (dy / gap) * push;
  }
  // Never faster than straight at the player.
  const long = pushed ? Math.max(1, Math.hypot(x, y)) : 1;
  moveAlong(boss, x / long, y / long, boss.speed * (raging(world, boss) ? RAGE.speed : 1));
}

/** The pause between attacks, shorter with every shield lost and while it rages. */
export const chaseSeconds = (world: World, boss: Boss, base: number): number =>
  base * (1 - 0.3 * boss.fight.guard.gates) * (raging(world, boss) ? RAGE.pause : 1);

/** Walks the boss toward the player, and returns true when it is time to attack. */
export function stalk(world: World, boss: Boss): boolean {
  const dx = world.player.x - boss.x;
  const dy = world.player.y - boss.y;
  const dist = Math.hypot(dx, dy) || 1;
  aim.x = dx / dist;
  aim.y = dy / dist;
  aim.dist = dist;
  if (dist > 2) walk(world, boss);
  return boss.phaseT <= 0 && !mustWait(world, boss);
}
