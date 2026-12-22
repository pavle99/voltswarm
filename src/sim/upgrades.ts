import { RARITIES, rarityFor } from './rarity.ts';
import type { Offer, PassiveId, Rarity, World, WeaponId } from './types.ts';
import { BASE_STATS } from './world.ts';

interface Info {
  name: string;
  maxLevel: number;
  /** Text for reaching `level`; `mult` is the rarity's passive multiplier. */
  describe(level: number, mult: number): string;
}

export const WEAPON_INFO: Record<WeaponId, Info> = {
  arc: {
    name: 'Arc',
    maxLevel: 5,
    describe: (l) => (l === 1 ? 'Lightning that jumps between nearby enemies.' : 'One more jump, more damage, fires faster.'),
  },
  orbit: {
    name: 'Orbit',
    maxLevel: 5,
    describe: (l) => (l === 1 ? 'Blades circle you and cut what they touch.' : 'Wider, harder-hitting blades; extra blade at even levels.'),
  },
  pulse: {
    name: 'Pulse',
    maxLevel: 5,
    describe: (l) => (l === 1 ? 'A shockwave ring that hits everything around you.' : 'Bigger, stronger, more frequent rings.'),
  },
};

export const PASSIVE_INFO: Record<PassiveId, Info> = {
  thrusters: { name: 'Thrusters', maxLevel: 5, describe: (_, m) => `+${Math.round(8 * m)}% move speed.` },
  plating: { name: 'Plating', maxLevel: 5, describe: (_, m) => `+${20 * m} max HP and repair ${20 * m}.` },
  magnet: { name: 'Magnet', maxLevel: 5, describe: (_, m) => `+${Math.round(40 * m)}% pickup radius.` },
  capacitor: { name: 'Capacitor', maxLevel: 5, describe: (_, m) => `Weapons recharge ${Math.round(100 * (1 - 0.92 ** m))}% faster.` },
  overcharge: { name: 'Overcharge', maxLevel: 5, describe: (_, m) => `+${Math.round(12 * m)}% damage.` },
  splitter: { name: 'Splitter', maxLevel: 3, describe: () => '+1 Arc jump, Orbit blade and Pulse ring.' },
};

/** Splitter adds whole projectiles, so it can't scale: every copy is this rarity. */
const SPLITTER_RARITY: Rarity = 'epic';

const HEAL = 30;

function recomputeStats(world: World): void {
  const power = (id: PassiveId) => world.power[id] ?? 0;
  const s = world.stats;
  s.moveSpeed = BASE_STATS.moveSpeed * (1 + 0.08 * power('thrusters'));
  s.maxHp = Math.round((BASE_STATS.maxHp + 20 * power('plating')) * world.rules.playerHp);
  s.pickupRadius = BASE_STATS.pickupRadius * (1 + 0.4 * power('magnet'));
  s.cooldownMul = BASE_STATS.cooldownMul * 0.92 ** power('capacitor');
  s.damageMul = BASE_STATS.damageMul * (1 + 0.12 * power('overcharge'));
  s.extraProjectiles = world.passives.splitter ?? 0;
  world.player.maxHp = s.maxHp;
}

function levelOf(world: World, kind: 'weapon' | 'passive', id: WeaponId | PassiveId): number {
  return kind === 'weapon' ? (world.weapons.find((w) => w.id === id)?.level ?? 0) : (world.passives[id as PassiveId] ?? 0);
}

function infoFor(kind: 'weapon' | 'passive', id: WeaponId | PassiveId): Info {
  return kind === 'weapon' ? WEAPON_INFO[id as WeaponId] : PASSIVE_INFO[id as PassiveId];
}

function offerFor(world: World, kind: 'weapon' | 'passive', id: WeaponId | PassiveId): Offer {
  const info = infoFor(kind, id);
  const current = levelOf(world, kind, id);
  const level = current + 1;
  const rolled = rarityFor(world.rng.rarity.next());
  const rarity = id === 'splitter' ? SPLITTER_RARITY : rolled;
  const { passive, weapon } = RARITIES[rarity];
  let description = info.describe(level, passive);
  if (kind === 'weapon' && weapon > 0) description += ` +${Math.round(weapon * 100)}% damage.`;
  return { kind, id, rarity, name: info.name, description, level, maxLevel: info.maxLevel, isNew: current === 0 };
}

/** Up to three distinct upgrades; a heal once everything is maxed. */
export function makeOffers(world: World): Offer[] {
  const candidates = [
    ...(Object.keys(WEAPON_INFO) as WeaponId[]).map((id) => ({ kind: 'weapon' as const, id })),
    ...(Object.keys(PASSIVE_INFO) as PassiveId[]).map((id) => ({ kind: 'passive' as const, id })),
  ].filter(({ kind, id }) => levelOf(world, kind, id) < infoFor(kind, id).maxLevel);
  const offers: Offer[] = [];
  while (offers.length < 3 && candidates.length > 0) {
    const { kind, id } = candidates.splice(world.rng.offer.int(candidates.length), 1)[0]!;
    offers.push(offerFor(world, kind, id));
  }
  if (offers.length === 0) {
    offers.push({ kind: 'heal', id: 'heal', rarity: 'common', name: 'Repair', description: `Restore ${HEAL} HP.`, level: 1, maxLevel: 1, isNew: false });
  }
  return offers;
}

export function openLevelUp(world: World): void {
  world.offers = makeOffers(world);
  world.status = 'levelup';
}

/** Applies the picked offer, then either offers the next pending level or resumes. */
export function chooseUpgrade(world: World, index: number): void {
  if (world.status !== 'levelup') return;
  const offer = world.offers[index];
  if (!offer) return;
  const p = world.player;
  const { passive, weapon } = RARITIES[offer.rarity];
  if (offer.kind === 'weapon') {
    const id = offer.id as WeaponId;
    const owned = world.weapons.find((w) => w.id === id);
    if (owned) {
      owned.level = offer.level;
      owned.boost += weapon;
    } else world.weapons.push({ id, level: 1, boost: 1 + weapon, timer: 0 });
  } else if (offer.kind === 'passive') {
    const id = offer.id as PassiveId;
    world.passives[id] = offer.level;
    world.power[id] = (world.power[id] ?? 0) + passive;
    recomputeStats(world);
    if (id === 'plating') p.hp = Math.min(p.maxHp, p.hp + Math.round(20 * passive * world.rules.playerHp));
  } else {
    p.hp = Math.min(p.maxHp, p.hp + HEAL);
  }
  world.events.push('choose', p.x, p.y);
  world.pendingLevels--;
  if (world.pendingLevels > 0) openLevelUp(world);
  else {
    world.offers = [];
    world.status = 'playing';
  }
}
