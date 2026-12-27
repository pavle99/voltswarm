/** Afterglow, lance's signature mod: the ground under a beam burns for a moment. */
import { modDamage } from "../combat.ts";
import type { Enemy, World, WeaponState } from "../types.ts";
import type { Burn } from "./lance-rig.ts";

/** `share` is of the beam's damage, per pulse. At most `most` stretches burn; the oldest goes first. */
export const AFTERGLOW = { share: 0.08, ticks: 60, everyTicks: 15, most: 16 };

export function layBurn(
  world: World,
  weapon: WeaponState,
  x: number,
  y: number,
  x2: number,
  y2: number,
  width: number,
  damage: number,
): void {
  if (!weapon.mods?.includes("afterglow")) return;
  const { burns } = world.rigs.lance;
  if (burns.length >= AFTERGLOW.most) burns.shift();
  const pulse = damage * AFTERGLOW.share * world.stats.damageMul;
  burns.push({ x, y, x2, y2, width, damage: pulse, ticks: AFTERGLOW.ticks });
}

function onBurn(e: Enemy, b: Burn): boolean {
  const dx = b.x2 - b.x;
  const dy = b.y2 - b.y;
  const t = Math.min(1, Math.max(0, ((e.x - b.x) * dx + (e.y - b.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(e.x - b.x - dx * t, e.y - b.y - dy * t) <= e.radius + b.width;
}

/** Each enemy burns once per pulse, however many stretches cross under it: by the hottest. */
function scorch(world: World, burns: readonly Burn[]): void {
  for (let i = 0; i < world.enemies.count; i++) {
    const e = world.enemies.items[i];
    if (e.dead) continue;
    let damage = 0;
    for (const b of burns) if (b.damage > damage && onBurn(e, b)) damage = b.damage;
    if (damage > 0) modDamage(world, e, damage, "lance");
  }
}

export function updateBurns(world: World): void {
  const rig = world.rigs.lance;
  if (rig.burns.length === 0) return;
  if (world.tick % AFTERGLOW.everyTicks === 0) scorch(world, rig.burns);
  for (const b of rig.burns) b.ticks--;
  rig.burns = rig.burns.filter((b) => b.ticks > 0);
}
