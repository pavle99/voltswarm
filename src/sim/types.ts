import type { BossFight } from "./bosses/fight.ts";
import type { MiniBoss } from "./bosses/reaver-state.ts";
import type { DashState, DecoyState } from "./dash.ts";
import type { EliteBlast } from "./enemies/affix-hits.ts";
import type { Affixed } from "./enemies/affix-info.ts";
import type { KinKind, KinPhase } from "./enemies/breeds.ts";
import type { SwarmState } from "./enemies/swarm-state.ts";
import type { EventQueue } from "./events.ts";
import type { Floor } from "./floor/plates.ts";
import type { SpatialGrid } from "./grid.ts";
import type { EndlessState } from "./meta/endless.ts";
import type { Loadout } from "./meta/meta.ts";
import type { ModId } from "./mods/info.ts";
import type { ModState } from "./mods/state.ts";
import type { MythicState } from "./mythics/state.ts";
import type { PassiveState } from "./passives/state.ts";
import type { Pool } from "./pool.ts";
import type { Rng } from "./rng.ts";
import type { SiteSchedule } from "./sites.ts";
import type { Stats } from "./stats.ts";
import type { Terrain } from "./terrain/terrain-state.ts";
import type { Near, TraitState } from "./traits/state.ts";
import type { PickedState } from "./upgrades/auto-pick.ts";
import type { BoonId, BoonState } from "./upgrades/boon-info.ts";
import type { QueueInput, QueueState } from "./upgrades/queue-state.ts";
import type { GivenState } from "./upgrades/quiet.ts";
import type { Drone } from "./weapons/drone-state.ts";
import type { Hook } from "./weapons/hook-state.ts";
import type { Mine } from "./weapons/mine-state.ts";
import type { Rigs } from "./weapons/rigs.ts";

export type WeaponId = "arc" | "orbit" | "pulse" | "lance" | "wake" | "mines" | "drones" | "harpoon";
export type PassiveId =
  | "thrusters"
  | "plating"
  | "magnet"
  | "capacitor"
  | "overcharge"
  | "splitter"
  | "targeting"
  | "breaker"
  | "fortune"
  | "regenerator";
export type MythicId =
  | "chain"
  | "conductor"
  | "phoenix"
  | "twin"
  | "reactor"
  | "volley"
  | "redline"
  | "slipstream"
  | "horizon"
  | "siege"
  | "halo"
  | "entangle";
/** The evolved form of a weapon; see evolutions.ts. */
export type EvolutionId =
  | "stormweb"
  | "thunderhead"
  | "maelstrom"
  | "grinder"
  | "undertow"
  | "nova"
  | "daybreak"
  | "railgun"
  | "livewire"
  | "afterburner"
  | "minefield"
  | "limpet"
  | "hive"
  | "wolfpack"
  | "dragnet"
  | "impaler"
  | "faraday"
  | "boomerang"
  | "aftershock"
  | "prism"
  | "snare"
  | "tripwire"
  | "aegis"
  | "wrecker";
/** What dealt a hit, for the damage breakdown on the summary. */
export type DamageSource = WeaponId | MythicId | "bomb" | "dash" | "decoy" | "floor" | "reactor" | "trait" | "magnet";
export type EnemyKind =
  | "drifter"
  | "dart"
  | "bulwark"
  | "boss"
  | "reaver"
  | "spitter"
  | "cluster"
  | "shard"
  | "herald"
  | "blinker"
  | "burster"
  | "siphon"
  | "dynamo"
  | "pylon"
  | "stoker"
  | KinKind;
/**
 * heal: restores HP. magnet: pulls every gem. surge: double damage for a while.
 * bomb: heavy damage to everything nearby, at once. stasis: enemies and shots freeze for a while.
 */
export type PickupKind = "heal" | "magnet" | "surge" | "bomb" | "stasis";
/** grid: the first arena. rift and foundry: the second and third, each with its own enemies and boss. */
export type StageId = "grid" | "rift" | "foundry";
/** Optional difficulty switches, chosen before a run. */
export type ModifierId = "overclock" | "hardened" | "swarm" | "frenzy" | "fragile" | "famine";

/**
 * chase: moving at the player. windup / lunge / recover: a lunge; windup is its telegraph, along (dirX, dirY).
 * chargeWindup / charge: boss dash. Telegraph along (dirX, dirY).
 * novaWindup: boss is about to fire a ring of shots. Telegraph around the boss.
 * broodWindup / spiralWindup / spiral: the Matriarch's two attacks.
 * aim: a spitter is about to fire along (dirX, dirY).
 * blinkWindup: a blinker is about to teleport to (dirX, dirY), a spot in world units.
 * fuse: a burster is about to explode. pullWindup / pull: a siphon drags the player in.
 * cleaveWindup / cleaveEcho: the Rift boss is about to strike along spokes from (dirX, dirY).
 * collapse: the Rift boss is collapsing circles, the current one at (dirX, dirY).
 * vent: a dynamo is about to let go of a discharge, the first shot along (dirX, dirY).
 * stringing / wire: a pylon's wire to (dirX, dirY), a spot in world units, first shown and then live.
 * stoke: a stoker is about to charge the plate around (dirX, dirY).
 * board: the Foundry boss is discharging the floor as a checkerboard.
 * armsWindup / arms: its live arms, the first shown along (dirX, dirY) and then turning.
 * march: holding a straight course along (dirX, dirY) as part of a swarm event.
 */
export type EnemyPhase =
  | "chase"
  | "windup"
  | "lunge"
  | "recover"
  | "chargeWindup"
  | "charge"
  | "novaWindup"
  | "broodWindup"
  | "spiralWindup"
  | "spiral"
  | "aim"
  | "blinkWindup"
  | "fuse"
  | "pullWindup"
  | "pull"
  | "cleaveWindup"
  | "cleaveEcho"
  | "collapse"
  | "vent"
  | "stringing"
  | "wire"
  | "stoke"
  | "board"
  | "armsWindup"
  | "arms"
  | "march"
  | KinPhase
  | "sawWindup"
  | "saws"
  | "nooseWindup"
  | "noose"
  | "pounceWindup"
  | "pounce"
  | "leaving";

/** x/y are the current tick, px/py the previous one (for render interpolation). */
export interface Body {
  x: number;
  y: number;
  px: number;
  py: number;
}

export interface Enemy extends Body, Affixed {
  id: number;
  kind: EnemyKind;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  xp: number;
  /** Seconds of hit flash left. */
  flash: number;
  phase: EnemyPhase;
  /** Seconds left in the current phase, and that phase's full length. */
  phaseT: number;
  phaseDur: number;
  dirX: number;
  dirY: number;
  /** Time before an orbit blade can hit this enemy again. */
  bladeCd: number;
  /** A bigger, much tougher one that leaves a chest behind. */
  elite: boolean;
  /** Seconds of a herald's speed boost left. */
  haste: number;
  /** Seconds left crawling after a Stormweb strike. */
  slow: number;
  /** The tick Breaker's crack wears off. */
  crackedUntil: number;
  /** The tick until which Salvage counts an elite as hit. */
  salvageUntil: number;
  /** Mods: hits counted towards a Fracture, the tick Repulsor can push again, and the Echo still to land. */
  modHits: number;
  shoveAt: number;
  echo: number;
  echoAt: number;
  echoFrom: WeaponId | "";
  near: Near;
  /** Only a boss has one. */
  fight: BossFight | null;
  dead: boolean;
}

export type Boss = Enemy & { fight: BossFight };

/** shrine: health for a mythic. zone: hold it for a cache. onslaught / calm: the two sides of a split. */
export type SiteKind = "shrine" | "zone" | "onslaught" | "calm";

/** An optional event standing on the map; see sites.ts. */
export interface Site {
  kind: SiteKind;
  x: number;
  y: number;
  radius: number;
  /** Seconds held, of the seconds it takes. */
  progress: number;
  need: number;
  /** Seconds before it fades; does not run while it is being held. */
  life: number;
  /** Seconds left of an onslaught once chosen; 0 otherwise. */
  timer: number;
  /** Fraction of the next pressure spawn. */
  budget: number;
  /** What a shrine offers. */
  mythic: MythicId | null;
  dead: boolean;
}

/** Left by an elite, or earned at a site. Stays until the player touches it. */
export interface Chest extends Body {
  /** How many upgrades are inside, 1 to 3. */
  size: number;
  /** Holds more than an ordinary one. */
  rich: boolean;
  dead: boolean;
}

/** A power-up lying in the arena; collected by touching it (or nearly). */
export interface Pickup extends Body {
  kind: PickupKind;
  /** Seconds before it disappears. */
  life: number;
  dead: boolean;
}

/** Multipliers derived from the chosen modifiers. 1 means unchanged. */
export interface Rules {
  /** Real-time speed of the whole simulation (the sim itself still ticks at DT). */
  timeScale: number;
  enemyHp: number;
  enemySpeed: number;
  enemyDamage: number;
  spawnRate: number;
  playerHp: number;
  pickupRate: number;
  healDrops: boolean;
  /** Multiplies the boss's health, on top of enemyHp. */
  bossHp: number;
  /** Multiplies the time between elites. */
  eliteGap: number;
  /** Elites have two types instead of one. */
  twinElites: boolean;
}

/** Seconds left on timed pickup effects; 0 when inactive. */
export interface Buffs {
  surge: number;
  stasis: number;
}

/** Enemy projectile. */
export interface Shot extends Body {
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  near: Near;
  dead: boolean;
}

export interface Gem extends Body {
  value: number;
  /** What Luck multiplied its XP by when it dropped: 1, 2, 3 or 5. `value` already counts it. */
  multiplier: number;
  /** Set once the gem is flying towards the player. */
  pulled: boolean;
  speed: number;
  dead: boolean;
}

/** An expanding pulse ring from the player's weapon. */
export interface Ring {
  x: number;
  y: number;
  radius: number;
  prevRadius: number;
  maxRadius: number;
  speed: number;
  damage: number;
  id: number;
  /** Enemy ids this ring has already hit. */
  hits: Set<number>;
  /** Undertow rings come back after reaching maxRadius. */
  undertow: boolean;
  returning: boolean;
  dead: boolean;
}

/** One stretch of the Wake's trail, from where the one before it was laid. */
export interface Ember {
  x: number;
  y: number;
  fromX: number;
  fromY: number;
  /** Half the width of the trail here. */
  width: number;
  /** Seconds left, of the `full` it was laid with. */
  life: number;
  full: number;
}

export interface Blade extends Body {
  angle: number;
}

export interface WeaponState {
  id: WeaponId;
  level: number;
  /** Damage multiplier earned from the rarity of each pick. */
  boost: number;
  /** Seconds until it fires next. */
  timer: number;
  evolved?: EvolutionId;
  /** Thunderhead: id of the enemy it is hammering, and how many strikes in a row beyond the first. */
  target?: number;
  ramp?: number;
  /** Daybreak: ticks left in the sweep and where its first beam points. Railgun: ticks left charging and its aim. */
  sweep?: number;
  sweepAngle?: number;
  /** Wake: where the last ember was laid, and which share of the enemies burns next. */
  trailX?: number;
  trailY?: number;
  turn?: number;
  /** The mods it has taken, in the order they came. */
  mods?: ModId[];
}

export interface Player extends Body {
  radius: number;
  hp: number;
  maxHp: number;
  /** Built by repair past full health, and used up by hits before it. */
  shield: number;
  level: number;
  xp: number;
  xpToNext: number;
  /** Seconds of post-hit invulnerability left. */
  invuln: number;
  /** Last movement direction, unit length. */
  faceX: number;
  faceY: number;
}

export type Rarity = "common" | "uncommon" | "rare" | "epic" | "legendary" | "mythic";

export interface Offer {
  kind: "weapon" | "passive" | "mythic" | "evolution" | "amplify" | "heal" | "mod" | "boon" | "extra";
  rarity: Rarity;
  id: EvolutionId | WeaponId | PassiveId | MythicId | ModId | BoonId | "heal";
  /** The weapon a mod goes on. */
  weapon?: WeaponId;
  name: string;
  description: string;
  /** Level the player will have after picking it. */
  level: number;
  maxLevel: number;
  isNew: boolean;
  /** 'new' can still be taken back for its charge; 'held' survived a level-up. */
  locked?: "new" | "held";
  /** How many times over an Amplify card counts, if not once. */
  times?: number;
  /** Which card a locked offer was, while it waits for the next level-up. */
  slot?: number;
}

export type Status = "playing" | "levelup" | "chest" | "won" | "lost";

export interface Input extends QueueInput {
  /** Each in [-1, 1]; the sim normalises diagonals. */
  x: number;
  y: number;
  /** True on the one tick a press of the dash key is delivered. */
  dash?: boolean;
}

export interface World extends GivenState, PickedState, DecoyState {
  seed: string;
  /** The UTC day of a daily run, else null. */
  daily: string | null;
  /** Separate streams, so upgrade choices never shift the spawn sequence. */
  rng: {
    spawn: Rng;
    offer: Rng;
    boss: Rng;
    supply: Rng;
    drop: Rng;
    rarity: Rng;
    crit: Rng;
    mythic: Rng;
    elite: Rng;
    affix: Rng;
    chest: Rng;
    swarm: Rng;
    site: Rng;
    mods: Rng;
    mini: Rng;
    boons: Rng;
    picks: Rng;
    gem: Rng;
  };
  swarm: SwarmState;
  sites: Pool<Site>;
  siteSchedule: SiteSchedule;
  modifiers: readonly ModifierId[];
  rules: Rules;
  loadout: Loadout;
  /** Level-up rerolls, banishes and locks left this run. */
  rerolls: number;
  banishes: number;
  locks: number;
  banished: Set<WeaponId | PassiveId | MythicId | ModId | BoonId>;
  /** By slot, the shrine's last. A slot that is null or past the end is empty. */
  mythics: (MythicId | null)[];
  /** The Phoenix Core went off. It is gone from `mythics` and can't come up again. */
  phoenixSpent: boolean;
  /** The Phoenix Core just went off, and the Mythic that takes its place isn't chosen yet. */
  rebirth: boolean;
  /** The slot the Phoenix Core left, which its successor goes into. */
  rebirthSlot: number | null;
  mythicState: MythicState;
  /** Explosions and arcs waiting for the end of the tick. */
  blasts: { x: number; y: number; radius: number; damage: number; source: DamageSource }[];
  sparks: { x: number; y: number; damage: number; from: number }[];
  /** A debug tool was used, so the run earns nothing. */
  cheated: boolean;
  pickups: Pool<Pickup>;
  buffs: Buffs;
  tick: number;
  /** Seconds survived. */
  time: number;
  status: Status;
  /** Null until a won run goes on. */
  endless: EndlessState | null;
  player: Player;
  dash: DashState;
  trait: TraitState;
  passiveState: PassiveState;
  stats: Stats;
  weapons: WeaponState[];
  passives: Partial<Record<PassiveId, number>>;
  /** Summed rarity multipliers per passive: a common level counts 1. */
  power: Partial<Record<PassiveId, number>>;
  /** The rarity each level was taken at, by level - 1. A starting level has none. */
  history: Partial<Record<WeaponId | PassiveId, Rarity[]>>;
  enemies: Pool<Enemy>;
  shots: Pool<Shot>;
  gems: Pool<Gem>;
  rings: Pool<Ring>;
  /** Orbit weapon blades; count is 0 until the weapon is owned. */
  blades: Pool<Blade>;
  /** The Wake weapon's trail. */
  embers: Pool<Ember>;
  mines: Pool<Mine>;
  drones: Pool<Drone>;
  /** Harpoons in flight or holding an enemy. */
  hooks: Pool<Hook>;
  grid: SpatialGrid;
  events: EventQueue;
  offers: Offer[];
  /** Locked cards put aside while a choice of Mythics, mods or endless upgrades is open. */
  held: Offer[];
  pendingLevels: number;
  /** Mod choices owed. */
  pendingMods: number;
  /** Weapons owed one of those for having just evolved, which mastery gives. */
  readyMods: WeaponId[];
  queue: QueueState;
  /** What weapon forms and signature mods have in flight. */
  rigs: Rigs;
  modState: ModState;
  /** The endless upgrades. */
  boons: BoonState;
  chests: Pool<Chest>;
  /** Chests touched but not yet collected from. */
  pendingChests: number;
  /** The size of each of those, oldest first. */
  chestSizes: number[];
  /** What the open chest holds. */
  reward: Offer[];
  /** When the next elite arrives, in seconds. */
  nextElite: number;
  /** Where volatile elites fell, until each goes off. */
  eliteBlasts: EliteBlast[];
  kills: number;
  eliteKills: number;
  chestsOpened: number;
  /** Health actually removed, per source. */
  damageBy: Partial<Record<DamageSource, number>>;
  /** The living bosses; see bosses/fight.ts. */
  bosses: Boss[];
  miniBoss: MiniBoss;
  /** Only the Foundry has one. */
  floor: Floor | null;
  terrain: Terrain;
  bossSpawned: boolean;
  spawnBudget: number;
  nextId: number;
  hits: import("./last-hits.ts").Hit[];
  /** Debug only: the player takes no damage. */
  godMode: boolean;
}
