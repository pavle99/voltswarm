import type { EventQueue } from './events.ts';
import type { SpatialGrid } from './grid.ts';
import type { Pool } from './pool.ts';
import type { Rng } from './rng.ts';

export type WeaponId = 'arc' | 'orbit' | 'pulse';
export type PassiveId = 'thrusters' | 'plating' | 'magnet' | 'capacitor' | 'overcharge' | 'splitter';
export type EnemyKind = 'drifter' | 'dart' | 'bulwark' | 'boss';

/**
 * chase: moving at the player.
 * windup / lunge / recover: dart lunge. windup is its telegraph, along (dirX, dirY).
 * chargeWindup / charge: boss dash. Telegraph along (dirX, dirY).
 * novaWindup: boss is about to fire a ring of shots. Telegraph around the boss.
 */
export type EnemyPhase = 'chase' | 'windup' | 'lunge' | 'recover' | 'chargeWindup' | 'charge' | 'novaWindup';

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
  /** Id of the last pulse ring that hit this enemy. */
  ringHit: number;
  dead: boolean;
}

/** Enemy projectile. */
export interface Shot extends Body {
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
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
  dead: boolean;
}

export interface Blade extends Body {
  angle: number;
}

export interface WeaponState {
  id: WeaponId;
  level: number;
  /** Seconds until it fires next. */
  timer: number;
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
  extraProjectiles: number;
}

export interface Offer {
  kind: 'weapon' | 'passive' | 'heal';
  id: WeaponId | PassiveId | 'heal';
  name: string;
  description: string;
  /** Level the player will have after picking it. */
  level: number;
  maxLevel: number;
  isNew: boolean;
}

export type Status = 'playing' | 'levelup' | 'won' | 'lost';

export interface Input {
  /** Each in [-1, 1]; the sim normalises diagonals. */
  x: number;
  y: number;
}

export interface World {
  seed: string;
  /** Separate streams, so upgrade choices never shift the spawn sequence. */
  rng: { spawn: Rng; offer: Rng; boss: Rng };
  tick: number;
  /** Seconds survived. */
  time: number;
  status: Status;
  player: Player;
  stats: Stats;
  weapons: WeaponState[];
  passives: Partial<Record<PassiveId, number>>;
  enemies: Pool<Enemy>;
  shots: Pool<Shot>;
  gems: Pool<Gem>;
  rings: Pool<Ring>;
  /** Orbit weapon blades; count is 0 until the weapon is owned. */
  blades: Pool<Blade>;
  grid: SpatialGrid;
  events: EventQueue;
  offers: Offer[];
  pendingLevels: number;
  kills: number;
  boss: Enemy | null;
  bossSpawned: boolean;
  /** The boss alternates attacks: true when a ring of shots is due. */
  bossNova: boolean;
  spawnBudget: number;
  nextId: number;
  /** Debug only: the player takes no damage. */
  godMode: boolean;
}
