/** One-time goals. Each is checked when a run is settled and pays its Charge once. */
import { MYTHIC_SLOTS } from "../constants.ts";
import type { World } from "../types.ts";

export type AchievementId =
  | "static"
  | "clearance"
  | "veteran"
  | "cache"
  | "hunter"
  | "mythmaker"
  | "arsenal"
  | "breaker"
  | "featherweight"
  | "immovable"
  | "uphill"
  | "daily"
  | "ascended";

interface AchievementInfo {
  name: string;
  description: string;
  /** Charge paid the first time. */
  reward: number;
  done(world: World): boolean;
}

const won = (w: World): boolean => w.status === "won";

export const ACHIEVEMENTS: Record<AchievementId, AchievementInfo> = {
  static: {
    name: "Static Cling",
    description: "Destroy 500 enemies in one run.",
    reward: 10,
    done: (w) => w.kills >= 500,
  },
  clearance: {
    name: "Grid Clearance",
    description: "Destroy 5,000 enemies in one run.",
    reward: 50,
    done: (w) => w.kills >= 5000,
  },
  veteran: { name: "High Voltage", description: "Reach level 30.", reward: 30, done: (w) => w.player.level >= 30 },
  cache: { name: "Finders Keepers", description: "Open a cache.", reward: 10, done: (w) => w.chestsOpened >= 1 },
  hunter: { name: "Big Game", description: "Destroy 6 elites in one run.", reward: 40, done: (w) => w.eliteKills >= 6 },
  mythmaker: {
    name: "Mythmaker",
    description: "Fill all three Mythic slots in one run.",
    reward: 25,
    done: (w) => w.mythics.length >= MYTHIC_SLOTS,
  },
  arsenal: {
    name: "Full Rack",
    description: "Have three weapons at level 5.",
    reward: 40,
    done: (w) => w.weapons.filter((weapon) => weapon.level >= 5).length >= 3,
  },
  ascended: {
    name: "Ascension",
    description: "Evolve a weapon.",
    reward: 30,
    done: (w) => w.weapons.some((weapon) => weapon.evolved),
  },
  breaker: { name: "Swarm Breaker", description: "Win a run.", reward: 40, done: won },
  featherweight: {
    name: "Featherweight",
    description: "Win with Wisp.",
    reward: 50,
    done: (w) => won(w) && w.loadout.ship === "wisp",
  },
  immovable: {
    name: "Immovable",
    description: "Win with Bastion.",
    reward: 50,
    done: (w) => won(w) && w.loadout.ship === "bastion",
  },
  uphill: {
    name: "Against the Current",
    description: "Win with three modifiers on.",
    reward: 80,
    done: (w) => won(w) && w.modifiers.length >= 3,
  },
  daily: {
    name: "Clocked In",
    description: "Last 3 minutes in a daily run.",
    reward: 20,
    done: (w) => w.daily !== null && w.time >= 180,
  },
};

export const ACHIEVEMENT_IDS = Object.keys(ACHIEVEMENTS) as AchievementId[];
