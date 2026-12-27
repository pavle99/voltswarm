/** Grounding, arc's signature mod: the last enemy a chain reaches is stopped in its tracks. */
import { anchored } from "../enemies/enemy-core.ts";
import type { Enemy, World, WeaponState } from "../types.ts";
import { daze } from "./harpoon-hits.ts";

export const GROUNDING = { ticks: 36, most: 12 };

/** Holds `e`, if the weapon has the mod and the enemy can be held at all. */
export function ground(world: World, weapon: WeaponState, e: Enemy | null | undefined): void {
  if (!e || e.dead || anchored(e) || !weapon.mods?.includes("grounding")) return;
  daze(e);
  const { held } = world.rigs.arc;
  const already = held.find((h) => h.id === e.id);
  if (already) already.ticks = GROUNDING.ticks;
  else if (held.length < GROUNDING.most) held.push({ id: e.id, ticks: GROUNDING.ticks });
}

/** Ticks left for each held enemy, refilled every tick. */
const left = new Map<number, number>();

/** Run every tick, after the enemies have moved: takes this tick's step back from each held one. */
export function holdGrounded(world: World): void {
  const rig = world.rigs.arc;
  if (rig.held.length === 0) return;
  left.clear();
  for (const h of rig.held) left.set(h.id, h.ticks);
  const kept: typeof rig.held = [];
  const { items, count } = world.enemies;
  for (let i = 0; i < count; i++) {
    const e = items[i];
    const ticks = left.get(e.id);
    if (ticks === undefined || e.dead) continue;
    e.x = e.px;
    e.y = e.py;
    if (ticks > 1) kept.push({ id: e.id, ticks: ticks - 1 });
  }
  rig.held = kept;
}
