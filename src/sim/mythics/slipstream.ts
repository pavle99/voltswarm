/** Slipstream: the ship's ability recharges faster and tears a rift along its way. */
import { damageEnemy } from "../combat.ts";
import { DT } from "../constants.ts";
import { MAX_ENEMY_RADIUS } from "../enemies/enemy-core.ts";
import { BASE_STATS } from "../stats.ts";
import type { Enemy, World } from "../types.ts";
import type { Rift } from "./state.ts";
import { strength } from "./strength.ts";

export const RIFT = { damage: 14, width: 62, life: 3, every: 0.4, slow: 0.6, most: 6 };
/** Share of the ability's cooldown that is left. */
export const SLIPSTREAM_COOLDOWN = 0.5;

export function tearRift(world: World, x: number, y: number, x2: number, y2: number): void {
  if (!world.mythics.includes("slipstream")) return;
  const { rifts } = world.mythicState;
  if (rifts.length >= RIFT.most) rifts.shift();
  rifts.push({ x, y, x2, y2, life: RIFT.life, beat: 0, force: world.stats.moveSpeed / BASE_STATS.moveSpeed });
}

/** Whether an enemy stands within the rift's width of the line it follows. */
function inside(r: Rift, e: Enemy): boolean {
  const dx = r.x2 - r.x;
  const dy = r.y2 - r.y;
  const length2 = dx * dx + dy * dy || 1;
  const along = Math.min(1, Math.max(0, ((e.x - r.x) * dx + (e.y - r.y) * dy) / length2));
  return Math.hypot(e.x - r.x - dx * along, e.y - r.y - dy * along) <= RIFT.width + e.radius;
}

function burn(world: World, r: Rift): void {
  const { grid, enemies, boss } = world;
  const damage = RIFT.damage * r.force * strength(world);
  const strike = (e: Enemy): void => {
    if (e.dead || !inside(r, e)) return;
    e.slow = Math.max(e.slow, RIFT.slow);
    damageEnemy(world, e, damage, "slipstream");
  };
  const half = Math.hypot(r.x2 - r.x, r.y2 - r.y) / 2;
  const n = grid.query((r.x + r.x2) / 2, (r.y + r.y2) / 2, half + RIFT.width + MAX_ENEMY_RADIUS);
  for (let k = 0; k < n; k++) {
    const e = enemies.items[grid.found[k]];
    if (e.kind !== "boss") strike(e);
  }
  // Too big for the grid query's margin.
  if (boss) strike(boss);
}

export function updateRifts(world: World): void {
  const { rifts } = world.mythicState;
  for (const r of rifts) {
    r.life -= DT;
    r.beat -= DT;
    if (r.beat > 0) continue;
    r.beat += RIFT.every;
    burn(world, r);
  }
  while (rifts.length > 0 && rifts[0].life <= 0) rifts.shift();
}
