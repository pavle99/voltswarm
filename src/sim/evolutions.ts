/** Weapon evolutions: a maxed weapon plus its matching passive turns into something new. */
import type { EvolutionId, Offer, PassiveId, WeaponId, WeaponState, World } from './types.ts';
import { WEAPON_INFO } from './upgrades.ts';

export interface Evolution {
  id: EvolutionId;
  name: string;
  /** Owning any level of this is what the maxed weapon needs. */
  passive: PassiveId;
  description: string;
}

export const EVOLUTIONS: Record<WeaponId, Evolution> = {
  arc: {
    id: 'stormweb',
    name: 'Stormweb',
    passive: 'capacitor',
    description: 'Lightning forks at every enemy it strikes, weaving a web.',
  },
  orbit: {
    id: 'maelstrom',
    name: 'Maelstrom',
    passive: 'magnet',
    description: 'Great blades breathe in and out, sweeping the swarm around you.',
  },
  pulse: {
    id: 'undertow',
    name: 'Undertow',
    passive: 'plating',
    description: 'Rings surge out and crash back, striking twice and erasing enemy shots.',
  },
  lance: {
    id: 'daybreak',
    name: 'Daybreak',
    passive: 'targeting',
    description: 'The beam sweeps a full circle around you.',
  },
};

export function canEvolve(world: World, weapon: WeaponState): boolean {
  return (
    !weapon.evolved &&
    weapon.level >= WEAPON_INFO[weapon.id].maxLevel &&
    (world.passives[EVOLUTIONS[weapon.id].passive] ?? 0) > 0
  );
}

function offerFor(weapon: WeaponState): Offer {
  const { name, description } = EVOLUTIONS[weapon.id];
  const { level } = weapon;
  return {
    kind: 'evolution',
    id: weapon.id,
    rarity: 'legendary',
    name,
    description,
    level,
    maxLevel: level,
    isNew: true,
  };
}

/** A card for every weapon that is ready to evolve, in the order they were taken. */
export function evolutionOffers(world: World): Offer[] {
  return world.weapons.filter((w) => canEvolve(world, w)).map(offerFor);
}

/** The evolution on offer right now, or null. Chests can grant it with evolve(). */
export function availableEvolution(world: World): Offer | null {
  const weapon = world.weapons.find((w) => canEvolve(world, w));
  return weapon ? offerFor(weapon) : null;
}

/** Evolves the weapon if it is ready. */
export function evolve(world: World, id: WeaponId): boolean {
  const weapon = world.weapons.find((w) => w.id === id);
  if (!weapon || !canEvolve(world, weapon)) return false;
  weapon.evolved = true;
  weapon.timer = 0;
  world.events.push('evolve', world.player.x, world.player.y, 0, EVOLUTIONS[id].id);
  return true;
}
