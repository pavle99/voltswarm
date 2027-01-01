/** The line on a weapon's hover card with what it does to the swarm. */
import type { WeaponId, World } from "../../sim/types.ts";
import { damageTotal } from "../damage-sources.ts";
import type { DamageWindow } from "../damage-window.ts";
import { el, formatShort } from "../dom.ts";

/** Empty until `refreshDamage` fills it. */
export function damageLine(id: WeaponId): HTMLElement {
  const line = el("p", "vs-item-text vs-item-damage");
  line.dataset.damage = id;
  return line;
}

/** Brings the damage lines inside `root` up to date. */
export function refreshDamage(root: HTMLElement, world: World, rates: DamageWindow): void {
  const all = damageTotal(world.damageBy);
  for (const line of root.querySelectorAll<HTMLElement>("[data-damage]")) {
    const id = line.dataset.damage as WeaponId;
    const dealt = world.damageBy[id] ?? 0;
    const share = all > 0 ? Math.round((100 * dealt) / all) : 0;
    line.textContent = `${formatShort(rates.dps(id))} DPS · ${formatShort(dealt)} total · ${share}% of all damage`;
  }
}
