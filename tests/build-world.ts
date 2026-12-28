/** A run with nothing left to choose on a level up. */
import type { PassiveId, World } from "../src/sim/types.ts";
import { PASSIVE_INFO } from "../src/sim/upgrades/passive-info.ts";
import { createWorld } from "../src/sim/world.ts";

/** Every slot full and every upgrade taken. */
export function finished(seed = "amp"): World {
  const w = createWorld(seed);
  w.weapons = [
    { id: "arc", level: 5, boost: 1, timer: 0, evolved: "stormweb" },
    { id: "orbit", level: 5, boost: 1, timer: 0, evolved: "grinder" },
    { id: "pulse", level: 5, boost: 1, timer: 0, evolved: "nova" },
  ];
  for (const id of ["capacitor", "magnet", "plating", "overcharge", "breaker"] as PassiveId[])
    w.passives[id] = PASSIVE_INFO[id].maxLevel;
  w.pendingLevels = 1;
  return w;
}
