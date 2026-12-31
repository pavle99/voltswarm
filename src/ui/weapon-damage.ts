/** A weapon's damage as the game shows it: on its build card and on the Amplify cards offered for it. */
import type { EvolutionId, WeaponId, WeaponState } from "../sim/types.ts";
import { EVOLUTIONS } from "../sim/upgrades/evolutions.ts";
import { WEAPON_INFO } from "../sim/upgrades/weapon-info.ts";
import { AEGIS } from "../sim/weapons/aegis.ts";
import { AFTERSHOCK } from "../sim/weapons/aftershock.ts";
import { arcStats, STORM, WEB } from "../sim/weapons/arc.ts";
import { BOOMERANG } from "../sim/weapons/boomerang.ts";
import { droneStats, HIVE, WOLFPACK } from "../sim/weapons/drones.ts";
import { FARADAY } from "../sim/weapons/faraday.ts";
import { DRAGNET, harpoonStats, IMPALER } from "../sim/weapons/harpoon.ts";
import { DAYBREAK, lanceStats, RAILGUN } from "../sim/weapons/lance.ts";
import { LIMPET, MINEFIELD, mineStats } from "../sim/weapons/mines.ts";
import { GRINDER, MAELSTROM, orbitStats } from "../sim/weapons/orbit.ts";
import { PRISM } from "../sim/weapons/prism.ts";
import { NOVA, pulseStats, UNDERTOW } from "../sim/weapons/pulse.ts";
import { SNARE } from "../sim/weapons/snare.ts";
import { TRIPWIRE } from "../sim/weapons/tripwire.ts";
import { AFTERBURNER, LIVEWIRE, wakeStats } from "../sim/weapons/wake.ts";
import { WRECKER } from "../sim/weapons/wrecker.ts";

/** Each weapon's numbers at a level, before it evolves. */
export const WEAPON_NUMBERS: Record<WeaponId, (level: number) => Record<string, number>> = {
  arc: arcStats,
  orbit: orbitStats,
  lance: lanceStats,
  pulse: pulseStats,
  wake: wakeStats,
  mines: mineStats,
  drones: droneStats,
  harpoon: harpoonStats,
};

/** What one hit of each evolved form does before the bonus. */
const EVOLVED: Record<EvolutionId, { damage: number }> = {
  stormweb: WEB,
  thunderhead: STORM,
  maelstrom: MAELSTROM,
  grinder: GRINDER,
  undertow: UNDERTOW,
  nova: NOVA,
  daybreak: DAYBREAK,
  railgun: RAILGUN,
  livewire: LIVEWIRE,
  afterburner: AFTERBURNER,
  minefield: MINEFIELD,
  limpet: LIMPET,
  hive: HIVE,
  wolfpack: WOLFPACK,
  dragnet: DRAGNET,
  impaler: IMPALER,
  faraday: FARADAY,
  boomerang: BOOMERANG,
  aftershock: AFTERSHOCK,
  prism: PRISM,
  snare: SNARE,
  tripwire: TRIPWIRE,
  aegis: AEGIS,
  wrecker: WRECKER,
};

/** One hit of the weapon, or of the form it has evolved into, with `added` more bonus than it has. */
export function weaponDamage(weapon: WeaponState, added = 0): number {
  const base = weapon.evolved ? EVOLVED[weapon.evolved] : WEAPON_NUMBERS[weapon.id](weapon.level);
  return base.damage * (weapon.boost + added);
}

const shown = (damage: number): string => String(Math.round(damage));

/**
 * What `added` more bonus does for the weapon: "Lance damage 530 → 562 (+6%)". The percent is the real gain
 * over what it does now, not the share of its starting damage.
 */
export function damageGain(weapon: WeaponState, added: number): string {
  const name = weapon.evolved ? EVOLUTIONS[weapon.evolved].name : WEAPON_INFO[weapon.id].name;
  const before = weaponDamage(weapon);
  const after = weaponDamage(weapon, added);
  // A gain too small for whole numbers would read as none.
  const text = shown(before) === shown(after) ? (n: number) => n.toFixed(1) : shown;
  return `${name} damage ${text(before)} → ${text(after)} (+${Math.round((added / weapon.boost) * 100)}%)`;
}
