import type { MiniBoss } from "./bosses/reaver-state.ts";
import type { EventQueue } from "./events.ts";
import type { SpatialGrid } from "./grid.ts";
import type { Loadout } from "./meta/meta.ts";
import type { ModId } from "./mods/info.ts";
import type { ModState } from "./mods/state.ts";
import type { MythicState } from "./mythics/state.ts";
import type { Pool } from "./pool.ts";
import type { Rng } from "./rng.ts";
import type { Drone } from "./weapons/drone-state.ts";
import type { Hook } from "./weapons/hook-state.ts";
import type { Mine } from "./weapons/mine-state.ts";

export type WeaponId = "arc" | "orbit" | "pulse" | "lance" | "wake" | "mines" | "drones" | "harpoon";
export type PassiveId =
  | "thrusters"
  | "plating"
  | "magnet"
  | "capacitor"
  | "overcharge"
  | "splitter"
  | "targeting"
  | "breaker";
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
  | "impaler";
/** What dealt a hit, for the damage breakdown on the summary. */
export type DamageSource = WeaponId | MythicId | "bomb" | "dash" | "floor" | "trait";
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
  | "stoker";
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
 * chase: moving at the player.
 * windup / lunge / recover: dart lunge. windup is its telegraph, along (dirX, dirY).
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

export interface Enemy extends Body {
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
  /** Mods: hits counted towards a Fracture, the tick Repulsor can push again, and the Echo still to land. */
  modHits: number;
  shoveAt: number;
  echo: number;
  echoAt: number;
  echoFrom: WeaponId | "";
  near: Near;
  dead: boolean;
}

/** For Wisp's near misses: 0 not yet close, 1 close now, 2 spent. */
export type Near = 0 | 1 | 2;

/** What the ship's trait remembers; see traits/traits.ts. Plain data only. */
export interface TraitState {
  /** Wisp: the share of a veil gathered, 1 while it is up. Bastion: the share of a quake built. */
  charge: number;
  /** Spark: the dash moved the ship this tick, and the ids it has zapped on the way. */
  sweeping: boolean;
  zapped: number[];
  /** Wisp: seconds before the boss can be a near miss again. */
  bossRearm: number;
}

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
  /** What a shrine offers, and the owned one it takes for it once the slots are full. */
  mythic: MythicId | null;
  swap: MythicId | null;
  dead: boolean;
}

export interface SiteSchedule {
  /** Tick of the next event, and how many have come and gone. */
  next: number;
  count: number;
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
  level: number;
  xp: number;
  xpToNext: number;
  /** Seconds of post-hit invulnerability left. */
  invuln: number;
  /** Last movement direction, unit length. */
  faceX: number;
  faceY: number;
}

/** Derived from passives. */
export interface Stats {
  moveSpeed: number;
  maxHp: number;
  pickupRadius: number;
  cooldownMul: number;
  damageMul: number;
  /** Chance in [0, 1] that a weapon hit is critical. */
  critChance: number;
  /** What a critical hit multiplies the damage by. */
  critMul: number;
  extraProjectiles: number;
}

export type Rarity = "common" | "uncommon" | "rare" | "epic" | "legendary" | "mythic";

export interface Offer {
  kind: "weapon" | "passive" | "mythic" | "evolution" | "amplify" | "heal" | "mod";
  rarity: Rarity;
  id: EvolutionId | WeaponId | PassiveId | MythicId | ModId | "heal";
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
  /** Which card a locked offer was, while it waits for the next level-up. */
  slot?: number;
}

export type Status = "playing" | "levelup" | "chest" | "won" | "lost";

export interface Input {
  /** Each in [-1, 1]; the sim normalises diagonals. */
  x: number;
  y: number;
  /** True on the one tick a press of the dash key is delivered. */
  dash?: boolean;
}

/** The ship's Space ability. */
export interface DashState {
  /** Seconds until it can be used again. */
  cooldown: number;
  /** Ticks of movement left, and its velocity. */
  ticks: number;
  vx: number;
  vy: number;
  /** A leap came down this tick and its shockwave is due. */
  landed: boolean;
}

/** ring: closes in with one gap. wall: a line sweeping across. rush: a column of darts. */
export type SwarmKind = "ring" | "wall" | "rush";

/** The timed swarm events of a run. */
export interface SwarmState {
  /** Tick of the next warning. */
  next: number;
  /** Events announced or skipped so far. */
  count: number;
  /** Where this run's rotation of kinds starts. */
  first: number;
  /** Tick the announced event arrives; 0 when none is pending. */
  strikeAt: number;
  kind: SwarmKind;
  /** The side it comes from, or where the ring is open. */
  dirX: number;
  dirY: number;
}

/** The Foundry's plates; see floor/plates.ts. */
export interface Floor {
  /** Seconds until each plate discharges, 0 while it is idle, and how long it was charged for. */
  left: number[];
  full: number[];
  /** Seconds until the next circuit starts charging, and which one that is. */
  next: number;
  circuit: number;
}

/** The boss's defences; see guard.ts. */
export interface BossGuard {
  /** World time when this boss arrived. */
  arrived: number;
  /** Damage it will still take in full right now. */
  room: number;
  /** Seconds left of the current shield. */
  shield: number;
  /** How many shields have gone up. */
  gates: number;
  /** A shield just went up, and its reinforcements are due. */
  broke: boolean;
}

/** The part of a run after its win, once the player chose to keep going; see endless.ts. */
export interface EndlessState {
  /** When it began, in seconds into the run. */
  from: number;
  /** The run's points at that moment, all of them paid already. */
  points: number;
  /** Bosses destroyed since. */
  bosses: number;
  /** When the next boss arrives, or the current one did, in seconds into the run. */
  nextBoss: number;
}

export interface World {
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
    chest: Rng;
    swarm: Rng;
    site: Rng;
    mods: Rng;
    mini: Rng;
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
  banished: Set<WeaponId | PassiveId | MythicId | ModId>;
  mythics: MythicId[];
  /** The Phoenix Core went off. It is gone from `mythics` and can't come up again. */
  phoenixSpent: boolean;
  /** The Phoenix Core just went off, and the Mythic that takes its place isn't chosen yet. */
  rebirth: boolean;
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
  /** Locked cards put aside while a Mythic choice is open. */
  held: Offer[];
  pendingLevels: number;
  /** Mod choices owed. */
  pendingMods: number;
  modState: ModState;
  /** The last Amplify given without asking, for the HUD to say so. */
  quiet: { id: WeaponId; bonus: number; tick: number } | null;
  chests: Pool<Chest>;
  /** Chests touched but not yet collected from. */
  pendingChests: number;
  /** The size of each of those, oldest first. */
  chestSizes: number[];
  /** What the open chest holds. */
  reward: Offer[];
  /** When the next elite arrives, in seconds. */
  nextElite: number;
  kills: number;
  eliteKills: number;
  chestsOpened: number;
  /** Health actually removed, per source. */
  damageBy: Partial<Record<DamageSource, number>>;
  boss: Enemy | null;
  miniBoss: MiniBoss;
  guard: BossGuard;
  /** Only the Foundry has one. */
  floor: Floor | null;
  bossSpawned: boolean;
  /** The boss alternates attacks: true when a ring of shots is due. */
  bossNova: boolean;
  spawnBudget: number;
  nextId: number;
  /** Debug only: the player takes no damage. */
  godMode: boolean;
}
