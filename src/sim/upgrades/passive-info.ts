/** What the passives are and what each level of one says. */
import { LUCK_BRINGS, LUCK_PER_CARD } from "../luck.ts";
import { breakerText, magnetText, regeneratorText, thrustersText } from "../passives/text.ts";
import { TARGETING_CRIT } from "../passives/tuning.ts";
import type { PassiveId } from "../types.ts";
import type { Info } from "./weapon-info.ts";

export const PASSIVE_INFO: Record<PassiveId, Info> = {
  thrusters: { name: "Thrusters", maxLevel: 5, describe: (_, m) => thrustersText(m) },
  plating: { name: "Plating", maxLevel: 5, describe: (_, m) => `+${20 * m} max HP and repair ${20 * m}.` },
  magnet: { name: "Magnet", maxLevel: 5, describe: (_, m) => magnetText(m) },
  capacitor: {
    name: "Capacitor",
    maxLevel: 5,
    describe: (_, m) => `Weapons recharge ${Math.round(100 * (1 - 0.92 ** m))}% faster.`,
  },
  overcharge: { name: "Overcharge", maxLevel: 5, describe: (_, m) => `+${Math.round(12 * m)}% damage.` },
  targeting: {
    name: "Targeting",
    maxLevel: 5,
    describe: (_, m) => `+${Math.round(100 * TARGETING_CRIT * m)}% critical hit chance.`,
  },
  breaker: { name: "Breaker", maxLevel: 5, describe: (_, m) => breakerText(m) },
  fortune: {
    name: "Fortune",
    maxLevel: 5,
    describe: (_, m) => `+${Math.round(LUCK_PER_CARD * m)} Luck: ${LUCK_BRINGS}.`,
  },
  regenerator: { name: "Regenerator", maxLevel: 5, describe: (_, m) => regeneratorText(m) },
  splitter: {
    name: "Splitter",
    maxLevel: 3,
    describe: () => "+1 Arc jump, Orbit blade, Pulse ring, Lance beam, Wake spark, mine, drone and harpoon.",
  },
};
