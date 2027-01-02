import { BOSS_SECONDS, SCAR_MOST, SCAR_STEP } from "../constants.ts";
import type { StageId, World } from "../types.ts";
import type { ModifierId, ModifierPick, Rules } from "./rules.ts";
import { THREAT_MULTIPLIERS } from "./threat.ts";

export interface ModifierRank {
  description: string;
  /** Multiplies the score multiplier. */
  factor: number;
  apply(rules: Rules): void;
}

interface ModifierInfo {
  name: string;
  /** Rank 1 first. Rank 1 is what the modifier was before there were ranks. */
  ranks: readonly ModifierRank[];
}

const one = (description: string, factor: number, apply: ModifierRank["apply"]): ModifierRank[] => [
  { description, factor, apply },
];

const hardened = (health: number, factor: number): ModifierRank => ({
  description: `Enemies have ${Math.round(100 * (health - 1))}% more health.`,
  factor,
  apply: (r) => void (r.enemyHp *= health),
});

const swarm = (more: number, factor: number): ModifierRank => ({
  description: `${Math.round(100 * (more - 1))}% more enemies.`,
  factor,
  apply: (r) => {
    r.spawnRate *= more;
    // Each of the extra enemies' share of XP and kill points; see Rules.crowd.
    r.crowd *= more;
  },
});

const frenzy = (speed: number, damage: number, factor: number): ModifierRank => ({
  description: `Enemies are ${Math.round(100 * (speed - 1))}% faster and hit ${Math.round(100 * (damage - 1))}% harder.`,
  factor,
  apply: (r) => {
    r.enemySpeed *= speed;
    r.enemyDamage *= damage;
  },
});

/** When Early Boss brings the boss, and how far out Blackout lets the ship see. */
const EARLY_BOSS_SECONDS = BOSS_SECONDS - 120;
const BLACKOUT_SIGHT = 380;

/** The first six are the ones there have always been; the daily run and an old record know no others. */
export const MODIFIERS: Record<ModifierId, ModifierInfo> = {
  overclock: {
    name: "Overclock",
    ranks: one("The whole game runs 30% faster.", 1.35, (r) => void (r.timeScale *= 1.3)),
  },
  hardened: { name: "Hardened", ranks: [hardened(1.5, 1.25), hardened(2, 1.5), hardened(2.5, 1.75)] },
  swarm: { name: "Swarm", ranks: [swarm(1.5, 1.2), swarm(2, 1.4)] },
  frenzy: { name: "Frenzy", ranks: [frenzy(1.25, 1.25, 1.35), frenzy(1.35, 1.45, 1.65), frenzy(1.45, 1.65, 2.25)] },
  fragile: { name: "Fragile", ranks: one("Your max health is halved.", 1.5, (r) => void (r.playerHp *= 0.5)) },
  famine: {
    name: "Famine",
    ranks: one("No repair pickups, and other pickups are half as common.", 1.5, (r) => {
      r.pickupRate *= 0.5;
      r.healDrops = false;
    }),
  },
  scarred: {
    name: "Scarred",
    ranks: one(
      `Every hit that costs health takes ${100 * SCAR_STEP}% of your max HP for the run, down to ${100 * SCAR_MOST}%.`,
      1.25,
      (r) => void (r.scarring = true),
    ),
  },
  shielded: {
    name: "Shielded",
    ranks: one("Enemies ignore the first hit they take. Bosses don't.", 1.5, (r) => void (r.shielded = true)),
  },
  draft: {
    name: "Short Draft",
    ranks: one("Two cards instead of three to choose from.", 1.3, (r) => void (r.cards = 2)),
  },
  early: {
    name: "Early Boss",
    ranks: one(
      "The boss comes at 7:00 instead of 9:00, and enemies grow faster.",
      1.35,
      (r) => void (r.bossAt = EARLY_BOSS_SECONDS),
    ),
  },
  blackout: {
    name: "Blackout",
    ranks: one("You only see enemies close to your ship.", 1.2, (r) => void (r.sight = BLACKOUT_SIGHT)),
  },
};

export const MODIFIER_IDS = Object.keys(MODIFIERS) as ModifierId[];
export const ORIGINAL_IDS: readonly ModifierId[] = MODIFIER_IDS.slice(0, 6);

export const maxRank = (id: ModifierId): number => MODIFIERS[id].ranks.length;

/** How a modifier at a rank is written down: its id alone at rank 1. */
export const pickOf = (id: ModifierId, rank = 1): ModifierPick => (rank > 1 ? `${id}:${rank}` : id) as ModifierPick;

const idOf = (pick: ModifierPick): ModifierId => pick.split(":")[0] as ModifierId;
const rankOf = (pick: ModifierPick): number => Number(pick.split(":")[1] ?? 1);

/** Every modifier at every rank. */
export const MODIFIER_PICKS: readonly ModifierPick[] = MODIFIER_IDS.flatMap((id) =>
  MODIFIERS[id].ranks.map((_, i) => pickOf(id, i + 1)),
);

export const isModifierPick = (value: unknown): value is ModifierPick =>
  (MODIFIER_PICKS as readonly unknown[]).includes(value);

export const RANK_NUMERALS = ["", " I", " II", " III"];

/** Everything to show of a modifier at its rank. A modifier with ranks names the rank. */
export function modifierInfo(pick: ModifierPick): ModifierRank & { id: ModifierId; rank: number; name: string } {
  const id = idOf(pick);
  const rank = rankOf(pick);
  const { name, ranks } = MODIFIERS[id];
  return { ...ranks[rank - 1], id, rank, name: ranks.length > 1 ? name + RANK_NUMERALS[rank] : name };
}

export function rulesFor(modifiers: readonly ModifierPick[]): Rules {
  const rules: Rules = {
    timeScale: 1,
    enemyHp: 1,
    enemySpeed: 1,
    enemyDamage: 1,
    spawnRate: 1,
    crowd: 1,
    playerHp: 1,
    pickupRate: 1,
    healDrops: true,
    twinElites: false,
    bossHp: 1,
    eliteGap: 1,
    scarring: false,
    shielded: false,
    cards: 3,
    bossAt: BOSS_SECONDS,
    sight: Infinity,
  };
  for (const pick of modifiers) modifierInfo(pick).apply(rules);
  return rules;
}

/** What a stage pays over The Grid for being harder. The daily run is always The Grid. */
export const STAGE_MULTIPLIERS: Record<StageId, number> = { grid: 1, rift: 1.2, foundry: 1.15 };

export function scoreMultiplier(modifiers: readonly ModifierPick[], threat = 0, stage: StageId = "grid"): number {
  return modifiers.reduce(
    (product, pick) => product * modifierInfo(pick).factor,
    THREAT_MULTIPLIERS[threat] * STAGE_MULTIPLIERS[stage],
  );
}

/** The most a lost run is paid at, so dying quickly with everything on is never the best way to earn. */
export const LOSS_CAP = 3;

/** The multiplier a run is paid at, as it stands: a lost one is held to the cap. */
export function runMultiplier(world: World): number {
  const full = scoreMultiplier(world.modifiers, world.loadout.threat, world.loadout.stage);
  // An endless run has been won already.
  return world.status === "lost" && !world.endless ? Math.min(full, LOSS_CAP) : full;
}

/**
 * Points for what was done so far, before the win and the multiplier. More enemies from a modifier mean more
 * kills, so each is worth that much less, as its XP is: Swarm pays through its bonus alone. `share` is how much
 * less.
 */
export const basePoints = (world: World, share = world.rules.crowd): number =>
  (world.kills * 10) / share + world.player.level * 100 + Math.floor(world.time) * 5;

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
