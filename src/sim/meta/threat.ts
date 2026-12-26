/** Threat levels: each adds to the ones below it. Winning at a level unlocks the next, per stage. */
import type { Rules } from "../types.ts";

interface ThreatInfo {
  name: string;
  description: string;
  apply(rules: Rules): void;
}

/** Index 0 is threat level 1. Level 0 is the unchanged game. */
export const THREATS: readonly ThreatInfo[] = [
  {
    name: "Armored",
    description: "Enemies have 25% more health.",
    apply: (r) => void (r.enemyHp *= 1.25),
  },
  {
    name: "Crowded",
    description: "20% more enemies, and they are 15% faster.",
    apply: (r) => {
      r.spawnRate *= 1.2;
      r.enemySpeed *= 1.15;
    },
  },
  {
    name: "Apex",
    description: "The boss has 60% more health. Enemies hit 35% harder.",
    apply: (r) => {
      r.bossHp *= 1.6;
      r.enemyDamage *= 1.35;
    },
  },
  {
    name: "Hunted",
    description: "Elites arrive much more often. Enemies hit 15% harder.",
    apply: (r) => {
      r.eliteGap *= 0.7;
      r.enemyDamage *= 1.15;
    },
  },
  {
    name: "Overrun",
    description: "Enemies have 25% more health and move 5% faster.",
    apply: (r) => {
      r.enemyHp *= 1.25;
      r.enemySpeed *= 1.05;
    },
  },
];

export const MAX_THREAT = THREATS.length;

/** Added to the score multiplier, and so to Charge, per level. */
export const THREAT_BONUS = 0.25;

export function applyThreat(rules: Rules, level: number): void {
  for (const threat of THREATS.slice(0, level)) threat.apply(rules);
}
