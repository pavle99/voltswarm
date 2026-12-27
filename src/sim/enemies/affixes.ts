/**
 * What each elite type does. An affix sits on top of any enemy kind: it has its own step and timer, so
 * it never disturbs the kind's own attack. Under Stasis none of this runs, apart from the shield's hits.
 */
import { clampToArena } from "../arena.ts";
import { DT } from "../constants.ts";
import { airborne } from "../dash.ts";
import { hurtPlayer } from "../player.ts";
import type { Enemy, EnemyKind, World } from "../types.ts";
import type { EliteBlast } from "./affix-hits.ts";
import { type Affix, AFFIX_INFO, HUNT, PULL, SHIELD, SPLIT, WARD } from "./affix-info.ts";
import { anchored, moveAlong } from "./enemy-core.ts";

/** Seconds a new elite walks in before its first attack. */
const FIRST_ATTACK = 1;

export function giveAffix(e: Enemy, affix: Affix): void {
  e.affix = affix;
  e.affixT = FIRST_ATTACK;
  if (affix === "shielded") e.shield = e.maxHp * SHIELD.share;
}

function setStep(e: Enemy, step: Enemy["affixStep"], seconds: number): void {
  e.affixStep = step;
  e.affixT = seconds;
}

function mend(e: Enemy): void {
  const full = e.maxHp * SHIELD.share;
  if (e.calm > 0) e.calm -= DT;
  else if (e.shield < full) e.shield = Math.min(full, e.shield + (full * DT) / SHIELD.refill);
}

/** Stands to show its line, then runs down it. True while either has hold of it. */
function hunt(e: Enemy, dx: number, dy: number, dist: number): boolean {
  e.affixT -= DT;
  if (e.affixStep === 0) {
    if (e.affixT > 0 || dist > HUNT.range || e.phase !== "chase") return false;
    e.aimX = dx / dist;
    e.aimY = dy / dist;
    setStep(e, 1, HUNT.windup);
  } else if (e.affixStep === 1) {
    if (e.affixT <= 0) setStep(e, 2, HUNT.charge);
  } else {
    moveAlong(e, e.aimX, e.aimY, HUNT.speed);
    if (e.affixT <= 0) setStep(e, 0, HUNT.pause);
  }
  return true;
}

/** Drags the player towards it in short, announced pulses. It keeps walking meanwhile. */
function pull(world: World, e: Enemy, dx: number, dy: number, dist: number): void {
  e.affixT -= DT;
  if (e.affixStep === 0) {
    if (e.affixT <= 0 && dist < PULL.radius) setStep(e, 1, PULL.windup);
  } else if (e.affixStep === 1) {
    if (e.affixT > 0) return;
    setStep(e, 2, PULL.seconds);
    world.events.push("pull", e.x, e.y, 0, e.kind);
  } else {
    drag(world, e, dx, dy, dist);
    if (e.affixT <= 0) setStep(e, 0, PULL.pause);
  }
}

function drag(world: World, e: Enemy, dx: number, dy: number, dist: number): void {
  const p = world.player;
  // A leap is over the pull.
  if (dist >= PULL.radius || dist <= e.radius + p.radius || airborne(world)) return;
  p.x = clampToArena(p.x - (dx / dist) * PULL.speed * DT, p.radius);
  p.y = clampToArena(p.y - (dy / dist) * PULL.speed * DT, p.radius);
}

/** A splinter flies clear of where its elite fell before it starts to chase. */
function scatter(e: Enemy): boolean {
  if (e.affixStep !== 2) return false;
  e.affixT -= DT;
  moveAlong(e, e.aimX, e.aimY, SPLIT.speed);
  if (e.affixT <= 0) setStep(e, 0, 0);
  return true;
}

/** One enemy's affix for this tick. True if it moved the enemy, in place of the kind's own movement. */
export function updateAffix(world: World, e: Enemy, dx: number, dy: number, dist: number): boolean {
  switch (e.affix) {
    case "shielded":
      mend(e);
      return false;
    case "splitting":
      return scatter(e);
    case "hunter":
      return hunt(e, dx, dy, dist);
    case "pulling":
      pull(world, e, dx, dy, dist);
      return false;
    default:
      return false;
  }
}

/** Something has hold of it: an attack it was showing or carrying out is off. */
export function interruptAffix(e: Enemy): void {
  if (e.affixStep === 0) return;
  setStep(e, 0, e.affix === "hunter" ? HUNT.pause : PULL.pause);
}

/** Whether a warding elite can protect this one. Other typed enemies never, so two types don't stack. */
const wardable = (e: Enemy): boolean => e.affix === null && !anchored(e);

function protect(world: World, warder: Enemy): void {
  const { enemies, grid } = world;
  const n = grid.query(warder.x, warder.y, WARD.radius);
  for (let k = 0; k < n; k++) {
    const e = enemies.items[grid.found[k]];
    if (wardable(e) && (e.x - warder.x) ** 2 + (e.y - warder.y) ** 2 < WARD.radius ** 2) e.ward = WARD.linger;
  }
}

/** Renews the protection around each warding elite. Needs a freshly built grid. */
export function spreadWard(world: World): void {
  const { enemies } = world;
  for (let i = 0; i < enemies.count; i++) {
    const e = enemies.items[i];
    if (e.ward > 0) e.ward -= DT;
  }
  for (let i = 0; i < enemies.count; i++) {
    const e = enemies.items[i];
    if (e.affix === "warding" && !e.dead) protect(world, e);
  }
}

function goOff(world: World, blast: EliteBlast): void {
  const p = world.player;
  world.events.push("burst", blast.x, blast.y, blast.radius, "volatile");
  const reach = blast.radius + p.radius;
  if (!airborne(world) && (p.x - blast.x) ** 2 + (p.y - blast.y) ** 2 < reach * reach)
    hurtPlayer(world, blast.damage, "volatile elite blast");
}

export function updateEliteBlasts(world: World): void {
  if (world.buffs.stasis > 0) return;
  const { eliteBlasts } = world;
  for (let i = eliteBlasts.length - 1; i >= 0; i--) {
    const blast = eliteBlasts[i];
    blast.t -= DT;
    if (blast.t > 0) continue;
    eliteBlasts.splice(i, 1);
    goOff(world, blast);
  }
}

/** The hurt label of an enemy running into the player. */
export function contactSource(e: Enemy): string {
  if (e.affix === "hunter" && e.affixStep === 2) return "hunter elite charge";
  if (e.elite) return `elite ${e.kind} contact`;
  return e.affix ? `splinter ${e.kind} contact` : `${e.kind} contact`;
}

/** Whether a type can go on this kind at this time of a run. */
export const fits = (affix: Affix, kind: EnemyKind, time: number): boolean =>
  time >= AFFIX_INFO[affix].from && !AFFIX_INFO[affix].not.includes(kind);
