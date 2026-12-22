import { evolutionOffers, evolve } from './evolutions.ts';
import { MYTHIC_CHANCE, MYTHIC_IDS, MYTHIC_INFO, MYTHIC_MIN_LEVEL } from './mythics.ts';
import { RARITIES, rarityFor } from './rarity.ts';
import type { MythicId, Offer, PassiveId, Rarity, World, WeaponId } from './types.ts';
import { computeStats, hpMultiplier } from './stats.ts';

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
  lance: {
    name: 'Lance',
    maxLevel: 5,
    describe: (l) => (l === 1 ? 'A beam that pierces everything in a line.' : 'Wider, stronger, fires more often.'),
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
  targeting: { name: 'Targeting', maxLevel: 5, describe: (_, m) => `+${Math.round(8 * m)}% critical hit chance.` },
  breaker: { name: 'Breaker', maxLevel: 5, describe: (_, m) => `+${Math.round(30 * m)}% critical hit damage.` },
  splitter: { name: 'Splitter', maxLevel: 3, describe: () => '+1 Arc jump, Orbit blade, Pulse ring and Lance beam.' },
};

/** Splitter adds whole projectiles, so it can't scale: every copy is this rarity. */
const SPLITTER_RARITY: Rarity = 'epic';

const HEAL = 30;

function recomputeStats(world: World): void {
  world.stats = computeStats(world);
  world.player.maxHp = world.stats.maxHp;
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
  const rolled = rarityFor(world.rng.rarity.next(), world.loadout.ranks.luck);
  const rarity = id === 'splitter' ? SPLITTER_RARITY : rolled;
  const { passive, weapon } = RARITIES[rarity];
  let description = info.describe(level, passive);
  if (kind === 'weapon' && weapon > 0) description += ` +${Math.round(weapon * 100)}% damage.`;
  return { kind, id, rarity, name: info.name, description, level, maxLevel: info.maxLevel, isNew: current === 0 };
}

type Candidate = { kind: 'weapon' | 'passive'; id: WeaponId | PassiveId };

/** What can still be offered: not maxed, not banished, and unlocked. */
function candidatesFor(world: World): Candidate[] {
  return [
    ...(Object.keys(WEAPON_INFO) as WeaponId[]).map((id) => ({ kind: 'weapon' as const, id })),
    ...(Object.keys(PASSIVE_INFO) as PassiveId[]).map((id) => ({ kind: 'passive' as const, id })),
  ].filter(
    ({ kind, id }) =>
      levelOf(world, kind, id) < infoFor(kind, id).maxLevel && !world.banished.has(id) && (id !== 'lance' || world.loadout.lance),
  );
}

function draw(world: World, candidates: Candidate[]): Offer {
  const { kind, id } = candidates.splice(world.rng.offer.int(candidates.length), 1)[0]!;
  return offerFor(world, kind, id);
}

/** Now and then a card comes up mythic instead; never two at once. */
function drawMythic(world: World, shown: Offer[]): Offer | null {
  if (world.player.level < MYTHIC_MIN_LEVEL || shown.some((o) => o.kind === 'mythic')) return null;
  if (world.rng.mythic.next() >= MYTHIC_CHANCE * (1 + 0.15 * world.loadout.ranks.luck)) return null;
  const left = MYTHIC_IDS.filter((id) => !world.mythics.includes(id) && !world.banished.has(id));
  if (left.length === 0) return null;
  const id = left[world.rng.mythic.int(left.length)]!;
  return { kind: 'mythic', id, rarity: 'mythic', ...MYTHIC_INFO[id], level: 1, maxLevel: 1, isNew: true };
}

/**
 * Up to three distinct upgrades; a heal once there is nothing left. Locked cards stay where they are.
 * A ready evolution always takes a free card, without luck being involved.
 */
export function makeOffers(world: World): Offer[] {
  const previous = world.offers;
  const kept = new Set(previous.filter((o) => o.locked).map((o) => o.id));
  const candidates = candidatesFor(world).filter((c) => !kept.has(c.id));
  const offers: Offer[] = [];
  const evolutions = evolutionOffers(world).filter((o) => !kept.has(o.id));
  for (let i = 0; i < 3; i++) {
    const old = previous[i];
    if (old?.locked) offers.push(old);
    else if (evolutions.length > 0) offers.push(evolutions.shift()!);
    else if (candidates.length > 0) {
      const shown = [...offers, ...previous.filter((o) => o.locked)];
      offers.push(drawMythic(world, shown) ?? draw(world, candidates));
    }
  }
  if (offers.length === 0) {
    offers.push({ kind: 'heal', id: 'heal', rarity: 'common', name: 'Repair', description: `Restore ${HEAL} HP.`, level: 1, maxLevel: 1, isNew: false });
  }
  return offers;
}

/** Throws the unlocked cards away for new ones. */
export function rerollOffers(world: World): void {
  if (world.status !== 'levelup' || world.rerolls <= 0 || world.offers[0]?.kind === 'heal') return;
  if (world.offers.every((o) => o.locked || o.kind === 'evolution')) return;
  world.rerolls--;
  world.offers = makeOffers(world);
}

/** Keeps a card through rerolls and later level-ups until it is taken or unlocked. */
export function toggleLock(world: World, index: number): void {
  const offer = world.offers[index];
  // An evolution comes back by itself, so a lock would be wasted on it.
  if (world.status !== 'levelup' || !offer || offer.kind === 'heal' || offer.kind === 'evolution') return;
  if (offer.locked) {
    if (offer.locked === 'new') world.locks++;
    delete offer.locked;
  } else if (world.locks > 0) {
    world.locks--;
    offer.locked = 'new';
  }
}

/** Removes one card's upgrade from the rest of the run and deals a replacement. */
export function banishOffer(world: World, index: number): void {
  const offer = world.offers[index];
  if (world.status !== 'levelup' || world.banishes <= 0 || !offer || offer.kind === 'heal' || offer.kind === 'evolution') return;
  world.banishes--;
  world.banished.add(offer.id as WeaponId | PassiveId | MythicId);
  const shown = new Set(world.offers.map((o) => o.id));
  const spare = candidatesFor(world).filter((c) => !shown.has(c.id));
  const offers = [...world.offers];
  if (spare.length > 0) offers[index] = drawMythic(world, world.offers.filter((_, i) => i !== index)) ?? draw(world, spare);
  else offers.splice(index, 1);
  world.offers = offers.length > 0 ? offers : makeOffers(world);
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
  } else if (offer.kind === 'evolution') {
    evolve(world, offer.id as WeaponId);
  } else if (offer.kind === 'mythic') {
    world.mythics.push(offer.id as MythicId);
    recomputeStats(world);
    p.hp = Math.min(p.hp, p.maxHp);
  } else if (offer.kind === 'passive') {
    const id = offer.id as PassiveId;
    world.passives[id] = offer.level;
    world.power[id] = (world.power[id] ?? 0) + passive;
    recomputeStats(world);
    if (id === 'plating') p.hp = Math.min(p.maxHp, p.hp + Math.round(20 * passive * hpMultiplier(world.loadout, world.rules)));
  } else {
    p.hp = Math.min(p.maxHp, p.hp + HEAL);
  }
  world.events.push('choose', p.x, p.y);
  world.pendingLevels--;
  // Locked cards wait for the next level-up.
  world.offers = world.offers.filter((o) => o !== offer && o.locked);
  for (const o of world.offers) o.locked = 'held';
  if (world.pendingLevels > 0) openLevelUp(world);
  else world.status = 'playing';
}
