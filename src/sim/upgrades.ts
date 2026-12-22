import type { Offer, PassiveId, World, WeaponId } from './types.ts';
import { BASE_STATS } from './world.ts';

interface Info {
  name: string;
  maxLevel: number;
  /** Text for reaching `level`. */
  describe(level: number): string;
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
  thrusters: { name: 'Thrusters', maxLevel: 5, describe: () => '+8% move speed.' },
  plating: { name: 'Plating', maxLevel: 5, describe: () => '+20 max HP and repair 20.' },
  magnet: { name: 'Magnet', maxLevel: 5, describe: () => '+40% pickup radius.' },
  capacitor: { name: 'Capacitor', maxLevel: 5, describe: () => 'Weapons recharge 8% faster.' },
  overcharge: { name: 'Overcharge', maxLevel: 5, describe: () => '+12% damage.' },
  splitter: { name: 'Splitter', maxLevel: 3, describe: () => '+1 Arc jump, Orbit blade and Pulse ring.' },
};

const HEAL = 30;

function recomputeStats(world: World): void {
  const lv = (id: PassiveId) => world.passives[id] ?? 0;
  const s = world.stats;
  s.moveSpeed = BASE_STATS.moveSpeed * (1 + 0.08 * lv('thrusters'));
  s.maxHp = Math.round((BASE_STATS.maxHp + 20 * lv('plating')) * world.rules.playerHp);
  s.pickupRadius = BASE_STATS.pickupRadius * (1 + 0.4 * lv('magnet'));
  s.cooldownMul = BASE_STATS.cooldownMul * 0.92 ** lv('capacitor');
  s.damageMul = BASE_STATS.damageMul * (1 + 0.12 * lv('overcharge'));
  s.extraProjectiles = lv('splitter');
  world.player.maxHp = s.maxHp;
}

function offerFor(world: World, kind: 'weapon' | 'passive', id: WeaponId | PassiveId): Offer | null {
  const info = kind === 'weapon' ? WEAPON_INFO[id as WeaponId] : PASSIVE_INFO[id as PassiveId];
  const current =
    kind === 'weapon' ? (world.weapons.find((w) => w.id === id)?.level ?? 0) : (world.passives[id as PassiveId] ?? 0);
  if (current >= info.maxLevel) return null;
  const level = current + 1;
  return { kind, id, name: info.name, description: info.describe(level), level, maxLevel: info.maxLevel, isNew: current === 0 };
}

/** Up to three distinct upgrades; a heal once everything is maxed. */
export function makeOffers(world: World): Offer[] {
  const candidates = [
    ...(Object.keys(WEAPON_INFO) as WeaponId[]).map((id) => offerFor(world, 'weapon', id)),
    ...(Object.keys(PASSIVE_INFO) as PassiveId[]).map((id) => offerFor(world, 'passive', id)),
  ].filter((o) => o !== null);
  const offers: Offer[] = [];
  while (offers.length < 3 && candidates.length > 0) {
    offers.push(candidates.splice(world.rng.offer.int(candidates.length), 1)[0]!);
  }
  if (offers.length === 0) {
    offers.push({ kind: 'heal', id: 'heal', name: 'Repair', description: `Restore ${HEAL} HP.`, level: 1, maxLevel: 1, isNew: false });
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
  if (offer.kind === 'weapon') {
    const id = offer.id as WeaponId;
    const owned = world.weapons.find((w) => w.id === id);
    if (owned) owned.level = offer.level;
    else world.weapons.push({ id, level: 1, timer: 0 });
  } else if (offer.kind === 'passive') {
    const id = offer.id as PassiveId;
    world.passives[id] = offer.level;
    recomputeStats(world);
    if (id === 'plating') p.hp = Math.min(p.maxHp, p.hp + Math.round(20 * world.rules.playerHp));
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
