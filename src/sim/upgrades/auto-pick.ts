/** The setting that takes level-ups by itself in endless, so the game does not stop for them. */
import type { Rng } from "../rng.ts";
import type { Offer, World } from "../types.ts";
import { RARITIES } from "./rarity.ts";

/** One level-up taken for the player. */
export interface Picked {
  level: number;
  offers: Offer[];
  pick: Offer;
}

export interface PickedState {
  /** `total` counts them all. Only the newest are kept, for the HUD and the recorder to tell of. */
  picked: { total: number; last: Picked[] };
}

/** More than can be taken between two looks. */
const KEPT = 100;

/** The setting is for endless only. */
export const autoPicks = (world: World): boolean => world.queue.pick && world.endless !== null;

/** Mods and Mythics matter more and are rare: those stay the player's. */
export const takenForYou = (offers: readonly Offer[]): boolean =>
  offers.length > 0 && !offers.some((o) => o.kind === "mod" || o.kind === "mythic");

/** Rarest first. */
const RANKS = Object.keys(RARITIES);

/**
 * A locked card comes before any other: the player asked for it. Then the rarest card, at random between equals.
 * Stat cards are all Common, so beside Amplify cards they would never be taken: with one on the table every card
 * has the same chance.
 */
export function pickCard(table: readonly Offer[], rng: Rng): Offer {
  const locked = table.filter((o) => o.locked);
  const offers = locked.length > 0 ? locked : table;
  const rank = (o: Offer): number => (offers.some((c) => c.kind === "boon") ? 0 : RANKS.indexOf(o.rarity));
  const best = Math.min(...offers.map(rank));
  const from = offers.filter((o) => rank(o) === best);
  return from[rng.int(from.length)];
}

export function notePicked(world: World, pick: Offer): void {
  const { picked } = world;
  picked.total++;
  picked.last.push({ level: world.player.level, offers: [...world.offers], pick });
  if (picked.last.length > KEPT) picked.last.shift();
}

/** Those taken since `total` stood at `seen`. */
export const picksSince = ({ total, last }: PickedState["picked"], seen: number): Picked[] =>
  total > seen ? last.slice(-(total - seen)) : [];
