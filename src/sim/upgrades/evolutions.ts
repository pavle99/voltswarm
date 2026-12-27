/** Weapon evolutions: a maxed weapon plus its matching passive turns into one of two new forms. */
import { masteryRank, THIRD_RANK } from "../meta/mastery.ts";
import type { Loadout } from "../meta/meta.ts";
import { readyMade } from "../mods/choice.ts";
import type { EvolutionId, Offer, PassiveId, WeaponId, WeaponState, World } from "../types.ts";
import { obtainable } from "./slots.ts";
import { WEAPON_INFO } from "./weapon-info.ts";

export interface Evolution {
  id: EvolutionId;
  weapon: WeaponId;
  name: string;
  description: string;
}

/** Owning any level of this is what the maxed weapon needs, for any path. */
export const EVOLUTION_PASSIVE: Record<WeaponId, PassiveId> = {
  arc: "capacitor",
  orbit: "magnet",
  pulse: "plating",
  lance: "targeting",
  wake: "thrusters",
  mines: "overcharge",
  drones: "splitter",
  harpoon: "breaker",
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
  livewire: path(
    "wake",
    "livewire",
    "Livewire",
    "A long, wide trail that stays and throws sparks all along it. Lighter hits.",
  ),
  afterburner: path(
    "wake",
    "afterburner",
    "Afterburner",
    "Jets leap from a short, white-hot trail to the toughest enemy near it. Lighter on the rest.",
  ),
  minefield: path(
    "mines",
    "minefield",
    "Minefield",
    "Mines cover the ground all around you and set each other off. Lighter blasts.",
  ),
  limpet: path(
    "mines",
    "limpet",
    "Limpet",
    "Charges leap onto the toughest enemy, stick to it and blow up together. Lighter on the rest.",
  ),
  hive: path("drones", "hive", "Hive", "A cloud of small drones tears through the whole swarm. Each hit is light."),
  wolfpack: path(
    "drones",
    "wolfpack",
    "Wolfpack",
    "Heavy drones hunt the toughest enemy together, and hit harder the longer they stay on it. Lighter on the rest.",
  ),
  dragnet: path(
    "harpoon",
    "dragnet",
    "Dragnet",
    "Several hooks at once swing their catch all around you through the swarm. Lighter hits.",
  ),
  impaler: path(
    "harpoon",
    "impaler",
    "Impaler",
    "One great harpoon pins the toughest enemy and drives charge after charge into it, then takes the next. Lighter on the rest.",
  ),
  faraday: path(
    "arc",
    "faraday",
    "Faraday Cage",
    "Lightning rings you, striking what enters and burning shots. Shields you from electricity and Blinkers.",
  ),
  boomerang: path("orbit", "boomerang", "Boomerang", "Blades fly out to a target and swing back, cutting both ways."),
  aftershock: path(
    "pulse",
    "aftershock",
    "Aftershock",
    "Rings start where you were a moment ago and where strong enemies die.",
  ),
  prism: path("lance", "prism", "Prism", "The beam bounces from enemy to enemy. Lighter with every bounce."),
  snare: path("wake", "snare", "Snare", "Close a loop with your trail and everything inside it detonates."),
  tripwire: path("mines", "tripwire", "Tripwire", "Mines are linked by live wires that burn whatever crosses them."),
  aegis: path("drones", "aegis", "Aegis", "Escorts stay close, ram what comes near and catch enemy shots."),
  wrecker: path(
    "harpoon",
    "wrecker",
    "Wrecking Ball",
    "The hooked enemy is towed behind you, smashing all it swings into.",
  ),
};

/** The two forms each weapon can take: the crowd path first, the focus path second. */
export const PATHS: Record<WeaponId, readonly [EvolutionId, EvolutionId]> = {
  arc: ["stormweb", "thunderhead"],
  orbit: ["maelstrom", "grinder"],
  pulse: ["undertow", "nova"],
  lance: ["daybreak", "railgun"],
  wake: ["livewire", "afterburner"],
  mines: ["minefield", "limpet"],
  drones: ["hive", "wolfpack"],
  harpoon: ["dragnet", "impaler"],
};

/** The third form of each weapon, which its mastery opens: a different way to play it. */
export const THIRD: Record<WeaponId, EvolutionId> = {
  arc: "faraday",
  orbit: "boomerang",
  pulse: "aftershock",
  lance: "prism",
  wake: "snare",
  mines: "tripwire",
  drones: "aegis",
  harpoon: "wrecker",
};

/** The forms this run can give the weapon. */
export function formsOf(loadout: Loadout, weapon: WeaponId): readonly EvolutionId[] {
  return masteryRank({ loadout }, weapon) >= THIRD_RANK ? [...PATHS[weapon], THIRD[weapon]] : PATHS[weapon];
}

export function canEvolve(world: World, weapon: WeaponState): boolean {
  return (
    !weapon.evolved &&
    weapon.level >= WEAPON_INFO[weapon.id].maxLevel &&
    (world.passives[EVOLUTION_PASSIVE[weapon.id]] ?? 0) > 0
  );
}

/** Whether this weapon can still take one of its forms in this run: both halves owned, `coming` or within reach. */
export function canReach(world: World, id: WeaponId, coming: readonly Offer[] = []): boolean {
  const weapon = world.weapons.find((w) => w.id === id);
  if (weapon?.evolved) return true;
  // A banished weapon keeps the level it has.
  const levels = !world.banished.has(id) || (weapon?.level ?? 0) >= WEAPON_INFO[id].maxLevel;
  if (!levels) return false;
  return obtainable(world, "weapon", id, coming) && obtainable(world, "passive", EVOLUTION_PASSIVE[id], coming);
}

function offersFor(world: World, weapon: WeaponState): Offer[] {
  const { level } = weapon;
  return formsOf(world.loadout, weapon.id).map((id) => ({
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
 * Every path of the first weapon that is ready to evolve, or nothing.
 * Picking one is the choice; another ready weapon gets its turn afterwards.
 */
export function evolutionOffers(world: World): Offer[] {
  const weapon = world.weapons.find((w) => canEvolve(world, w));
  return weapon ? offersFor(world, weapon) : [];
}

/** Turns the weapon into this form if it is ready. */
export function evolve(world: World, id: EvolutionId): boolean {
  const weapon = world.weapons.find((w) => w.id === EVOLUTIONS[id].weapon);
  if (!weapon || !canEvolve(world, weapon)) return false;
  weapon.evolved = id;
  weapon.timer = 0;
  world.events.push("evolve", world.player.x, world.player.y, 0, id);
  readyMade(world, weapon);
  return true;
}
