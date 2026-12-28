/** One-time goals. Each is checked when a run, or its endless part, is settled and pays its Charge once. */
import { BOSS_SECONDS, MYTHIC_SLOTS } from "../constants.ts";
import { SHARED_MOD_IDS, type ModId } from "../mods/info.ts";
import type { StageId, World } from "../types.ts";
import type { Profile } from "./meta.ts";
import { MODIFIER_IDS, MODIFIERS, scoreMultiplier } from "./modifiers.ts";
import { START_WEAPONS } from "./start-weapons.ts";
import { MAX_THREAT } from "./threat.ts";

export type AchievementId =
  | "static"
  | "clearance"
  | "veteran"
  | "cache"
  | "hunter"
  | "mythmaker"
  | "arsenal"
  | "ascended"
  | "daily"
  | "breaker"
  | "featherweight"
  | "immovable"
  | "uphill"
  | "sidearm"
  | "armory"
  | "rift"
  | "foundry"
  | "threat1"
  | "threat3"
  | "threat5"
  | "overtime"
  | "encore"
  | "stock"
  | "quick"
  | "raw"
  | "phoenix";

export const ACHIEVEMENT_GROUPS = {
  run: "In a run",
  win: "Winning",
  climb: "Stages and threat",
  endless: "Endless",
  style: "Another way to win",
};
export type AchievementGroup = keyof typeof ACHIEVEMENT_GROUPS;

/** How far along a goal is, as much as the profile knows. */
export interface Progress {
  value: number;
  goal: number;
  /** fight: seconds again, but fewer is better. */
  unit: "seconds" | "fight" | "threat" | "weapons";
}

interface AchievementInfo {
  name: string;
  description: string;
  group: AchievementGroup;
  /** Charge paid the first time. */
  reward: number;
  /** Checked when the endless part of a run ends, instead of when a run is settled. */
  endless?: true;
  /** `profile` already counts what this run adds to it. */
  done(world: World, profile: Profile): boolean;
  /** Whether a saved profile alone shows it was reached, perhaps before the goal existed. */
  proven?(profile: Profile): boolean;
  progress?(profile: Profile): Progress | null;
  /** The weapon mod that earning it adds to what later runs may offer. */
  opens?: ModId;
}

/** Seconds past the win that Overtime asks for, and the bosses Encore does. */
const OVERTIME_SECONDS = 480;
const ENCORE_BOSSES = 3;
/** Seconds from the boss arriving that Short Circuit allows. */
const QUICK_SECONDS = 25;
/** The floating point noise a multiplier may carry. */
const EPSILON = 1e-9;

const won = (w: World): boolean => w.status === "won";
const wonOn = (w: World, stage: StageId): boolean => won(w) && w.loadout.stage === stage;

/**
 * The highest threat level a profile shows a win at. A stage opens the level above the one won, up to the
 * last, so a win at the last shows only in its goal or in a multiplier no modifiers alone can reach.
 */
export function threatWon({ achievements, threats, records }: Profile): number {
  if (achievements.includes("threat5")) return MAX_THREAT;
  const opened = Math.max(...Object.values(threats)) - 1;
  // What threat adds per level, and the most there is without any.
  const step = scoreMultiplier([], 1) - 1;
  const beyond = records.topMultiplier - scoreMultiplier(MODIFIER_IDS);
  return Math.max(0, opened, Math.min(MAX_THREAT, Math.ceil(beyond / step - EPSILON)));
}

/** Whether the top multiplier is out of reach of two modifiers, however high the threat level. */
function wonWithThree({ records }: Profile): boolean {
  const two = MODIFIER_IDS.toSorted((a, b) => MODIFIERS[b].bonus - MODIFIERS[a].bonus).slice(0, 2);
  return records.topMultiplier > scoreMultiplier(two, MAX_THREAT) + EPSILON;
}

/** A win at this level or higher. */
function threatGoal(level: number, name: string, reward: number, opens?: ModId): AchievementInfo {
  return {
    name,
    description: level === MAX_THREAT ? `Win at Threat ${level}.` : `Win at Threat ${level} or higher.`,
    group: "climb",
    reward,
    opens,
    done: (w) => won(w) && w.loadout.threat >= level,
    proven: (p) => threatWon(p) >= level,
    // Below the second level there is nothing between none and done.
    ...(level > 1 ? { progress: (p) => ({ value: threatWon(p), goal: level, unit: "threat" }) } : {}),
  };
}

/** In the order the screen lists them, group by group. */
export const ACHIEVEMENTS: Record<AchievementId, AchievementInfo> = {
  static: {
    name: "Static Cling",
    description: "Destroy 500 enemies in one run.",
    group: "run",
    reward: 10,
    done: (w) => w.kills >= 500,
    // Bastion takes 3,000 in one.
    proven: (p) => p.unlocked.includes("bastion"),
  },
  clearance: {
    name: "Grid Clearance",
    description: "Destroy 5,000 enemies in one run.",
    group: "run",
    reward: 50,
    done: (w) => w.kills >= 5000,
  },
  veteran: {
    name: "High Voltage",
    description: "Reach level 30.",
    group: "run",
    reward: 30,
    done: (w) => w.player.level >= 30,
  },
  cache: {
    name: "Finders Keepers",
    description: "Open a cache.",
    group: "run",
    reward: 10,
    done: (w) => w.chestsOpened >= 1,
  },
  hunter: {
    name: "Big Game",
    description: "Destroy 6 elites in one run.",
    group: "run",
    reward: 40,
    done: (w) => w.eliteKills >= 6,
  },
  mythmaker: {
    name: "Mythmaker",
    description: "Fill all three Mythic slots in one run.",
    group: "run",
    reward: 25,
    done: (w) => w.mythics.length >= MYTHIC_SLOTS,
  },
  arsenal: {
    name: "Full Rack",
    description: "Have three weapons at level 5.",
    group: "run",
    reward: 40,
    done: (w) => w.weapons.filter((weapon) => weapon.level >= 5).length >= 3,
  },
  ascended: {
    name: "Ascension",
    description: "Evolve a weapon.",
    group: "run",
    reward: 30,
    done: (w) => w.weapons.some((weapon) => weapon.evolved),
  },
  daily: {
    name: "Clocked In",
    description: "Last 3 minutes in a daily run.",
    group: "run",
    reward: 20,
    done: (w) => w.daily !== null && w.time >= 180,
  },
  breaker: {
    name: "Swarm Breaker",
    description: "Win a run.",
    group: "win",
    reward: 40,
    done: won,
    proven: (p) => p.records.wins > 0,
  },
  featherweight: {
    name: "Featherweight",
    description: "Win with Wisp.",
    group: "win",
    reward: 50,
    done: (w) => won(w) && w.loadout.ship === "wisp",
  },
  immovable: {
    name: "Immovable",
    description: "Win with Bastion.",
    group: "win",
    reward: 50,
    done: (w) => won(w) && w.loadout.ship === "bastion",
  },
  uphill: {
    name: "Against the Current",
    description: "Win with three modifiers on.",
    group: "win",
    reward: 80,
    done: (w) => won(w) && w.modifiers.length >= 3,
    proven: wonWithThree,
  },
  sidearm: {
    name: "Second Nature",
    description: "Win a run that started with a weapon other than Arc.",
    group: "win",
    reward: 30,
    done: (w) => won(w) && w.loadout.weapon !== "arc",
  },
  armory: {
    name: "Whole Armory",
    description: "Win with each of the eight starting weapons.",
    group: "win",
    reward: 100,
    done: (w, p) => won(w) && START_WEAPONS.every((id) => p.weaponWins.includes(id)),
    progress: (p) => ({ value: p.weaponWins.length, goal: START_WEAPONS.length, unit: "weapons" }),
  },
  rift: {
    name: "Across the Rift",
    description: "Win on The Rift.",
    group: "climb",
    reward: 50,
    opens: "fracture",
    done: (w) => wonOn(w, "rift"),
    // Only that win opens The Foundry.
    proven: (p) => p.threats.rift > 0 || p.unlocked.includes("foundry"),
  },
  foundry: {
    name: "Cold Shutdown",
    description: "Win on The Foundry.",
    group: "climb",
    reward: 70,
    opens: "chill",
    done: (w) => wonOn(w, "foundry"),
    proven: (p) => p.threats.foundry > 0,
  },
  threat1: threatGoal(1, "Turned Up", 30),
  threat3: threatGoal(3, "High Tension", 60, "overload"),
  threat5: threatGoal(MAX_THREAT, "Total Overrun", 100),
  overtime: {
    name: "Overtime",
    description: `Survive ${OVERTIME_SECONDS / 60} minutes in endless.`,
    group: "endless",
    reward: 70,
    endless: true,
    done: (w) => w.endless !== null && w.time - w.endless.from >= OVERTIME_SECONDS,
    proven: (p) => p.records.longestEndless >= OVERTIME_SECONDS,
    progress: (p) => ({ value: p.records.longestEndless, goal: OVERTIME_SECONDS, unit: "seconds" }),
  },
  encore: {
    name: "Encore",
    description: `Destroy ${ENCORE_BOSSES} bosses in one endless run.`,
    group: "endless",
    reward: 50,
    opens: "echo",
    endless: true,
    done: (w) => w.endless !== null && w.endless.bosses >= ENCORE_BOSSES,
  },
  stock: {
    name: "Factory Settings",
    description: "Win with no Workshop upgrades.",
    group: "style",
    reward: 60,
    done: (w) => won(w) && Object.values(w.loadout.ranks).every((rank) => rank === 0),
  },
  quick: {
    name: "Short Circuit",
    description: `Destroy the boss within ${QUICK_SECONDS} seconds of its arrival.`,
    group: "style",
    reward: 50,
    done: (w) => won(w) && w.time - BOSS_SECONDS <= QUICK_SECONDS,
    proven: ({ records }) => records.fastestBoss > 0 && records.fastestBoss <= QUICK_SECONDS,
    progress: ({ records }) =>
      records.fastestBoss ? { value: records.fastestBoss, goal: QUICK_SECONDS, unit: "fight" } : null,
  },
  raw: {
    name: "Unrefined",
    description: "Win without evolving a weapon.",
    group: "style",
    reward: 50,
    done: (w) => won(w) && w.weapons.every((weapon) => !weapon.evolved),
  },
  phoenix: {
    name: "Never Rose",
    description: "Win holding a Phoenix Core that never went off.",
    group: "style",
    reward: 30,
    // One that went off is gone from the list and never comes back.
    done: (w) => won(w) && w.mythics.includes("phoenix"),
  },
};

export const ACHIEVEMENT_IDS = Object.keys(ACHIEVEMENTS) as AchievementId[];

/** The goals this settlement earns: the endless ones when it is an endless part, else the rest. */
export function newlyDone(world: World, profile: Profile): AchievementId[] {
  return ACHIEVEMENT_IDS.filter((id) => {
    const info = ACHIEVEMENTS[id];
    const { endless = false } = info;
    return !profile.achievements.includes(id) && endless === (world.endless !== null) && info.done(world, profile);
  });
}

export const rewardFor = (ids: readonly AchievementId[]): number =>
  ids.reduce((sum, id) => sum + ACHIEVEMENTS[id].reward, 0);

/** The mods a run may offer: all but those whose goal is still to be reached. */
export function openMods(profile: Profile): ModId[] {
  const closed = ACHIEVEMENT_IDS.filter((id) => !profile.achievements.includes(id)).map((id) => ACHIEVEMENTS[id].opens);
  return SHARED_MOD_IDS.filter((mod) => !closed.includes(mod));
}
