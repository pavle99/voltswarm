import { FASTEST_KILL_SECONDS } from "../bosses/guard.ts";
import { BOSS_SECONDS } from "../constants.ts";
import { LUCK_PER_RANK } from "../luck.ts";
import { SHARED_MOD_IDS, type ModId } from "../mods/info.ts";
import type { StageId, WeaponId, World } from "../types.ts";
import {
  ACHIEVEMENT_IDS,
  type AchievementId,
  newlyDone,
  OLD_MAX_THREAT,
  openMods,
  rewardFor,
  threatWon,
} from "./achievements.ts";
/**
 * Progress kept between runs: currency, permanent upgrades, unlocks and records.
 * Pure data and rules; saving it is the caller's job (see src/profile.ts).
 */
import { type Bounties, claimBounty, parseBounties, runBounty } from "./bounty.ts";
import { creditMastery, emptyMastery, type Mastery, type MasteryRanks, parseMastery } from "./mastery.ts";
import { runScore, scoreMultiplier } from "./modifiers.ts";
import { START_WEAPONS, startUnlock, type StartUnlockId, type StartWeapon } from "./start-weapons.ts";
import { MAX_THREAT } from "./threat.ts";

export type UpgradeId =
  | "hull"
  | "coils"
  | "drive"
  | "collector"
  | "optics"
  | "luck"
  | "reroll"
  | "banish"
  | "lock"
  | "reflex"
  | "shrine"
  | "nanites";
export type ShipId = "spark" | "wisp" | "bastion" | "mirage";
export type BossId = "core" | "matriarch";
export type UnlockId = StartUnlockId | "wisp" | "bastion" | "mirage" | "lance" | "matriarch" | "rift" | "foundry";

export type Ranks = Record<UpgradeId, number>;

/** Everything from the profile that changes how a run plays. Part of the seed's replay. */
export interface Loadout {
  ranks: Ranks;
  ship: ShipId;
  weapon: StartWeapon;
  boss: BossId;
  /** The Lance has to be unlocked before it is offered to a run that started with something else. */
  lance: boolean;
  stage: StageId;
  /** 0 is the unchanged game. */
  threat: number;
  /** The weapon mods the run may be offered. */
  mods: ModId[];
  /** Each weapon's mastery rank. Runs saved before mastery have none. */
  mastery?: MasteryRanks;
}

export interface Records {
  runs: number;
  wins: number;
  bestScore: number;
  /** Seconds from the boss arriving to it dying; 0 until the first win. */
  fastestBoss: number;
  /** Highest score multiplier won with; 0 until the first win. */
  topMultiplier: number;
  /** The top one from before multipliers multiplied, kept as proof of old wins; see achievements.ts. */
  oldMultiplier: number;
  /** Most seconds survived past a win; 0 until the first endless run. */
  longestEndless: number;
}

export interface Profile {
  version: 1;
  charge: number;
  ranks: Ranks;
  unlocked: UnlockId[];
  records: Records;
  ship: ShipId;
  weapon: StartWeapon;
  boss: BossId;
  achievements: AchievementId[];
  /** Those of them paid for what the profile already showed, not for a run. */
  credited: AchievementId[];
  /** Starting weapons a run has been won with. */
  weaponWins: StartWeapon[];
  stage: StageId;
  /** The level picked on the start screen. */
  threat: number;
  /** The highest level open on each stage. */
  threats: Record<StageId, number>;
  /** Best score of the latest daily run played; day is '' before the first. */
  daily: { day: string; score: number };
  mastery: Mastery;
  bounties: Bounties;
}

interface UpgradeInfo {
  name: string;
  /** What each rank adds: `step` of `unit`, then what it is added to. */
  step: number;
  unit: "%" | "";
  effect: string;
  max: number;
  /** Rank n costs n times this, and GATED_COST times more if it is a gated one. */
  cost: number;
  /** The threat level each of the last ranks asks for a win at. */
  gates?: readonly number[];
}

const GATED_COST = 3;

export const UPGRADES: Record<UpgradeId, UpgradeInfo> = {
  hull: { name: "Hull", step: 5, unit: "%", effect: "max HP", max: 7, cost: 15, gates: [6, 8] },
  nanites: { name: "Nanites", step: 0.1, unit: "", effect: "HP a second", max: 5, cost: 20 },
  coils: { name: "Coils", step: 3, unit: "%", effect: "damage", max: 7, cost: 20, gates: [6, 8] },
  drive: { name: "Drive", step: 2, unit: "%", effect: "move speed", max: 5, cost: 15 },
  collector: { name: "Collector", step: 30, unit: "%", effect: "pickup radius", max: 5, cost: 10 },
  optics: { name: "Optics", step: 2, unit: "%", effect: "critical hit chance", max: 5, cost: 20 },
  luck: { name: "Luck", step: LUCK_PER_RANK, unit: "", effect: "Luck", max: 7, cost: 25, gates: [6, 10] },
  reflex: { name: "Reflex", step: -7, unit: "%", effect: "ability cooldown", max: 3, cost: 25 },
  reroll: { name: "Reroll", step: 1, unit: "", effect: "card reroll per run", max: 3, cost: 40 },
  banish: { name: "Banish", step: 1, unit: "", effect: "card removed per run", max: 3, cost: 40 },
  lock: { name: "Lock", step: 1, unit: "", effect: "card lock per run", max: 2, cost: 30 },
  shrine: { name: "Shrine", step: 1, unit: "", effect: "shrine per run", max: 1, cost: 150 },
};
export const UPGRADE_IDS = Object.keys(UPGRADES) as UpgradeId[];

export const SHIPS: Record<ShipId, { name: string; description: string; hp: number; speed: number }> = {
  spark: { name: "Spark", description: "No strengths, no weaknesses. Space: dash.", hp: 1, speed: 1 },
  wisp: { name: "Wisp", description: "20% faster, 30% less HP. Space: blink.", hp: 0.7, speed: 1.2 },
  bastion: { name: "Bastion", description: "20% more HP, 15% slower. Space: leap and slam.", hp: 1.2, speed: 0.85 },
  mirage: { name: "Mirage", description: "10% less HP. Space: dash and leave a decoy.", hp: 0.9, speed: 1 },
};

export const BOSSES: Record<BossId, { name: string; description: string }> = {
  core: { name: "The Core", description: "Dashes and throws rings of shots." },
  matriarch: { name: "Matriarch", description: "Births broods and sprays spirals of shots." },
};

export const STAGES: Record<StageId, { name: string; description: string }> = {
  grid: { name: "The Grid", description: "The first arena." },
  rift: { name: "The Rift", description: "New enemies and a new boss." },
  foundry: { name: "The Foundry", description: "The floor is live. Lead the swarm onto it." },
};
export const STAGE_IDS = Object.keys(STAGES) as StageId[];

const level = (world: World, id: WeaponId): number => world.weapons.find((w) => w.id === id)?.level ?? 0;
const wonWith = (world: World, modifiers: number): boolean =>
  world.status === "won" && world.modifiers.length >= modifiers;
/** The threat level a win at which, or higher, unlocks Mirage. */
const MIRAGE_THREAT = 6;
/** Starting with a weapon opens once a run has taken it to level 5. */
const startWith = (id: WeaponId, name: string) => ({
  name: `Start with ${name}`,
  how: `Take ${name} to level 5.`,
  done: (world: World) => level(world, id) >= 5,
});

export const UNLOCKS: Record<UnlockId, { name: string; how: string; done(world: World): boolean }> = {
  orbit: startWith("orbit", "Orbit"),
  pulse: startWith("pulse", "Pulse"),
  wake: startWith("wake", "Wake"),
  mines: startWith("mines", "Mines"),
  drones: startWith("drones", "Drones"),
  harpoon: startWith("harpoon", "Harpoon"),
  wisp: { name: "Wisp", how: "Survive for 5 minutes.", done: (w) => w.time >= 300 },
  bastion: { name: "Bastion", how: "Destroy 3,000 enemies in one run.", done: (w) => w.kills >= 3000 },
  mirage: {
    name: "Mirage",
    how: `Win at Threat ${MIRAGE_THREAT} or higher.`,
    done: (w) => wonWith(w, 0) && w.loadout.threat >= MIRAGE_THREAT,
  },
  lance: { name: "Lance", how: "Win with a modifier on.", done: (w) => wonWith(w, 1) },
  // Lance has to be in the cards before it can get to level 5, and its text says how.
  "lance-start": { ...startWith("lance", "Lance"), how: "Win with a modifier on, then take Lance to level 5." },
  matriarch: { name: "Matriarch", how: "Win with two modifiers on.", done: (w) => wonWith(w, 2) },
  rift: { name: "The Rift", how: "Win a run.", done: (w) => wonWith(w, 0) },
  foundry: {
    name: "The Foundry",
    how: "Win a run on The Rift.",
    done: (w) => w.loadout.stage === "rift" && wonWith(w, 0),
  },
};
export const UNLOCK_IDS = Object.keys(UNLOCKS) as UnlockId[];

const noRanks = (): Ranks => ({
  hull: 0,
  coils: 0,
  drive: 0,
  collector: 0,
  optics: 0,
  luck: 0,
  reroll: 0,
  banish: 0,
  lock: 0,
  reflex: 0,
  shrine: 0,
  nanites: 0,
});

export const defaultLoadout = (): Loadout => ({
  ranks: noRanks(),
  ship: "spark",
  weapon: "arc",
  boss: "core",
  lance: false,
  stage: "grid",
  threat: 0,
  mods: [...SHARED_MOD_IDS],
  mastery: {},
});

export const emptyProfile = (): Profile => ({
  version: 1,
  charge: 0,
  ranks: noRanks(),
  unlocked: [],
  records: { runs: 0, wins: 0, bestScore: 0, fastestBoss: 0, topMultiplier: 0, oldMultiplier: 0, longestEndless: 0 },
  ship: "spark",
  weapon: "arc",
  boss: "core",
  achievements: [],
  credited: [],
  weaponWins: [],
  stage: "grid",
  threat: 0,
  threats: { grid: 0, rift: 0, foundry: 0 },
  daily: { day: "", score: 0 },
  mastery: emptyMastery(),
  bounties: {},
});

export function canUseShip(p: Profile, ship: ShipId): boolean {
  return ship === "spark" || p.unlocked.includes(ship);
}
export function canUseWeapon(p: Profile, weapon: StartWeapon): boolean {
  return weapon === "arc" || p.unlocked.includes(startUnlock(weapon));
}
export function canUseStage(p: Profile, stage: StageId): boolean {
  return stage === "grid" || p.unlocked.includes(stage);
}
export function canUseBoss(p: Profile, boss: BossId): boolean {
  return boss === "core" || p.unlocked.includes(boss);
}

/**
 * The highest threat level open on a stage: what wins there have opened, or one level below the highest won
 * anywhere, whichever is more. `threats` keeps only the first, since it also stands as proof of a win.
 */
export function openThreat(p: Profile, stage: StageId): number {
  return Math.max(p.threats[stage], threatWon(p) - 1);
}

type Saved = Partial<Record<keyof Profile, unknown>>;

/** A saved number if it is finite and positive, capped at max; otherwise 0. */
const count = (v: unknown, max = Number.MAX_SAFE_INTEGER): number =>
  typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.min(v, max) : 0;

/** Currency, ranks, unlocks and records. */
function readProgress(out: Profile, s: Saved): void {
  out.charge = Math.floor(count(s.charge));
  const ranks = (s.ranks ?? {}) as Partial<Ranks>;
  for (const id of UPGRADE_IDS) out.ranks[id] = Math.floor(count(ranks[id], UPGRADES[id].max));
  if (Array.isArray(s.unlocked)) out.unlocked = UNLOCK_IDS.filter((id) => (s.unlocked as unknown[]).includes(id));
  const records = (s.records ?? {}) as Partial<Records>;
  for (const key of Object.keys(out.records) as (keyof Records)[]) out.records[key] = count(records[key]);
}

/** What was picked on the start screen, if it is still unlocked. */
function readChoices(out: Profile, s: Saved): void {
  if (typeof s.ship === "string" && s.ship in SHIPS && canUseShip(out, s.ship as ShipId)) out.ship = s.ship as ShipId;
  const weapon = START_WEAPONS.find((id) => id === s.weapon);
  if (weapon && canUseWeapon(out, weapon)) out.weapon = weapon;
  if (s.boss === "matriarch" && canUseBoss(out, s.boss)) out.boss = s.boss;
}

/** Opens stages won before they existed: any win gives the second, and one there the third. */
function openStages(out: Profile): void {
  if (out.records.wins > 0 && !out.unlocked.includes("rift")) out.unlocked.push("rift");
  // Only a win on a stage opens a threat level there.
  if (out.threats.rift > 0 && !out.unlocked.includes("foundry")) out.unlocked.push("foundry");
}

/** Saved while there were five threat levels. */
const fromFiveLevels = (s: Saved): boolean => (s.records as Partial<Records> | undefined)?.oldMultiplier === undefined;

/** A win at the old last level opens the next one wherever that level was open. */
function openSixth(out: Profile): void {
  if (threatWon(out) < OLD_MAX_THREAT) return;
  for (const id of STAGE_IDS) if (out.threats[id] >= OLD_MAX_THREAT) out.threats[id] = OLD_MAX_THREAT + 1;
}

function readStages(out: Profile, s: Saved): void {
  const threats = (s.threats ?? {}) as Partial<Profile["threats"]>;
  for (const id of STAGE_IDS) out.threats[id] = Math.floor(count(threats[id], MAX_THREAT));
  // Profiles from before stages: a past win counts for the first stage.
  if (out.records.wins > 0) out.threats.grid = Math.max(out.threats.grid, 1);
  openStages(out);
  if (fromFiveLevels(s)) openSixth(out);
  // Wins from before Mirage count. A stage keeps the level above the one won, so 7 there proves a 6.
  if (threatWon(out) >= MIRAGE_THREAT && !out.unlocked.includes("mirage")) out.unlocked.push("mirage");
  const stage = STAGE_IDS.find((id) => id === s.stage);
  if (stage && canUseStage(out, stage)) out.stage = stage;
  out.threat = Math.floor(count(s.threat, openThreat(out, out.stage)));
}

/** Those of `ids` that a saved list names. */
const known = <T extends string>(ids: readonly T[], saved: unknown): T[] =>
  Array.isArray(saved) ? ids.filter((id) => saved.includes(id)) : [];

function readHistory(out: Profile, s: Saved): void {
  out.achievements = known(ACHIEVEMENT_IDS, s.achievements);
  out.credited = known(out.achievements, s.credited);
  out.weaponWins = known(START_WEAPONS, s.weaponWins);
  out.mastery = parseMastery(s.mastery);
  out.bounties = parseBounties(s.bounties);
  const daily = (s.daily ?? {}) as Partial<Profile["daily"]>;
  if (typeof daily.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(daily.day))
    out.daily = { day: daily.day, score: count(daily.score) };
}

/** Taken off the quickest kill possible, so rounding never costs a real record. */
const RECORD_MARGIN = 1;

/**
 * Forgets a fastest kill the boss's guard no longer allows, so the next win sets a real one.
 * It waits for Short Circuit to be earned, since creditProfile may still pay it from this record.
 */
export function dropImpossibleRecord(p: Profile): Profile {
  const { fastestBoss } = p.records;
  const stale = fastestBoss > 0 && fastestBoss < FASTEST_KILL_SECONDS - RECORD_MARGIN;
  if (!stale || !p.achievements.includes("quick")) return p;
  return { ...p, records: { ...p.records, fastestBoss: 0 } };
}

/** Accepts whatever was saved and keeps only what makes sense. */
export function parseProfile(saved: unknown): Profile {
  const out = emptyProfile();
  if (typeof saved !== "object" || saved === null) return out;
  const s = saved as Saved;
  readProgress(out, s);
  if (fromFiveLevels(s)) out.records.oldMultiplier = out.records.topMultiplier;
  readChoices(out, s);
  readHistory(out, s);
  // After the history: an earned goal can show which levels are open.
  readStages(out, s);
  return dropImpossibleRecord(out);
}

/** The threat level a win is needed at before the rank after `rank` can be bought; 0 for none. */
export function rankGate(id: UpgradeId, rank: number): number {
  const { max, gates = [] } = UPGRADES[id];
  return gates[rank - (max - gates.length)] ?? 0;
}

/** Whether the wins so far allow the rank after `rank`. */
export const rankOpen = (p: Profile, id: UpgradeId, rank: number): boolean => threatWon(p) >= rankGate(id, rank);

export function upgradeCost(id: UpgradeId, rank: number): number {
  return UPGRADES[id].cost * (rank + 1) * (rankGate(id, rank) ? GATED_COST : 1);
}

/** The profile after buying one rank, or null if maxed, still locked or unaffordable. */
export function buy(p: Profile, id: UpgradeId): Profile | null {
  const rank = p.ranks[id];
  const cost = upgradeCost(id, rank);
  if (rank >= UPGRADES[id].max || !rankOpen(p, id, rank) || p.charge < cost) return null;
  return { ...p, charge: p.charge - cost, ranks: { ...p.ranks, [id]: rank + 1 } };
}

/** Sells back the latest rank of one upgrade at the price paid, or null if there is none. */
export function sell(p: Profile, id: UpgradeId): Profile | null {
  const rank = p.ranks[id];
  if (rank <= 0) return null;
  return { ...p, charge: p.charge + upgradeCost(id, rank - 1), ranks: { ...p.ranks, [id]: rank - 1 } };
}

/** Sells everything back at full price. */
export function refund(p: Profile): Profile {
  let charge = p.charge;
  for (const id of UPGRADE_IDS) for (let r = 0; r < p.ranks[id]; r++) charge += upgradeCost(id, r);
  return { ...p, charge, ranks: noRanks() };
}

export function loadoutFor(p: Profile): Loadout {
  return {
    ranks: { ...p.ranks },
    ship: p.ship,
    weapon: p.weapon,
    boss: p.boss,
    lance: p.unlocked.includes("lance"),
    stage: p.stage,
    threat: Math.min(p.threat, openThreat(p, p.stage)),
    mods: openMods(p),
    mastery: { ...p.mastery.ranks },
  };
}

export type RecordKey = "bestScore" | "fastestBoss" | "topMultiplier" | "dailyBest";

export interface RunResult {
  profile: Profile;
  earned: number;
  unlocked: UnlockId[];
  records: RecordKey[];
  achieved: AchievementId[];
  /** The part of `earned` that is a bounty. */
  bounty: number;
}

/** Pays out a finished run. Runs that used debug tools count for nothing. */
export function settleRun(p: Profile, world: World): RunResult {
  if (world.cheated) return { profile: p, earned: 0, unlocked: [], records: [], achieved: [], bounty: 0 };
  const score = runScore(world);
  const { weapon } = world.loadout;
  const firstWith = world.status === "won" && !p.weaponWins.includes(weapon);
  const weaponWins = firstWith ? [...p.weaponWins, weapon] : p.weaponWins;
  const achieved = newlyDone(world, { ...p, weaponWins });
  const bounty = runBounty(p.bounties, world);
  const earned = Math.floor(score / 1000) + rewardFor(achieved) + bounty;
  const unlocked = UNLOCK_IDS.filter((id) => !p.unlocked.includes(id) && UNLOCKS[id].done(world));
  const records = { ...p.records };
  const threats = { ...p.threats };
  const beaten: RecordKey[] = [];
  records.runs++;
  if (score > records.bestScore) {
    records.bestScore = score;
    beaten.push("bestScore");
  }
  if (world.status === "won") {
    records.wins++;
    const kill = world.time - BOSS_SECONDS;
    if (records.fastestBoss === 0 || kill < records.fastestBoss) {
      records.fastestBoss = kill;
      beaten.push("fastestBoss");
    }
    const { stage, threat } = world.loadout;
    // A daily is always level 0, so it opens level 1 like any first win.
    threats[stage] = Math.max(threats[stage], Math.min(threat + 1, MAX_THREAT));
    const multiplier = scoreMultiplier(world.modifiers, threat);
    if (multiplier > records.topMultiplier) {
      records.topMultiplier = multiplier;
      beaten.push("topMultiplier");
    }
  }
  let { daily } = p;
  // A daily carried over from an earlier day must not replace a newer day's best.
  if (world.daily !== null && world.daily >= daily.day && (world.daily > daily.day || score > daily.score)) {
    daily = { day: world.daily, score };
    beaten.push("dailyBest");
  }
  const profile = {
    ...p,
    charge: p.charge + earned,
    unlocked: [...p.unlocked, ...unlocked],
    achievements: [...p.achievements, ...achieved],
    weaponWins,
    daily,
    records,
    threats,
    mastery: creditMastery(p.mastery, world),
    bounties: bounty ? claimBounty(p.bounties, weapon, world.loadout.threat) : p.bounties,
  };
  return { profile, earned, unlocked, records: beaten, achieved, bounty };
}
