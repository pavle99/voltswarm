/** Creating, placing and moving a single enemy. Kept apart so any behaviour module can use it. */
import { clampToArena } from "../arena.ts";
import { DT } from "../constants.ts";
import { endlessOverrun } from "../endless.ts";
import { ruleNow } from "../meta/threat.ts";
import { damageScale, speedScale } from "../scaling.ts";
import { pushOut } from "../terrain/cover.ts";
import type { Enemy, EnemyKind, World } from "../types.ts";
import { NO_AFFIX } from "./affix-info.ts";
import { onStage } from "./breeds.ts";

interface KindInfo {
  radius: number;
  hp: number;
  speed: number;
  damage: number;
  xp: number;
}

export const ENEMY_KINDS: Record<EnemyKind, KindInfo> = {
  drifter: { radius: 13, hp: 14, speed: 75, damage: 8, xp: 1 },
  dart: { radius: 11, hp: 9, speed: 115, damage: 12, xp: 2 },
  bulwark: { radius: 26, hp: 90, speed: 46, damage: 18, xp: 6 },
  boss: { radius: 70, hp: 15000, speed: 65, damage: 28, xp: 0 },
  spitter: { radius: 15, hp: 26, speed: 70, damage: 8, xp: 3 },
  cluster: { radius: 20, hp: 34, speed: 58, damage: 10, xp: 3 },
  shard: { radius: 9, hp: 6, speed: 95, damage: 5, xp: 1 },
  herald: { radius: 17, hp: 48, speed: 68, damage: 8, xp: 5 },
  blinker: { radius: 13, hp: 20, speed: 62, damage: 10, xp: 3 },
  burster: { radius: 16, hp: 30, speed: 88, damage: 14, xp: 3 },
  siphon: { radius: 20, hp: 70, speed: 52, damage: 10, xp: 6 },
  dynamo: { radius: 17, hp: 38, speed: 72, damage: 10, xp: 3 },
  pylon: { radius: 15, hp: 34, speed: 66, damage: 10, xp: 4 },
  reaver: { radius: 40, hp: 2300, speed: 92, damage: 15, xp: 0 },
  stoker: { radius: 18, hp: 60, speed: 56, damage: 10, xp: 6 },
  // The Rift's and the Foundry's versions of the first three (breeds.ts).
  writher: { radius: 13, hp: 14, speed: 76, damage: 8, xp: 1 },
  skitter: { radius: 11, hp: 9, speed: 115, damage: 12, xp: 2 },
  burrower: { radius: 26, hp: 90, speed: 42, damage: 18, xp: 6 },
  roller: { radius: 13, hp: 14, speed: 70, damage: 8, xp: 1 },
  piston: { radius: 11, hp: 9, speed: 115, damage: 10, xp: 2 },
  anvil: { radius: 26, hp: 64, speed: 46, damage: 18, xp: 6 },
};

/** Elites: size and damage are multiples of the kind's, health has a floor so small kinds are tough too. */
const ELITE_SIZE = 1.7;
const ELITE_MIN_RADIUS = 24;
const ELITE_HP = 7;
const ELITE_MIN_HP = 350;
const ELITE_DAMAGE = 1.6;
const ELITE_SPEED = 1.3;
const ELITE_XP = 10;

/** Largest non-boss radius (an elite's), used to size neighbour queries. */
export const MAX_ENEMY_RADIUS = 42;

/** A spawn offset along one axis, flipped to the other side of `from` if it would land past `limit`. */
export function mirrorInside(from: number, offset: number, limit: number): number {
  return Math.abs(from + offset) > limit ? -offset : offset;
}

export function addEnemy(world: World, asked: EnemyKind, x: number, y: number, hpScale = 1): Enemy | null {
  const e = world.enemies.acquire();
  if (!e) return null;
  const kind = onStage(asked, world.loadout.stage);
  const info = ENEMY_KINDS[kind];
  e.id = world.nextId++;
  e.kind = kind;
  e.x = e.px = clampToArena(x, info.radius);
  e.y = e.py = clampToArena(y, info.radius);
  e.radius = info.radius;
  const boss = kind === "boss";
  // Nothing but a boss or the Reaver arrives inside cover.
  if (!anchored(e)) {
    pushOut(world.terrain, e, e.radius);
    e.px = e.x;
    e.py = e.y;
  }
  const { rules } = world;
  // The boss fight has a time limit, so it gets only half the flat extra health and none of a threat level's late part.
  e.hp = e.maxHp =
    info.hp * hpScale * (boss ? 1 + (rules.enemyHp - 1) / 2 : ruleNow(world, "enemyHp") * endlessOverrun(world));
  e.speed = info.speed * (boss ? 1 : speedScale(world.time, world.rules.bossAt) * ruleNow(world, "enemySpeed"));
  e.damage = info.damage * (boss ? 1 : damageScale(world.time, world.rules.bossAt)) * ruleNow(world, "enemyDamage");
  e.xp = info.xp;
  e.flash = 0;
  e.phase = "chase";
  // Darts wait a little before their first lunge.
  e.phaseT = 1;
  e.phaseDur = 1;
  e.dirX = 1;
  e.dirY = 0;
  if (kind === "anvil") facePlayer(world, e);
  e.bladeCd = 0;
  e.elite = false;
  e.haste = 0;
  e.slow = 0;
  e.crackedUntil = 0;
  e.modHits = 0;
  e.salvageUntil = 0;
  e.shoveAt = 0;
  e.echo = 0;
  e.echoAt = 0;
  e.echoFrom = "";
  e.near = 0;
  e.fight = null;
  e.dead = false;
  e.coat = rules.shielded && !anchored(e);
  Object.assign(e, NO_AFFIX);
  return e;
}

/** An anvil arrives with its plate towards the player. */
function facePlayer(world: World, e: Enemy): void {
  const dx = world.player.x - e.x;
  const dy = world.player.y - e.y;
  const d = Math.hypot(dx, dy);
  if (d === 0) return;
  e.dirX = dx / d;
  e.dirY = dy / d;
}

/** Turns a freshly added regular enemy, of any kind, into an elite. */
export function makeElite(e: Enemy): void {
  const info = ENEMY_KINDS[e.kind];
  // addEnemy has already scaled hp for time and rules; keep that factor.
  const scale = e.maxHp / info.hp;
  e.elite = true;
  e.radius = Math.min(MAX_ENEMY_RADIUS, Math.max(ELITE_MIN_RADIUS, info.radius * ELITE_SIZE));
  e.x = e.px = clampToArena(e.x, e.radius);
  e.y = e.py = clampToArena(e.y, e.radius);
  e.hp = e.maxHp = Math.max(ELITE_MIN_HP, info.hp * ELITE_HP) * scale;
  e.damage *= ELITE_DAMAGE;
  e.speed *= ELITE_SPEED;
  e.xp = info.xp + ELITE_XP;
}

/** Bosses and the mini-boss: nothing shoves, drags, stuns or hastens them. */
export const anchored = (e: Enemy): boolean => e.kind === "boss" || e.kind === "reaver";

export function setPhase(e: Enemy, phase: Enemy["phase"], seconds: number): void {
  e.phase = phase;
  e.phaseT = e.phaseDur = seconds;
}

export function moveAlong(e: Enemy, nx: number, ny: number, speed: number): void {
  e.x = clampToArena(e.x + nx * speed * DT, e.radius);
  e.y = clampToArena(e.y + ny * speed * DT, e.radius);
}

export function touches(e: Enemy, x: number, y: number, radius: number): boolean {
  const dx = e.x - x;
  const dy = e.y - y;
  const min = e.radius + radius;
  return dx * dx + dy * dy < min * min;
}
