/**
 * What each elite type does besides its attack (affix-attacks.ts). An affix sits on top of any enemy
 * kind: it has its own step and timer, so it never disturbs the kind's own attack. Under Stasis none of
 * this runs, apart from the shield's hits.
 */
import { DT } from "../constants.ts";
import { airborne } from "../dash.ts";
import { hurtPlayer } from "../player.ts";
import type { Enemy, EnemyKind, World } from "../types.ts";
import { keepLock, setStep, updateAttack, wardable } from "./affix-attacks.ts";
import type { EliteBlast } from "./affix-hits.ts";
import { type Affix, AFFIX_INFO, attacking, hasAffix, HUNT, PULL, SHIELD, SPLIT, WARD } from "./affix-info.ts";
import { moveAlong } from "./enemy-core.ts";

/** Seconds a new elite walks in before its first attack. */
const FIRST_ATTACK = 1;

export function giveAffix(e: Enemy, affix: Affix, affix2: Affix | null = null): void {
  e.affix = affix;
  e.affix2 = affix2;
  e.affixT = FIRST_ATTACK;
  e.incoming = true;
  if (hasAffix(e, "shielded")) e.shield = e.maxHp * SHIELD.share;
}

function mend(e: Enemy): void {
  const full = e.maxHp * SHIELD.share;
  if (e.calm > 0) e.calm -= DT;
  else if (e.shield < full) e.shield = Math.min(full, e.shield + (full * DT) / SHIELD.refill);
}

/** A splinter flies clear of where its elite fell before it starts to chase. */
function scatter(e: Enemy): boolean {
  if (e.affixStep !== 2) return false;
  e.affixT -= DT;
  moveAlong(e, e.aimX, e.aimY, SPLIT.speed);
  if (e.affixT <= 0) setStep(e, 0, 0);
  return true;
}

/** One enemy's types for this tick. True if it moved or held the enemy, in place of the kind's own movement. */
export function updateAffix(world: World, e: Enemy, dx: number, dy: number, dist: number): boolean {
  if (hasAffix(e, "shielded")) mend(e);
  // Only a splitting elite's pieces carry a type without being one.
  if (!e.elite) return scatter(e);
  keepLock(world, e, dist);
  return updateAttack(world, e, attacking(e)!, { dx, dy, dist });
}

/** Something has hold of it: an attack it was showing or carrying out is off. A locked elite's first one isn't. */
export function interruptAffix(e: Enemy): void {
  if (e.affixStep === 0 || e.lock > 0) return;
  setStep(e, 0, attacking(e) === "hunter" ? HUNT.pause : PULL.pause);
}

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
    if (hasAffix(e, "warding") && !e.dead) protect(world, e);
  }
}

function goOff(world: World, blast: EliteBlast): void {
  const p = world.player;
  const by = blast.by ?? "volatile";
  world.events.push("burst", blast.x, blast.y, blast.radius, by);
  const reach = blast.radius + p.radius;
  if (!airborne(world) && (p.x - blast.x) ** 2 + (p.y - blast.y) ** 2 < reach * reach)
    hurtPlayer(world, blast.damage, by === "volatile" ? "volatile elite blast" : "splitting elite piece");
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
  if (e.affixStep === 2) {
    if (attacking(e) === "hunter") return "hunter elite charge";
    if (attacking(e) === "shielded" && e.elite) return "shielded elite ram";
    if (!e.affix && e.phase === "march") return "warding elite rush";
  }
  if (e.elite) return `elite ${e.kind} contact`;
  return e.affix ? `splinter ${e.kind} contact` : `${e.kind} contact`;
}

/** Whether a type can go on this kind at this time of a run. */
export const fits = (affix: Affix, kind: EnemyKind, time: number): boolean =>
  time >= AFFIX_INFO[affix].from && !AFFIX_INFO[affix].not.includes(kind);
