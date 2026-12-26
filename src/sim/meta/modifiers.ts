import type { ModifierId, Rules, World } from "../types.ts";
import { THREAT_BONUS } from "./threat.ts";

interface ModifierInfo {
  name: string;
  description: string;
  /** Added to the score multiplier. */
  bonus: number;
  apply(rules: Rules): void;
}

export const MODIFIERS: Record<ModifierId, ModifierInfo> = {
  overclock: {
    name: "Overclock",
    description: "The whole game runs 30% faster.",
    bonus: 0.25,
    apply: (r) => void (r.timeScale *= 1.3),
  },
  hardened: {
    name: "Hardened",
    description: "Enemies have 50% more health.",
    bonus: 0.25,
    apply: (r) => void (r.enemyHp *= 1.5),
  },
  swarm: {
    name: "Swarm",
    description: "50% more enemies.",
    bonus: 0.25,
    apply: (r) => void (r.spawnRate *= 1.5),
  },
  frenzy: {
    name: "Frenzy",
    description: "Enemies are 25% faster and hit 25% harder.",
    bonus: 0.3,
    apply: (r) => {
      r.enemySpeed *= 1.25;
      r.enemyDamage *= 1.25;
    },
  },
  fragile: {
    name: "Fragile",
    description: "Your max health is halved.",
    bonus: 0.3,
    apply: (r) => void (r.playerHp *= 0.5),
  },
  famine: {
    name: "Famine",
    description: "No repair pickups, and other pickups are half as common.",
    bonus: 0.2,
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
    bossHp: 1,
    eliteGap: 1,
  };
  for (const id of modifiers) MODIFIERS[id].apply(rules);
  return rules;
}

export function scoreMultiplier(modifiers: readonly ModifierId[], threat = 0): number {
  return modifiers.reduce((sum, id) => sum + MODIFIERS[id].bonus, 1) + threat * THREAT_BONUS;
}

/** Points for what was done so far, before the win and the multiplier. */
export const basePoints = (world: World): number =>
  world.kills * 10 + world.player.level * 100 + Math.floor(world.time) * 5;

/** For the run summary. Nothing is saved between runs. */
export function runScore(world: World): number {
  const base = basePoints(world) + (world.status === "won" ? 20000 : 0);
  return Math.round(base * scoreMultiplier(world.modifiers, world.loadout.threat));
}
