/** The choice of three that, with everything built, comes in place of every third automatic Amplify. */
import { isModLevel } from "../mods/choice.ts";
import type { Offer, World } from "../types.ts";
import { amplifiable, amplifyOffer, weaponByDamage } from "./amplify.ts";
import { BOON_IDS, BOON_INFO, type BoonId, BULKHEAD_HP, isBoon } from "./boon-info.ts";

/** Automatic Amplifies between two choices. */
const QUIET_BETWEEN = 2;
/** The Amplify card is never below Epic, and this often it is Legendary. */
const LEGENDARY_CHANCE = 0.25;
/** What an Amplify card adds here, against the same rarity elsewhere, before the boss and in endless. */
const AMPLIFY_TIMES = 2;
const ENDLESS_AMPLIFY_TIMES = 4;
/** How often the third card is a second Amplify and not a second stat. */
const SECOND_WEAPON_CHANCE = 0.5;

export const choosingBoon = (world: World): boolean => world.offers.some(isBoon);

/** Whether the level now being handed out opened a choice of mods already. */
export function openedMods({ player, pendingLevels, boons }: World): boolean {
  return boons.modLevels > 0 && isModLevel(player.level - pendingLevels + 1);
}

/** Whether the level now being handed out, which has nothing but Amplify to offer, brings the choice instead. */
export const boonDue = (world: World): boolean => world.boons.quiet >= QUIET_BETWEEN && !openedMods(world);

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
  const times = world.endless ? ENDLESS_AMPLIFY_TIMES : AMPLIFY_TIMES;
  return [amplifyOffer(weaponByDamage(world, weapons, world.rng.boons.next()), rarity, times)];
}

function describe(world: World, id: BoonId): string {
  if (id !== "bulkhead") return `${BOON_INFO[id].total(1)}.`;
  const repair = world.rules.healDrops ? ` and repair ${BULKHEAD_HP}` : ". This run allows no repair";
  return `${BOON_INFO[id].total(1)}${repair}.`;
}

const open = (world: World, id: BoonId): boolean => (world.boons.taken[id] ?? 0) < BOON_INFO[id].max;

/** A stat of a role that `shown` has none of. Every role is as likely as the next, however many it holds. */
function statCard(world: World, seen: readonly Offer[], shown: readonly Offer[]): Offer[] {
  const taken = new Set(shown.map((o) => BOON_INFO[o.id as BoonId]?.role));
  const free = BOON_IDS.filter((id) => !taken.has(BOON_INFO[id].role) && open(world, id));
  const fresh = unseen(free, (id) => id, seen);
  const roles = [...new Set(fresh.map((id) => BOON_INFO[id].role))];
  if (roles.length === 0) return [];
  const role = roles[world.rng.boons.int(roles.length)];
  const ids = fresh.filter((id) => BOON_INFO[id].role === role);
  const id = ids[world.rng.boons.int(ids.length)];
  const { name, max } = BOON_INFO[id];
  const level = (world.boons.taken[id] ?? 0) + 1;
  const maxLevel = Number.isFinite(max) ? max : 0;
  return [
    { kind: "boon", id, rarity: "common", name, description: describe(world, id), level, maxLevel, isNew: false },
  ];
}

/**
 * Three cards, weapons first: at least one Amplify and one stat, and the third either. None of them is
 * among `seen` if there is another.
 */
export function boonOffers(world: World, seen: readonly Offer[] = []): Offer[] {
  const weapons = amplifyCard(world, seen, []);
  const stats = statCard(world, seen, []);
  if (world.rng.boons.next() < SECOND_WEAPON_CHANCE) weapons.push(...amplifyCard(world, seen, weapons));
  while (weapons.length + stats.length < 3) {
    const stat = statCard(world, seen, stats);
    const more = stat.length > 0 ? stat : amplifyCard(world, seen, weapons);
    if (more.length === 0) break;
    (stat.length > 0 ? stats : weapons).push(...more);
  }
  return [...weapons, ...stats];
}
