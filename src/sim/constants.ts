export const DT = 1 / 60;
/** Half size of the square arena. World origin is its centre. */
export const ARENA_HALF = 1600;
/** World units visible vertically. Width follows the window aspect ratio. */
export const VIEW_HEIGHT = 900;
export const RUN_SECONDS = 600;
export const BOSS_SECONDS = 540;
export const MAX_ENEMIES = 2500;
/** Share of max HP that Scarred takes with every hit that costs health, and the most it takes in all. */
export const SCAR_STEP = 0.02;
export const SCAR_MOST = 0.5;
export const MAX_SHOTS = 600;
export const MAX_GEMS = 1500;
export const MAX_RINGS = 32;
export const MAX_EVENTS = 1024;
export const MAX_BLADES = 12;
/** Enough for the longest trail at any speed a run can reach. */
export const MAX_EMBERS = 220;
/** How many different weapons and passives a run can own. */
export const WEAPON_SLOTS = 3;
export const PASSIVE_SLOTS = 5;
/** And how many Mythics: one for each of the levels that bring one, then one only a shrine can fill. */
export const MYTHIC_SLOTS = 4;
export const SHRINE_SLOT = MYTHIC_SLOTS - 1;
export const MAX_PICKUPS = 16;
/** Seconds a pickup stays on the ground. */
export const PICKUP_LIFE = 30;
export const SURGE_SECONDS = 10;
export const STASIS_SECONDS = 5;
/** Radius of the bomb pickup's blast. */
export const BOMB_RADIUS = 900;
/** When the first elite arrives, and the range of the gap between elites, in seconds. */
export const FIRST_ELITE = 65;
export const ELITE_GAP_MIN = 60;
export const ELITE_GAP_MAX = 75;
export const MAX_CHESTS = 16;
export const MAX_SITES = 4;
/** A chain explosion does this share of the dead enemy's max HP. */
export const CHAIN_SHARE = 0.18;
export const CHAIN_RADIUS = 75;
/** A conducted arc does this share of the hit's base damage. */
export const SPARK_SHARE = 0.5;
