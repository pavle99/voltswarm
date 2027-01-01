import type { PickupKind } from "../types.ts";

export const PICKUP_INFO: Record<PickupKind, { name: string; description: string }> = {
  heal: { name: "Repair", description: "Restores 30% of max HP. Past full it builds a shield." },
  magnet: { name: "Magnet", description: "Pulls in every gem." },
  surge: { name: "Surge", description: "Double damage for 10 seconds." },
  bomb: { name: "Overload", description: "Blasts everything nearby." },
  stasis: { name: "Stasis", description: "Freezes the swarm and all shots for 5 seconds. The boss shrugs it off." },
};
