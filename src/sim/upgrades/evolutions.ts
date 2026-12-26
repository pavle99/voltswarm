/** Weapon evolutions: a maxed weapon plus its matching passive turns into one of two new forms. */
import type { EvolutionId, Offer, PassiveId, WeaponId, WeaponState, World } from "../types.ts";
import { WEAPON_INFO } from "./weapon-info.ts";

export interface Evolution {
  id: EvolutionId;
  weapon: WeaponId;
  name: string;
  description: string;
}

/** Owning any level of this is what the maxed weapon needs, for either path. */
export const EVOLUTION_PASSIVE: Record<WeaponId, PassiveId> = {
  arc: "capacitor",
  orbit: "magnet",
  pulse: "plating",
  lance: "targeting",
};

const path = (weapon: WeaponId, id: EvolutionId, name: string, description: string): Evolution => ({
  id,
  weapon,
  name,
  description,
});

export const EVOLUTIONS: Record<EvolutionId, Evolution> = {
  stormweb: path(
    "arc",
    "stormweb",
    "Stormweb",
    "Lightning webs across dozens of enemies and slows them. Each hit is light.",
  ),
  thunderhead: path(
    "arc",
    "thunderhead",
    "Thunderhead",
    "Hammers the toughest enemy, harder with every strike, with sparks around it.",
  ),
  maelstrom: path(
    "orbit",
    "maelstrom",
    "Maelstrom",
    "Great blades sweep wide through the swarm. Weak against a single foe.",
  ),
  grinder: path(
    "orbit",
    "grinder",
    "Grinder",
    "Tight, fast blades shred what is close and block shots. Very short reach.",
  ),
  undertow: path(
    "pulse",
    "undertow",
    "Undertow",
    "Rings crash back, dragging enemies in and erasing shots. Lighter hits.",
  ),
  nova: path(
    "pulse",
    "nova",
    "Nova",
    "A huge blast every few seconds that crushes the toughest foe. Lighter on the rest.",
  ),
  daybreak: path("lance", "daybreak", "Daybreak", "The beam sweeps all around you. It fades with distance."),
  railgun: path("lance", "railgun", "Railgun", "Charges, then blasts through the toughest enemy and all in line."),
};

/** The two forms each weapon can take: the crowd path first, the focus path second. */
export const PATHS: Record<WeaponId, readonly [EvolutionId, EvolutionId]> = {
  arc: ["stormweb", "thunderhead"],
  orbit: ["maelstrom", "grinder"],
  pulse: ["undertow", "nova"],
  lance: ["daybreak", "railgun"],
};

export function canEvolve(world: World, weapon: WeaponState): boolean {
  return (
    !weapon.evolved &&
    weapon.level >= WEAPON_INFO[weapon.id].maxLevel &&
    (world.passives[EVOLUTION_PASSIVE[weapon.id]] ?? 0) > 0
  );
}

function offersFor(weapon: WeaponState): Offer[] {
  const { level } = weapon;
  return PATHS[weapon.id].map((id) => ({
    kind: "evolution",
    id,
    rarity: "legendary",
    name: EVOLUTIONS[id].name,
    description: EVOLUTIONS[id].description,
    level,
    maxLevel: level,
    isNew: true,
  }));
}

/**
 * Both paths of the first weapon that is ready to evolve, or nothing.
 * Picking one is the choice; another ready weapon gets its turn afterwards.
 */
export function evolutionOffers(world: World): Offer[] {
  const weapon = world.weapons.find((w) => canEvolve(world, w));
  return weapon ? offersFor(weapon) : [];
}

/** Turns the weapon into this form if it is ready. */
export function evolve(world: World, id: EvolutionId): boolean {
  const weapon = world.weapons.find((w) => w.id === EVOLUTIONS[id].weapon);
  if (!weapon || !canEvolve(world, weapon)) return false;
  weapon.evolved = id;
  weapon.timer = 0;
  world.events.push("evolve", world.player.x, world.player.y, 0, id);
  return true;
}
