/** When a run gets to choose a Mythic, and which ones it is shown. */
import { SHRINE_SLOT } from "../constants.ts";
import { fourthMythicChance, luckOf } from "../luck.ts";
import type { MythicId, Offer, World } from "../types.ts";
import { MYTHIC_IDS, MYTHIC_INFO } from "./mythics.ts";

/** Reaching these levels brings a choice of Mythics instead of the usual cards: about 2:30, 5:15 and 7:15. */
export const MYTHIC_LEVELS: readonly number[] = [12, 24, 36];
const CHOICES = 3;

/** Mythics the run could still make use of: not owned, not banished, and not a Phoenix that already rose. */
export const usefulMythics = (world: World): MythicId[] =>
  MYTHIC_IDS.filter(
    (id) => !world.mythics.includes(id) && !world.banished.has(id) && !(id === "phoenix" && world.phoenixSpent),
  );

/**
 * The slot the Mythic being chosen goes into: the one a risen Phoenix left, or else the first a level can fill.
 * A level's choice that was put off before the Phoenix rose is still that level's. Null if there is none.
 */
export function choiceSlot(world: World): number | null {
  const risen = world.rebirth ? world.rebirthSlot : null;
  if (risen !== null && !world.queue.keptLevel) return risen;
  for (let slot = 0; slot < SHRINE_SLOT; slot++) if (!world.mythics[slot] && slot !== risen) return slot;
  return null;
}

/** Whether the level-up about to open is one of the set moments. */
const atMythicLevel = (world: World): boolean => MYTHIC_LEVELS.includes(world.player.level - world.pendingLevels + 1);

const roomFor = (world: World): boolean => choiceSlot(world) !== null && usefulMythics(world).length > 0;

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

/** Nothing to do for a shrine yet: its own slot held the Phoenix that just rose, and waits for the successor. */
export const shrineWaits = (world: World): boolean => world.rebirth && world.rebirthSlot === SHRINE_SLOT;

/** Whether a shrine fills its empty slot instead of replacing the Mythic in it. */
export const shrineAdds = (world: World): boolean => !world.mythics[SHRINE_SLOT] && !shrineWaits(world);
