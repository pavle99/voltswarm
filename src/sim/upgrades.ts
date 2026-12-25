import { evolutionOffers, evolve } from './evolutions.ts';
import { MYTHIC_CHANCE, MYTHIC_IDS, MYTHIC_INFO, MYTHIC_MIN_LEVEL } from './mythics.ts';
import { RARITIES, rarityFor } from './rarity.ts';
import { computeStats, hpMultiplier } from './stats.ts';
import type { EvolutionId, MythicId, Offer, PassiveId, Rarity, World, WeaponId } from './types.ts';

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
    describe: (l) =>
      l === 1 ? 'Lightning that jumps between nearby enemies.' : 'One more jump, more damage, fires faster.',
  },
  orbit: {
    name: 'Orbit',
    maxLevel: 5,
    describe: (l) =>
      l === 1
        ? 'Blades circle you and cut what they touch.'
        : 'Wider, harder-hitting blades; extra blade at even levels.',
  },
  lance: {
    name: 'Lance',
    maxLevel: 5,
    describe: (l) => (l === 1 ? 'A beam that pierces everything in a line.' : 'Wider, stronger, fires more often.'),
  },
  pulse: {
    name: 'Pulse',
    maxLevel: 5,
    describe: (l) => (l === 1 ? 'A shockwave ring around you, strongest up close.' : 'Bigger, stronger rings.'),
  },
};

export const PASSIVE_INFO: Record<PassiveId, Info> = {
  thrusters: { name: 'Thrusters', maxLevel: 5, describe: (_, m) => `+${Math.round(8 * m)}% move speed.` },
  plating: { name: 'Plating', maxLevel: 5, describe: (_, m) => `+${20 * m} max HP and repair ${20 * m}.` },
  magnet: { name: 'Magnet', maxLevel: 5, describe: (_, m) => `+${Math.round(40 * m)}% pickup radius.` },
  capacitor: {
    name: 'Capacitor',
    maxLevel: 5,
    describe: (_, m) => `Weapons recharge ${Math.round(100 * (1 - 0.92 ** m))}% faster.`,
  },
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
  return kind === 'weapon'
    ? (world.weapons.find((w) => w.id === id)?.level ?? 0)
    : (world.passives[id as PassiveId] ?? 0);
}

function infoFor(kind: 'weapon' | 'passive', id: WeaponId | PassiveId): Info {
  return kind === 'weapon' ? WEAPON_INFO[id as WeaponId] : PASSIVE_INFO[id as PassiveId];
}

function rollRarity(world: World): Rarity {
  return rarityFor(world.rng.rarity.next(), world.loadout.ranks.luck);
}

function offerFor(
  world: World,
  kind: 'weapon' | 'passive',
  id: WeaponId | PassiveId,
  rolled = rollRarity(world),
): Offer {
  const info = infoFor(kind, id);
  const current = levelOf(world, kind, id);
  const level = current + 1;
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
      levelOf(world, kind, id) < infoFor(kind, id).maxLevel &&
      !world.banished.has(id) &&
      (id !== 'lance' || world.loadout.lance),
  );
}

function draw(world: World, candidates: Candidate[]): Offer {
  const { kind, id } = candidates.splice(world.rng.offer.int(candidates.length), 1)[0];
  return offerFor(world, kind, id);
}

/** Now and then a card comes up mythic instead; never two at once. */
function drawMythic(world: World, shown: Offer[]): Offer | null {
  if (world.player.level < MYTHIC_MIN_LEVEL || shown.some((o) => o.kind === 'mythic')) return null;
  if (world.rng.mythic.next() >= MYTHIC_CHANCE * (1 + 0.15 * world.loadout.ranks.luck)) return null;
  const left = MYTHIC_IDS.filter((id) => !world.mythics.includes(id) && !world.banished.has(id));
  if (left.length === 0) return null;
  const id = left[world.rng.mythic.int(left.length)];
  return { kind: 'mythic', id, rarity: 'mythic', ...MYTHIC_INFO[id], level: 1, maxLevel: 1, isNew: true };
}

function repairOffer(): Offer {
  return {
    kind: 'heal',
    id: 'heal',
    rarity: 'common',
    name: 'Repair',
    description: `Restore ${HEAL} HP.`,
    level: 1,
    maxLevel: 1,
    isNew: false,
  };
}

/**
 * Up to three distinct upgrades; a heal once there is nothing left. Locked cards stay where they are.
 * A ready evolution always takes two free cards, one per path, without luck being involved.
 * With too few free cards there is an extra one.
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
  offers.push(...evolutions);
  if (offers.length === 0) {
    offers.push(repairOffer());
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
  if (
    world.status !== 'levelup' ||
    world.banishes <= 0 ||
    !offer ||
    offer.kind === 'heal' ||
    offer.kind === 'evolution'
  )
    return;
  world.banishes--;
  world.banished.add(offer.id as WeaponId | PassiveId | MythicId);
  const shown = new Set(world.offers.map((o) => o.id));
  const spare = candidatesFor(world).filter((c) => !shown.has(c.id));
  const offers = [...world.offers];
  if (spare.length > 0)
    offers[index] =
      drawMythic(
        world,
        world.offers.filter((_, i) => i !== index),
      ) ?? draw(world, spare);
  else offers.splice(index, 1);
  world.offers = offers.length > 0 ? offers : makeOffers(world);
}

export function openLevelUp(world: World): void {
  world.offers = makeOffers(world);
  world.status = 'levelup';
}

export function grantMythic(world: World, id: MythicId): void {
  world.mythics.push(id);
  recomputeStats(world);
  world.player.hp = Math.min(world.player.hp, world.player.maxHp);
}

/** Gives the player what one card says. */
function applyOffer(world: World, offer: Offer): void {
  const p = world.player;
  const { passive, weapon } = RARITIES[offer.rarity];
  if (offer.kind === 'weapon' || offer.kind === 'passive') {
    (world.history[offer.id as WeaponId | PassiveId] ??= [])[offer.level - 1] = offer.rarity;
  }
  if (offer.kind === 'weapon') {
    const id = offer.id as WeaponId;
    const owned = world.weapons.find((w) => w.id === id);
    if (owned) {
      owned.level = offer.level;
      owned.boost += weapon;
    } else world.weapons.push({ id, level: 1, boost: 1 + weapon, timer: 0 });
  } else if (offer.kind === 'evolution') {
    evolve(world, offer.id as EvolutionId);
  } else if (offer.kind === 'mythic') {
    grantMythic(world, offer.id as MythicId);
  } else if (offer.kind === 'passive') {
    const id = offer.id as PassiveId;
    world.passives[id] = offer.level;
    world.power[id] = (world.power[id] ?? 0) + passive;
    recomputeStats(world);
    if (id === 'plating')
      p.hp = Math.min(p.maxHp, p.hp + Math.round(20 * passive * hpMultiplier(world.loadout, world.rules)));
  } else {
    p.hp = Math.min(p.maxHp, p.hp + HEAL);
  }
}

/** Opens the next waiting chest or level-up, chests first. Does nothing when there is none. */
export function openPending(world: World): void {
  if (world.pendingChests > 0) {
    world.reward = chestReward(world);
    world.status = 'chest';
  } else if (world.pendingLevels > 0) openLevelUp(world);
}

/** Applies the picked offer, then either offers the next pending level or resumes. */
export function chooseUpgrade(world: World, index: number): void {
  if (world.status !== 'levelup') return;
  const offer = world.offers[index];
  if (!offer) return;
  applyOffer(world, offer);
  world.events.push('choose', world.player.x, world.player.y);
  world.pendingLevels--;
  // Locked cards wait for the next level-up.
  world.offers = world.offers.filter((o) => o !== offer && o.locked);
  for (const o of world.offers) o.locked = 'held';
  world.status = 'playing';
  openPending(world);
}

/** Odds that a chest holds three upgrades, or at least two. */
const CHEST_THREE = 0.03;
const CHEST_TWO = 0.2;
/** A rich chest always holds two, and this often three. */
const RICH_THREE = 0.25;

/**
 * What a chest holds: one to three different upgrades, Rare or better, all of them
 * granted. They build on what the player already has, so none is unwanted.
 * A ready evolution is always inside, as two cards of which one is taken.
 * Every chest reward is decided here.
 */
export function chestReward(world: World): Offer[] {
  const rng = world.rng.chest;
  const roll = rng.next();
  const rich = world.pendingRich > 0;
  const count = roll < (rich ? RICH_THREE : CHEST_THREE) ? 3 : rich || roll < CHEST_TWO ? 2 : 1;
  const open = candidatesFor(world);
  const owned = open.filter((c) => levelOf(world, c.kind, c.id) > 0);
  const candidates = owned.length > 0 ? owned : open;
  const reward: Offer[] = evolutionOffers(world);
  // The two paths count as one of the chest's upgrades.
  const size = reward.length > 0 ? count + 1 : count;
  while (reward.length < size && candidates.length > 0) {
    const { kind, id } = candidates.splice(rng.int(candidates.length), 1)[0];
    const rolled = rarityFor(rng.next(), world.loadout.ranks.luck);
    reward.push(offerFor(world, kind, id, rolled === 'common' || rolled === 'uncommon' ? 'rare' : rolled));
  }
  if (reward.length === 0) reward.push(repairOffer());
  return reward;
}

/** A chest may have levelled what a locked card offers: bring the card up to date, or hand the lock back. */
function refreshLocked(world: World): void {
  world.offers = world.offers.flatMap((o) => {
    if (o.kind !== 'weapon' && o.kind !== 'passive') return [o];
    const id = o.id as WeaponId | PassiveId;
    if (levelOf(world, o.kind, id) + 1 === o.level) return [o];
    if (levelOf(world, o.kind, id) >= o.maxLevel) {
      world.locks++;
      return [];
    }
    return [{ ...offerFor(world, o.kind, id, o.rarity), locked: o.locked }];
  });
}

/**
 * Takes everything in the open chest, then moves on to whatever else is waiting.
 * Of two evolution cards only the one at `pick` is taken.
 */
export function claimChest(world: World, pick = 0): void {
  if (world.status !== 'chest') return;
  const chosen = world.reward[pick]?.kind === 'evolution' ? world.reward[pick] : null;
  for (const offer of world.reward) {
    if (offer.kind !== 'evolution' || !chosen || offer === chosen) applyOffer(world, offer);
  }
  world.events.push('choose', world.player.x, world.player.y);
  world.reward = [];
  world.pendingChests--;
  if (world.pendingRich > 0) world.pendingRich--;
  world.chestsOpened++;
  refreshLocked(world);
  world.status = 'playing';
  openPending(world);
}
