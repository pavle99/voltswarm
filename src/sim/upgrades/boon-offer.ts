/** The choice of three that endless opens in place of every third automatic Amplify. */
import { isModLevel } from "../mods/choice.ts";
import type { Offer, WeaponState, World } from "../types.ts";
import { amplifiable, amplifyOffer } from "./amplify.ts";
import { BOON_IDS, BOON_INFO, type BoonId, type BoonRole, BULKHEAD_HP, isBoon } from "./boon-info.ts";

/** Automatic Amplifies between two choices. */
const QUIET_BETWEEN = 2;
/** The Amplify card is never below Epic, and this often it is Legendary. */
const LEGENDARY_CHANCE = 0.25;
/** What the Amplify card adds here, against the same rarity elsewhere: it is one choice for three levels. */
const AMPLIFY_TIMES = 4;

export const choosingBoon = (world: World): boolean => world.offers.some(isBoon);

/** Whether the level now being handed out opened a choice of mods already. */
function openedMods({ player, pendingLevels, boons }: World): boolean {
  return boons.modLevels > 0 && isModLevel(player.level - pendingLevels + 1);
}

/** Whether the level now being handed out, which has nothing but Amplify to offer, brings the choice instead. */
export const boonDue = (world: World): boolean =>
  world.endless !== null && world.boons.quiet >= QUIET_BETWEEN && !openedMods(world);

/** An automatic Amplify was given for the level now being handed out. */
export function countQuiet(world: World): void {
  if (!world.endless) return;
  if (openedMods(world)) world.boons.modLevels--;
  else world.boons.quiet++;
}

/** Those of `list` that `seen` doesn't show, or all of them if it shows every one. */
function unseen<T>(list: readonly T[], idOf: (item: T) => string, seen: readonly Offer[]): readonly T[] {
  const fresh = list.filter((item) => !seen.some((o) => o.id === idOf(item)));
  return fresh.length > 0 ? fresh : list;
}

/** A weapon by the share of the damage it has done, so the card is rarely about one that hardly matters. */
function weaponFor(world: World, weapons: readonly WeaponState[]): WeaponState {
  const done = (w: WeaponState): number => 1 + (world.damageBy[w.id] ?? 0);
  let at = world.rng.boons.next() * weapons.reduce((sum, w) => sum + done(w), 0);
  return weapons.find((w) => (at -= done(w)) < 0) ?? weapons[0];
}

function damageCard(world: World, seen: readonly Offer[]): Offer[] {
  const weapons = unseen(amplifiable(world, []), (w) => w.id, seen);
  if (weapons.length === 0) return [];
  const rarity = world.rng.boons.next() < LEGENDARY_CHANCE ? "legendary" : "epic";
  return [amplifyOffer(weaponFor(world, weapons), rarity, AMPLIFY_TIMES)];
}

function describe(world: World, id: BoonId): string {
  if (id !== "bulkhead") return `${BOON_INFO[id].total(1)}.`;
  const repair = world.rules.healDrops ? ` and repair ${BULKHEAD_HP}` : ". Famine allows no repair";
  return `${BOON_INFO[id].total(1)}${repair}.`;
}

function roleCard(world: World, role: BoonRole, seen: readonly Offer[]): Offer[] {
  const open = BOON_IDS.filter((id) => BOON_INFO[id].role === role && (world.boons.taken[id] ?? 0) < BOON_INFO[id].max);
  const ids = unseen(open, (id) => id, seen);
  if (ids.length === 0) return [];
  const id = ids[world.rng.boons.int(ids.length)];
  const { name, max } = BOON_INFO[id];
  const level = (world.boons.taken[id] ?? 0) + 1;
  return [
    { kind: "boon", id, rarity: "common", name, description: describe(world, id), level, maxLevel: max, isNew: false },
  ];
}

/** One card each for damage, toughness and utility, none of them among `seen` if there is another. */
export const boonOffers = (world: World, seen: readonly Offer[] = []): Offer[] => [
  ...damageCard(world, seen),
  ...roleCard(world, "toughness", seen),
  ...roleCard(world, "utility", seen),
];
