/**
 * What a type does about a hit and about death: the shield, the ward, the lock, the pieces and the blast
 * left behind. Apart from affixes.ts so that combat.ts can use it without a cycle.
 */
import { DT } from "../constants.ts";
import { ruleNow } from "../meta/threat.ts";
import { damageScale } from "../scaling.ts";
import type { Enemy, EnemyKind, World } from "../types.ts";
import { ELITE_GUARD, hasAffix, LOCK, SHIELD, SPLIT, VOLATILE, WARD } from "./affix-info.ts";
import { addEnemy, ENEMY_KINDS, MAX_ENEMY_RADIUS } from "./enemy-core.ts";

/** A marked spot that blows up: what a destroyed volatile elite leaves, and what elites throw. */
export interface EliteBlast {
  /** Whose it is. A save from before elites threw anything has none, and those are all volatile. */
  by?: "volatile" | "splitting";
  /** Where it was thrown from, if it was. */
  from?: { x: number; y: number };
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

/** What an elite in endless lets through of a hit. It refills by the clock, so Stasis doesn't stop it. */
export function eliteHit(world: World, e: Enemy, amount: number): number {
  if (!world.endless || !e.elite) return amount;
  // Its shield is part of what has to last.
  const whole = e.maxHp * (hasAffix(e, "shielded") ? 1 + SHIELD.share : 1);
  const rate = whole / ELITE_GUARD.seconds;
  const room = Math.min(rate * ELITE_GUARD.bank, e.room + rate * (world.tick - e.roomAt) * DT);
  const full = Math.min(amount, room);
  e.room = room - full;
  e.roomAt = world.tick;
  return full + Math.min(amount - full, whole * ELITE_GUARD.glance);
}

/** What comes off a locked elite's health of a hit: down to the floor and no further. */
export const pastLock = (e: Enemy, amount: number): number =>
  e.lock > 0 ? Math.min(amount, Math.max(0, e.hp - e.maxHp * LOCK.floor)) : amount;

/** Takes what it can of a hit on the shield and returns the rest. Any hit keeps the shield from mending. */
export function shieldTakes(e: Enemy, amount: number): number {
  if (!hasAffix(e, "shielded")) return amount;
  e.calm = SHIELD.rest;
  const taken = Math.min(e.shield, amount);
  e.shield -= taken;
  return amount - taken;
}

/** A destroyed volatile elite marks the ground; the blast follows. */
export function leaveBlast(world: World, e: Enemy): void {
  if (!hasAffix(e, "volatile")) return;
  const damage = VOLATILE.damage * damageScale(world.time, world.rules.bossAt) * ruleNow(world, "enemyDamage");
  markBlast(world, { by: "volatile", x: e.x, y: e.y, radius: VOLATILE.radius, damage, t: VOLATILE.fuse });
}

/** Marks the ground. The damage is already scaled. */
export function markBlast(world: World, blast: Omit<EliteBlast, "full">): void {
  world.eliteBlasts.push({ ...blast, full: blast.t });
  world.events.push("fuse", blast.x, blast.y, 0, blast.by);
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
  if (!e.elite || !hasAffix(e, "splitting")) return null;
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
