/**
 * The choice of three that, with everything built, comes in place of every third automatic Amplify. In
 * endless it comes with every level, and offers steps past the last level of what is owned.
 */
import { isModLevel } from "../mods/choice.ts";
import type { Offer, PassiveId, WeaponId, WeaponState, World } from "../types.ts";
import { amplifiable, amplifyOffer, weaponByDamage } from "./amplify.ts";
import { BOON_IDS, BOON_INFO, type BoonId, BULKHEAD_HP, isBoon, PASSIVE_STEP, WEAPON_STEP } from "./boon-info.ts";
import { EVOLUTIONS } from "./evolutions.ts";
import { PASSIVE_INFO } from "./passive-info.ts";
import { WEAPON_INFO } from "./weapon-info.ts";

/** Automatic Amplifies between two choices. */
const QUIET_BETWEEN = 2;
/** The Amplify card is never below Epic, and this often it is Legendary. */
const LEGENDARY_CHANCE = 0.25;
/** What an Amplify card adds here, against the same rarity elsewhere. */
const AMPLIFY_TIMES = 2;
/** How often the third card is a second Amplify and not a second stat. */
const SECOND_WEAPON_CHANCE = 0.5;
/** Endless steps a passive can take. The rest would leave the ship impossible to steer or kill, or slow the game. */
const PASSIVE_STEPS: Record<PassiveId, number> = {
  thrusters: 4,
  plating: Infinity,
  magnet: 4,
  capacitor: 6,
  overcharge: Infinity,
  targeting: Infinity,
  breaker: Infinity,
  fortune: 10,
  // Four steps are two Common levels. Without a limit, it and max HP would feed each other.
  regenerator: 4,
  // It adds whole projectiles, so there is no smaller step.
  splitter: 0,
};

/**
 * Stats that came later. The third card of an endless choice is a weapon as often as there are weapons among
 * all that could be on it, and these are left out of that count: more stats must not mean fewer weapons.
 */
const UNCOUNTED: ReadonlySet<string> = new Set<BoonId>(["warhead", "charm"]);

export const choosingBoon = (world: World): boolean => world.offers.some(isBoon);

/** Whether the level now being handed out opened a choice of mods already. */
export function openedMods({ player, pendingLevels, boons }: World): boolean {
  return boons.modLevels > 0 && isModLevel(player.level - pendingLevels + 1);
}

/** Whether the level now being handed out, which has nothing but Amplify to offer, brings the choice instead. */
export const boonDue = (world: World): boolean =>
  (world.endless !== null || (world.boons.quiet >= QUIET_BETWEEN && !openedMods(world))) && idsLeft(world).length > 0;

/** An automatic Amplify was given for the level now being handed out. */
export function countQuiet(world: World): void {
  if (openedMods(world)) world.boons.modLevels--;
  else world.boons.quiet++;
}

/** Those of `list` that `seen` doesn't show, or all of them if it shows every one. */
function unseen<T>(list: readonly T[], idOf: (item: T) => string, seen: readonly Offer[]): readonly T[] {
  const fresh = list.filter((item) => !seen.some((o) => o.id === idOf(item)));
  return fresh.length > 0 ? fresh : list;
}

function amplifyCard(world: World, seen: readonly Offer[], shown: readonly Offer[]): Offer[] {
  const weapons = unseen(amplifiable(world, shown), (w) => w.id, seen);
  if (weapons.length === 0) return [];
  const rarity = world.rng.boons.next() < LEGENDARY_CHANCE ? "legendary" : "epic";
  return [amplifyOffer(weaponByDamage(world, weapons, world.rng.boons.next()), rarity, AMPLIFY_TIMES)];
}

function describe(world: World, id: BoonId): string {
  if (id !== "bulkhead") return `${BOON_INFO[id].total(1)}.`;
  const repair = world.rules.healDrops ? ` and repair ${BULKHEAD_HP}` : ". This run allows no repair";
  return `${BOON_INFO[id].total(1)}${repair}.`;
}

const open = (world: World, id: BoonId): boolean =>
  !world.banished.has(id) && (world.boons.taken[id] ?? 0) < BOON_INFO[id].max;

/** A stat of a role that `shown` has none of. Every role is as likely as the next, however many it holds. */
function statCard(world: World, seen: readonly Offer[], shown: readonly Offer[]): Offer[] {
  const taken = new Set(shown.map((o) => BOON_INFO[o.id as BoonId]?.role));
  const free = BOON_IDS.filter((id) => !taken.has(BOON_INFO[id].role) && open(world, id));
  const fresh = unseen(free, (id) => id, seen);
  const roles = [...new Set(fresh.map((id) => BOON_INFO[id].role))];
  if (roles.length === 0) return [];
  const role = roles[world.rng.boons.int(roles.length)];
  const ids = fresh.filter((id) => BOON_INFO[id].role === role);
  return [statOffer(world, ids[world.rng.boons.int(ids.length)])];
}

function statOffer(world: World, id: BoonId): Offer {
  const { name, max } = BOON_INFO[id];
  const level = (world.boons.taken[id] ?? 0) + 1;
  const maxLevel = Number.isFinite(max) ? max : 0;
  return { kind: "boon", id, rarity: "common", name, description: describe(world, id), level, maxLevel, isNew: false };
}

const steps = (world: World, id: WeaponId | PassiveId): number => world.boons.extra?.[id] ?? 0;

function weaponStep(world: World, { id, level, evolved }: WeaponState): Offer {
  const { name: plain, maxLevel } = WEAPON_INFO[id];
  const name = evolved ? EVOLUTIONS[evolved].name : plain;
  const description = `+${Math.round(100 * WEAPON_STEP)}% ${name} damage.`;
  const next = level + steps(world, id) + 1;
  return { kind: "extra", id, rarity: "common", name, description, level: next, maxLevel, isNew: false };
}

function passiveStep(world: World, id: PassiveId): Offer {
  const info = PASSIVE_INFO[id];
  const level = world.passives[id]! + steps(world, id) + 1;
  const description = info.describe(level, PASSIVE_STEP);
  const { name, maxLevel } = info;
  return { kind: "extra", id, rarity: "common", name, description, level, maxLevel, isNew: false };
}

/** The passives that still have a step to give, which only endless does. */
const passivesLeft = (world: World): PassiveId[] =>
  (Object.keys(PASSIVE_INFO) as PassiveId[]).filter(
    (id) => (world.passives[id] ?? 0) > 0 && !world.banished.has(id) && steps(world, id) < PASSIVE_STEPS[id],
  );

const statsLeft = (world: World): BoonId[] => BOON_IDS.filter((id) => open(world, id));

const otherSteps = (world: World): Offer[] => [
  ...passivesLeft(world).map((id) => passiveStep(world, id)),
  ...statsLeft(world).map((id) => statOffer(world, id)),
];

/** Everything a choice could be about now. */
const idsLeft = (world: World): Offer["id"][] => [
  ...amplifiable(world, []).map((w) => w.id),
  ...(world.endless ? passivesLeft(world) : []),
  ...statsLeft(world),
];

/** Something has to be left for the next choice. */
export const canBanishBoon = (world: World, offer: Offer): boolean => idsLeft(world).some((id) => id !== offer.id);

const isWeapon = ({ id }: Offer): boolean => id in WEAPON_INFO;

const notOn = <T extends { id: Offer["id"] }>(kept: readonly Offer[], list: readonly T[]): T[] =>
  list.filter(({ id }) => !kept.some((o) => o.id === id));

/** At least one weapon and at least one that is not, weapons first. None is among `seen` if there is another. */
function endlessCards(world: World, seen: readonly Offer[], kept: readonly Offer[]): Offer[] {
  const rng = world.rng.boons;
  const owned = notOn(kept, amplifiable(world, []));
  const steppable = notOn(kept, otherSteps(world));
  const others = [...unseen(steppable, (o) => o.id, seen)];
  const fresh = [...unseen(owned, (w) => w.id, seen)];
  let counted = others.filter((o) => !UNCOUNTED.has(o.id)).length;
  const weapons: Offer[] = [];
  const rest: Offer[] = [];
  const takeWeapon = (): void => {
    const weapon = weaponByDamage(world, fresh, rng.next());
    fresh.splice(fresh.indexOf(weapon), 1);
    weapons.push(weaponStep(world, weapon));
  };
  const takeOther = (): void => {
    rest.push(...others.splice(rng.int(others.length), 1));
    counted = Math.max(0, counted - 1);
  };
  if (fresh.length > 0 && !kept.some(isWeapon)) takeWeapon();
  if (others.length > 0 && kept.every(isWeapon)) takeOther();
  while (kept.length + weapons.length + rest.length < world.rules.cards && fresh.length + others.length > 0) {
    // Never more are counted than are left, so without others it is always a weapon.
    const weaponNext = fresh.length > 0 && rng.int(fresh.length + counted) < fresh.length;
    if (weaponNext) takeWeapon();
    else takeOther();
  }
  return [...weapons, ...rest];
}

/** At least one Amplify and one stat, and the third either. */
function amplifyAndStats(world: World, seen: readonly Offer[], kept: readonly Offer[]): Offer[] {
  const weapons: Offer[] = [];
  const stats: Offer[] = [];
  const shown = (): Offer[] => [...kept, ...weapons, ...stats];
  const room = (): boolean => shown().length < world.rules.cards;
  /** Adds a card, if there is one left. */
  const add = (to: Offer[], draw: typeof statCard): boolean => {
    const card = draw(world, seen, shown());
    to.push(...card);
    return card.length > 0;
  };
  if (!kept.some(isWeapon)) add(weapons, amplifyCard);
  if (kept.every(isWeapon)) add(stats, statCard);
  if (room() && world.rng.boons.next() < SECOND_WEAPON_CHANCE) add(weapons, amplifyCard);
  while (room()) if (!add(stats, statCard) && !add(weapons, amplifyCard)) break;
  return [...weapons, ...stats];
}

/** The cards that go with `kept` to make up a choice, weapons first. None is among `seen` if there is another. */
export const dealBoons = (world: World, seen: readonly Offer[], kept: readonly Offer[]): Offer[] =>
  (world.endless ? endlessCards : amplifyAndStats)(world, seen, kept);

/** A choice of three, in place of the cards in `seen`. Those in `kept` are on it, each where it was. */
export function boonOffers(world: World, seen: readonly Offer[] = [], kept: readonly Offer[] = []): Offer[] {
  const offers = dealBoons(world, seen, kept);
  for (const offer of kept) {
    offers.splice(offer.slot ?? seen.indexOf(offer), 0, offer);
    delete offer.slot;
  }
  return offers;
}

/** A card locked in an earlier choice as it reads now, or null if it can't be taken any more. */
function upToDate(world: World, { kind, id, rarity, times }: Offer): Offer | null {
  if (kind === "boon") return open(world, id as BoonId) ? statOffer(world, id as BoonId) : null;
  const weapon = amplifiable(world, []).find((w) => w.id === id);
  if (weapon) return kind === "amplify" ? amplifyOffer(weapon, rarity, times) : weaponStep(world, weapon);
  return passivesLeft(world).includes(id as PassiveId) ? passiveStep(world, id as PassiveId) : null;
}

/** The cards locked in the last choice, for the one that opens now. One that is no use any more hands its lock back. */
export function takeKept(world: World): Offer[] {
  const { kept = [] } = world.boons;
  delete world.boons.kept;
  return kept.flatMap((card) => {
    const now = upToDate(world, card);
    if (now) return [{ ...now, locked: card.locked, slot: card.slot }];
    world.locks++;
    return [];
  });
}
