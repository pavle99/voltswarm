/** What the bot knows about elite types: it reacts to each warning the way a player would. */
import { HUNT, PULL } from "../../src/sim/enemies/affix-info.ts";
import type { Enemy, World } from "../../src/sim/types.ts";

/** Elites showing or making an attack of their type, collected once per decision. */
const acting: Enemy[] = [];

export function lookAtElites(world: World): void {
  const { items, count } = world.enemies;
  acting.length = 0;
  for (let i = 0; i < count; i++)
    if (items[i].elite && !items[i].dead && items[i].affixStep !== 0) acting.push(items[i]);
}

/** Distance from (x, y) to the lane a hunter is about to run down. */
function fromLane(e: Enemy, x: number, y: number): number {
  const length = HUNT.speed * HUNT.charge;
  const along = Math.min(length, Math.max(0, (x - e.x) * e.aimX + (y - e.y) * e.aimY));
  return Math.hypot(x - e.x - e.aimX * along, y - e.y - e.aimY * along);
}

function attackDanger(e: Enemy, x: number, y: number, r: number): number {
  if (e.affix === "hunter") return fromLane(e, x, y) < e.radius + r + 20 ? 40 : 0;
  if (e.affix !== "pulling") return 0;
  // Being dragged in is worse the closer it already is.
  return Math.max(0, 1 - Math.hypot(x - e.x, y - e.y) / PULL.radius) * 30;
}

/** How bad the typed attacks make it to be at (x, y). */
export function eliteDanger(world: World, x: number, y: number): number {
  const r = world.player.radius;
  let total = 0;
  for (const e of acting) total += attackDanger(e, x, y, r);
  for (const blast of world.eliteBlasts)
    if (Math.hypot(x - blast.x, y - blast.y) < blast.radius + r + 15)
      total += 50 * Math.max(0.3, 1 - blast.t / blast.full);
  return total;
}
