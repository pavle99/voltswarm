/** Threat levels: each adds to the ones below it. Winning at a level unlocks the next, per stage. */
import { endlessGrowth } from "../endless.ts";
import { lateShare } from "../scaling.ts";
import type { World } from "../types.ts";
import type { Rules } from "./rules.ts";

/** The rules a level can also raise bit by bit in the second half. */
type GrowingRule = "enemyHp" | "enemySpeed" | "enemyDamage" | "spawnRate";

interface ThreatInfo {
  name: string;
  description: string;
  /** In force from the first second. */
  apply(rules: Rules): void;
  /** Extra factors that grow from 1 at 4:00 to these at 9:00. */
  late: Partial<Record<GrowingRule, number>>;
}

/** Index 0 is threat level 1. Level 0 is the unchanged game. */
export const THREATS: readonly ThreatInfo[] = [
  {
    name: "Armored",
    description: "Enemies have 10% more health. From 4:00 it keeps growing, to almost double at 9:00.",
    apply: (r) => void (r.enemyHp *= 1.1),
    late: { enemyHp: 1.7 },
  },
  {
    name: "Crowded",
    description:
      "10% more enemies, and they are 5% faster. From 4:00 both keep growing, to 60% more and 15% faster at 9:00.",
    apply: (r) => {
      r.spawnRate *= 1.1;
      r.enemySpeed *= 1.05;
    },
    late: { spawnRate: 1.45, enemySpeed: 1.09 },
  },
  {
    name: "Apex",
    description:
      "The boss has 60% more health. Enemies hit 15% harder, growing from 4:00 to about two thirds harder at 9:00.",
    apply: (r) => {
      r.bossHp *= 1.6;
      r.enemyDamage *= 1.15;
    },
    late: { enemyDamage: 1.45 },
  },
  {
    name: "Hunted",
    description:
      "Elites arrive much more often. From 4:00 enemies keep growing, to 12% more health, 20% more damage and 3% more speed at 9:00.",
    apply: (r) => void (r.eliteGap *= 0.7),
    late: { enemyHp: 1.12, enemyDamage: 1.2, enemySpeed: 1.03 },
  },
  {
    name: "Overrun",
    description:
      "Enemies have 10% more health. From 4:00 the swarm swells, to 20% more enemies with 15% more health and 10% more damage at 9:00.",
    apply: (r) => void (r.enemyHp *= 1.1),
    // Little late health: with much more than level 4 has, only builds with Chain Reaction keep up.
    // With more damage, a late Dart would destroy even a Spark with a maxed Workshop in one hit.
    late: { enemyHp: 1.05, spawnRate: 1.2, enemyDamage: 1.1 },
  },
  {
    name: "Rationed",
    description: "Half as many pickups, Repair included.",
    apply: (r) => void (r.pickupRate *= 0.5),
    late: {},
  },
  {
    name: "Flooded",
    description: "20% more enemies.",
    apply: (r) => void (r.spawnRate *= 1.2),
    late: {},
  },
  {
    name: "Relentless",
    description: "Enemies are 10% faster and hit 10% harder.",
    apply: (r) => {
      r.enemySpeed *= 1.1;
      r.enemyDamage *= 1.1;
    },
    late: {},
  },
  {
    name: "Warlords",
    description: "Every elite has two types at once and makes the attacks of both. Enemies have 20% more health.",
    apply: (r) => {
      r.twinElites = true;
      r.enemyHp *= 1.2;
    },
    late: {},
  },
  {
    name: "Last Stand",
    description: "Two bosses arrive at once, and you have to destroy both.",
    // Who comes along is in bosses/fight.ts.
    apply: () => {},
    late: {},
  },
];

export const MAX_THREAT = THREATS.length;

/** From Threat 6, the chance that a Rare in a cache is an Epic instead. Nothing below Epic is left at the top. */
export const cacheEpicChance = (level: number): number => Math.max(0, level - 5) / (MAX_THREAT - 5);

/** What each level, 0 to the last, multiplies the score, and so Charge, by. */
export const THREAT_MULTIPLIERS: readonly number[] = [1, 1.25, 1.5, 1.75, 2, 2.25, 2.75, 3.25, 4, 5, 6];

export function applyThreat(rules: Rules, level: number): void {
  for (const threat of THREATS.slice(0, level)) threat.apply(rules);
}

/** What the levels up to `level` add to a rule at `time`, on top of the flat part in `Rules`. */
export function lateThreat(rule: GrowingRule, level: number, time: number, bossAt?: number): number {
  const grown = lateShare(time, bossAt);
  let factor = 1;
  for (let i = 0; i < level; i++) factor *= 1 + ((THREATS[i].late[rule] ?? 1) - 1) * grown;
  return factor;
}

/** A rule as it stands right now, with the threat level's late part and what endless adds. */
export function ruleNow(world: World, rule: GrowingRule): number {
  return (
    world.rules[rule] *
    lateThreat(rule, world.loadout.threat, world.time, world.rules.bossAt) *
    endlessGrowth(world, rule)
  );
}
