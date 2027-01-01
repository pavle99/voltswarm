/** When a run gets to choose a Mythic, and which ones it is shown. */
import { MYTHIC_SLOTS } from "../constants.ts";
import { fourthMythicChance, luckOf } from "../luck.ts";
import type { MythicId, Offer, World } from "../types.ts";
import { MYTHIC_IDS, MYTHIC_INFO } from "./mythics.ts";
import { slotsUsed } from "./slots.ts";

/** Reaching these levels brings a choice of Mythics instead of the usual cards: about 2:30, 5:15 and 7:15. */
export const MYTHIC_LEVELS: readonly number[] = [12, 24, 36];
const CHOICES = 3;

/** Mythics the run could still make use of: not owned, not banished, and not a Phoenix that already rose. */
export const usefulMythics = (world: World): MythicId[] =>
  MYTHIC_IDS.filter(
    (id) => !world.mythics.includes(id) && !world.banished.has(id) && !(id === "phoenix" && world.phoenixSpent),
  );

export const mythicSlotsFull = (world: World): boolean => slotsUsed(world, "mythic") >= MYTHIC_SLOTS;

/** Whether the level-up about to open is one of the set moments. */
const atMythicLevel = (world: World): boolean => MYTHIC_LEVELS.includes(world.player.level - world.pendingLevels + 1);

const roomFor = (world: World): boolean => !mythicSlotsFull(world) && usefulMythics(world).length > 0;

/** Whether the level about to open brings a choice of Mythics, a risen Phoenix aside. */
export const mythicLevel = (world: World): boolean => atMythicLevel(world) && roomFor(world);

/** Whether the cards about to open are a choice of Mythics, with a slot left to fill. */
export const mythicMoment = (world: World): boolean => (world.rebirth || atMythicLevel(world)) && roomFor(world);

/** Whether the open cards are a choice of Mythics. They never mix with others. */
export const choosingMythic = (world: World): boolean => world.offers[0]?.kind === "mythic";

const mythicOffer = (id: MythicId): Offer => ({
  kind: "mythic",
  id,
  rarity: "mythic",
  ...MYTHIC_INFO[id],
  level: 1,
  maxLevel: 1,
  isNew: true,
});

/** Up to `count` different Mythics. Those in `seen` only come up once the others run out. */
export function drawMythics(world: World, count: number, seen: readonly Offer[] = []): Offer[] {
  const { mythic } = world.rng;
  const wasSeen = (id: MythicId): boolean => seen.some((o) => o.id === id);
  const pool = usefulMythics(world);
  const fresh = pool.filter((id) => !wasSeen(id));
  const old = pool.filter(wasSeen);
  const drawn: Offer[] = [];
  while (drawn.length < count && fresh.length + old.length > 0) {
    const from = fresh.length > 0 ? fresh : old;
    drawn.push(mythicOffer(from.splice(mythic.int(from.length), 1)[0]));
  }
  return drawn;
}

export function mythicOffers(world: World): Offer[] {
  const extra = world.rng.mythic.next() < fourthMythicChance(luckOf(world)) ? 1 : 0;
  return drawMythics(world, CHOICES + extra);
}

/** Slots that are spoken for: by the levels still to bring a Mythic, waiting ones too, and by a risen Phoenix's successor. */
function slotsReserved(world: World): number {
  const reached = world.player.level - world.pendingLevels;
  return MYTHIC_LEVELS.filter((level) => level > reached).length + (world.rebirth ? 1 : 0);
}

/**
 * Whether a shrine adds its Mythic instead of swapping one out. A level's or a Phoenix's choice fills the very
 * slot it had reserved, so only a shrine ever uses this one up.
 */
export const shrineAdds = (world: World): boolean => slotsUsed(world, "mythic") + slotsReserved(world) < MYTHIC_SLOTS;

/** Nothing to add to and nothing to swap: the only Mythic was a Phoenix, and its successor isn't chosen yet. */
export const shrineWaits = (world: World): boolean => !shrineAdds(world) && world.mythics.length === 0;

/** The Mythic a shrine takes in exchange when it can't add one. */
export const mythicToSwap = (world: World): MythicId => world.mythics[world.rng.site.int(world.mythics.length)];
