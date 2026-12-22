/** Threat levels: each adds to the ones below it. Winning at a level unlocks the next, per stage. */
import type { Rules } from './types.ts';

interface ThreatInfo {
  name: string;
  description: string;
  apply(rules: Rules): void;
}

/** Index 0 is threat level 1. Level 0 is the unchanged game. */
export const THREATS: readonly ThreatInfo[] = [
  {
    name: 'Armored',
    description: 'Enemies have 25% more health.',
    apply: (r) => void (r.enemyHp *= 1.25),
  },
  {
    name: 'Crowded',
    description: '20% more enemies.',
    apply: (r) => void (r.spawnRate *= 1.2),
  },
  {
    name: 'Apex',
    description: 'The boss has 60% more health. Enemies hit 20% harder.',
    apply: (r) => {
      r.bossHp *= 1.6;
      r.enemyDamage *= 1.2;
    },
  },
  {
    name: 'Hunted',
    description: 'Elites arrive much more often.',
    apply: (r) => void (r.eliteGap *= 0.7),
  },
  {
    name: 'Overrun',
    description: 'Enemies have 30% more health and move 10% faster.',
    apply: (r) => {
      r.enemyHp *= 1.3;
      r.enemySpeed *= 1.1;
    },
  },
];

export const MAX_THREAT = THREATS.length;

/** Added to the score multiplier, and so to Charge, per level. */
export const THREAT_BONUS = 0.25;

export function applyThreat(rules: Rules, level: number): void {
  for (const threat of THREATS.slice(0, level)) threat.apply(rules);
}
