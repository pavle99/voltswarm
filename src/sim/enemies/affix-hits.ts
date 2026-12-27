/**
 * What a type does about a hit and about death: the shield, the ward, the pieces and the blast left
 * behind. Apart from affixes.ts so that combat.ts can use it without a cycle.
 */
import { ruleNow } from "../meta/threat.ts";
import { damageScale } from "../scaling.ts";
import type { Enemy, EnemyKind, World } from "../types.ts";
import { SHIELD, SPLIT, VOLATILE, WARD } from "./affix-info.ts";
import { addEnemy, ENEMY_KINDS, MAX_ENEMY_RADIUS } from "./enemy-core.ts";

/** A blast a destroyed volatile elite leaves behind. */
export interface EliteBlast {
  x: number;
  y: number;
  radius: number;
  damage: number;
  /** Seconds left, of the `full` warning. */
  t: number;
  full: number;
}

/** The share of a hit that gets through to a protected enemy. */
export const wardShare = (e: Enemy): number => (e.ward > 0 ? WARD.taken : 1);

/** Takes what it can of a hit on the shield and returns the rest. Any hit keeps the shield from mending. */
export function shieldTakes(e: Enemy, amount: number): number {
  if (e.affix !== "shielded") return amount;
  e.calm = SHIELD.rest;
  const taken = Math.min(e.shield, amount);
  e.shield -= taken;
  return amount - taken;
}

/** A destroyed volatile elite marks the ground; the blast follows. */
export function leaveBlast(world: World, e: Enemy): void {
  if (e.affix !== "volatile") return;
  const damage = VOLATILE.damage * damageScale(world.time) * ruleNow(world, "enemyDamage");
  world.eliteBlasts.push({ x: e.x, y: e.y, radius: VOLATILE.radius, damage, t: VOLATILE.fuse, full: VOLATILE.fuse });
  world.events.push("fuse", e.x, e.y, 0, e.kind);
}

/** What is left to know about a splitting elite once its slot in the pool is free. */
export interface Split {
  kind: EnemyKind;
  x: number;
  y: number;
  maxHp: number;
  damage: number;
}

/** Null unless this dead enemy breaks apart. Its pieces don't break again. */
export function splitOf(e: Enemy): Split | null {
  if (!e.elite || e.affix !== "splitting") return null;
  const { kind, x, y, maxHp, damage } = e;
  return { kind, x, y, maxHp, damage };
}

export function splitElite(world: World, from: Split): void {
  const info = ENEMY_KINDS[from.kind];
  for (let i = 0; i < SPLIT.count; i++) {
    const a = (i / SPLIT.count) * Math.PI * 2 + from.x;
    const e = addEnemy(world, from.kind, from.x, from.y);
    if (!e) return;
    e.affix = "splitting";
    e.radius = Math.min(MAX_ENEMY_RADIUS, info.radius * SPLIT.size);
    e.hp = e.maxHp = from.maxHp * SPLIT.hp;
    e.damage = from.damage * SPLIT.damage;
    e.xp = info.xp + SPLIT.xp;
    e.aimX = Math.cos(a);
    e.aimY = Math.sin(a);
    // Flying clear; affixes.ts moves it.
    e.affixStep = 2;
    e.affixT = SPLIT.seconds;
  }
}
