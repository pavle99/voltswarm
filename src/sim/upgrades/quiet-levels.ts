/** Levels that leave nothing to choose: they are given without stopping the game. */
import { choosingMod } from "../mods/choice.ts";
import type { World } from "../types.ts";
import { isBoon } from "./boon-info.ts";
import { boonDue, choosingBoon, countQuiet } from "./boon-offer.ts";
import { candidatesFor } from "./deal.ts";
import { evolutionOffers } from "./evolutions.ts";
import { refreshLocked } from "./kept.ts";
import { choosingMythic, mythicLevel } from "./mythic-offer.ts";
import { quietAmplify } from "./quiet.ts";

/** Nothing but Amplify cards could be dealt for the level that is waiting. */
export const onlyAmplifyLeft = (world: World): boolean =>
  !mythicLevel(world) &&
  world.offers.every((o) => o.kind === "amplify") &&
  candidatesFor(world).length === 0 &&
  evolutionOffers(world).length === 0;

/**
 * Takes the pending levels that leave nothing to choose. In endless every third brings a choice instead:
 * with level-ups opened by the player that one is put by, and the levels after it go on.
 */
export function takeQuietLevels(world: World): void {
  while (world.pendingLevels > 0 && onlyAmplifyLeft(world)) {
    if (!boonDue(world)) {
      if (!quietAmplify(world)) return;
      countQuiet(world);
    } else if (world.queue.hold) {
      world.boons.quiet = 0;
      world.queue.banked++;
    } else return;
    world.pendingLevels--;
  }
}

/** Whether the closed cards are a choice that put the locked ones aside, and no level's. */
const closedAside = (world: World): boolean =>
  !world.queue.keptLevel && (choosingMod(world) || choosingMythic(world) || world.offers.some(isBoon));

/**
 * With level-ups opened by the player, what has nothing to choose doesn't wait for the rest. A level behind
 * a waiting level-up or Mythic does, since that pick decides what it can offer.
 */
export function giveQuiet(world: World): void {
  const { queue } = world;
  if (!queue.shelved) {
    takeQuietLevels(world);
    return;
  }
  // An endless choice closed on the screen of a run that had the setting off is still counted as a level.
  if (queue.keptLevel && queue.banked === 0 && choosingBoon(world)) {
    queue.keptLevel = false;
    queue.banked++;
    world.pendingLevels--;
  }
  if (!closedAside(world)) return;
  // The cards on the table are the closed choice's: what a level would be dealt is in the ones behind it.
  const { offers } = world;
  world.offers = world.held;
  refreshLocked(world);
  takeQuietLevels(world);
  world.held = world.offers;
  world.offers = offers;
}
