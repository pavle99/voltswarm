import type { ModifierId, Rules, World } from "../types.ts";
import { THREAT_MULTIPLIERS } from "./threat.ts";

interface ModifierInfo {
  name: string;
  description: string;
  /** Multiplies the score multiplier. */
  factor: number;
  apply(rules: Rules): void;
}

export const MODIFIERS: Record<ModifierId, ModifierInfo> = {
  overclock: {
    name: "Overclock",
    description: "The whole game runs 30% faster.",
    factor: 1.35,
    apply: (r) => void (r.timeScale *= 1.3),
  },
  hardened: {
    name: "Hardened",
    description: "Enemies have 50% more health.",
    factor: 1.25,
    apply: (r) => void (r.enemyHp *= 1.5),
  },
  swarm: {
    name: "Swarm",
    description: "50% more enemies.",
    factor: 1.25,
    apply: (r) => void (r.spawnRate *= 1.5),
  },
  frenzy: {
    name: "Frenzy",
    description: "Enemies are 25% faster and hit 25% harder.",
    factor: 1.35,
    apply: (r) => {
      r.enemySpeed *= 1.25;
      r.enemyDamage *= 1.25;
    },
  },
  fragile: {
    name: "Fragile",
    description: "Your max health is halved.",
    factor: 1.5,
    apply: (r) => void (r.playerHp *= 0.5),
  },
  famine: {
    name: "Famine",
    description: "No repair pickups, and other pickups are half as common.",
    factor: 1.4,
    apply: (r) => {
      r.pickupRate *= 0.5;
      r.healDrops = false;
    },
  },
};

export const MODIFIER_IDS = Object.keys(MODIFIERS) as ModifierId[];

export function rulesFor(modifiers: readonly ModifierId[]): Rules {
  const rules: Rules = {
    timeScale: 1,
    enemyHp: 1,
    enemySpeed: 1,
    enemyDamage: 1,
    spawnRate: 1,
    playerHp: 1,
    pickupRate: 1,
    healDrops: true,
    twinElites: false,
    bossHp: 1,
    eliteGap: 1,
  };
  for (const id of modifiers) MODIFIERS[id].apply(rules);
  return rules;
}

export function scoreMultiplier(modifiers: readonly ModifierId[], threat = 0): number {
  return modifiers.reduce((product, id) => product * MODIFIERS[id].factor, THREAT_MULTIPLIERS[threat]);
}

/** The most a lost run is paid at, so dying quickly with everything on is never the best way to earn. */
export const LOSS_CAP = 3;

/** The multiplier a run is paid at, as it stands: a lost one is held to the cap. */
export function runMultiplier(world: World): number {
  const full = scoreMultiplier(world.modifiers, world.loadout.threat);
  // An endless run has been won already.
  return world.status === "lost" && !world.endless ? Math.min(full, LOSS_CAP) : full;
}

/** Points for what was done so far, before the win and the multiplier. */
export const basePoints = (world: World): number =>
  world.kills * 10 + world.player.level * 100 + Math.floor(world.time) * 5;

const WIN_POINTS = 20000;
/** What each threat level adds to the points for a win. */
const WIN_POINTS_PER_THREAT = 10000;

/** Points for winning at this level, before the multiplier. */
export const winPoints = (threat: number): number => WIN_POINTS + threat * WIN_POINTS_PER_THREAT;

/** For the run summary. Nothing is saved between runs. */
export function runScore(world: World): number {
  const base = basePoints(world) + (world.status === "won" ? winPoints(world.loadout.threat) : 0);
  return Math.round(base * runMultiplier(world));
}
