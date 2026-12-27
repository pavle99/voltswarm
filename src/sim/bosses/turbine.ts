/**
 * The Foundry's boss. It takes over the floor and discharges it as a checkerboard, one half after
 * the other, and turns live arms around itself. Below half health the board goes on for longer and
 * faster, and there are more arms, which swing back the way they came.
 */
import { DT } from "../constants.ts";
import { airborne } from "../dash.ts";
import { setPhase } from "../enemies/enemy-core.ts";
import { chargePlate, cutPower, plateAt, sideOf } from "../floor/plates.ts";
import { ruleNow } from "../meta/threat.ts";
import { hurtPlayer } from "../player.ts";
import type { Enemy, World } from "../types.ts";
import { aim, stalk } from "./boss-chase.ts";
import { chaseSeconds } from "./guard.ts";

/** Ticks each half of the board charges, and how many halves in a row. */
const STEP_TICKS = 84;
const STEP_TICKS_ENRAGED = 69;
const STEPS = 2;
const STEPS_ENRAGED = 4;
const BOARD_SECONDS = (STEPS * STEP_TICKS) / 60;
const BOARD_SECONDS_ENRAGED = (STEPS_ENRAGED * STEP_TICKS_ENRAGED) / 60;

export const ARM_LENGTH = 620;
export const ARM_HALF_WIDTH = 9;
const ARMS_WINDUP = 1.1;
const ARMS_WINDUP_ENRAGED = 1;
const ARMS_SECONDS = 4;
const ARMS_SECONDS_ENRAGED = 5;
const ARMS = 3;
const ARMS_ENRAGED = 4;
/** Radians a second, and how far the enraged arms swing out before they come back. */
const ARM_SPIN = 0.6;
const ARM_SWING = 1.2;
const ARM_DAMAGE = 20;

const enraged = (boss: Enemy): boolean => boss.hp < boss.maxHp / 2;
const elapsedTicks = (boss: Enemy): number => Math.round((boss.phaseDur - boss.phaseT) / DT);

// Read from the phase's length, not from health, so dropping below half mid-attack changes nothing shown.
const angryArms = (boss: Enemy): boolean =>
  boss.phaseDur === ARMS_WINDUP_ENRAGED || boss.phaseDur === ARMS_SECONDS_ENRAGED;

export const armCount = (boss: Enemy): number => (angryArms(boss) ? ARMS_ENRAGED : ARMS);

/** How far the arms have turned from where they were shown. */
function turned(boss: Enemy, elapsed: number): number {
  if (boss.phase !== "arms") return 0;
  // Slows to a stop before it turns back, so the reversal can be seen coming.
  if (angryArms(boss)) return ARM_SWING * Math.sin((Math.PI * elapsed) / ARMS_SECONDS_ENRAGED);
  return ARM_SPIN * elapsed;
}

/** Angle of the first arm `ahead` seconds from now; the rest are spread evenly from it. */
export const armAngle = (boss: Enemy, ahead = 0): number =>
  Math.atan2(boss.dirY, boss.dirX) + turned(boss, Math.min(boss.phaseDur, boss.phaseDur - boss.phaseT + ahead));

/** Distance from (x, y) to the nearest arm. */
export function fromArms(boss: Enemy, x: number, y: number, ahead = 0): number {
  const dx = x - boss.x;
  const dy = y - boss.y;
  const count = armCount(boss);
  const first = armAngle(boss, ahead);
  let nearest = Infinity;
  for (let i = 0; i < count; i++) {
    const a = first + (i / count) * Math.PI * 2;
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    const along = Math.min(ARM_LENGTH, Math.max(0, dx * ux + dy * uy));
    nearest = Math.min(nearest, Math.hypot(dx - ux * along, dy - uy * along));
  }
  return nearest;
}

/** Charges the half the player stands on first, then the halves in turn. */
function tickBoard(world: World, boss: Enemy): void {
  const { floor, player } = world;
  const ticks = boss.phaseDur === BOARD_SECONDS_ENRAGED ? STEP_TICKS_ENRAGED : STEP_TICKS;
  const elapsed = elapsedTicks(boss);
  if (elapsed >= Math.round(boss.phaseDur / DT)) return setPhase(boss, "recover", 0.8);
  if (!floor || (elapsed - 1) % ticks !== 0) return;
  // dirX holds the half that was first.
  if (elapsed === 1) boss.dirX = sideOf(plateAt(player.x, player.y));
  const side = (boss.dirX + (elapsed - 1) / ticks) % 2;
  cutPower(floor);
  for (let i = 0; i < floor.left.length; i++) if (sideOf(i) === side) chargePlate(floor, i, (ticks - 1) * DT);
  world.events.push("charge", player.x, player.y, 1);
}

function chase(world: World, boss: Enemy): void {
  if (!stalk(world, boss)) return;
  // bossNova doubles as "the arms are next". Out of their reach they would be wasted.
  if (world.bossNova && aim.dist < ARM_LENGTH) {
    // The player starts midway between two arms.
    const a = Math.atan2(aim.y, aim.x) + Math.PI / (enraged(boss) ? ARMS_ENRAGED : ARMS);
    boss.dirX = Math.cos(a);
    boss.dirY = Math.sin(a);
    setPhase(boss, "armsWindup", enraged(boss) ? ARMS_WINDUP_ENRAGED : ARMS_WINDUP);
    world.bossNova = false;
  } else {
    setPhase(boss, "board", enraged(boss) ? BOARD_SECONDS_ENRAGED : BOARD_SECONDS);
    world.bossNova = true;
  }
  world.events.push("bossWindup", boss.x, boss.y);
}

function sweep(world: World, boss: Enemy): void {
  const p = world.player;
  if (!airborne(world) && fromArms(boss, p.x, p.y) < ARM_HALF_WIDTH + p.radius)
    hurtPlayer(world, ARM_DAMAGE * ruleNow(world, "enemyDamage"), "turbine arms");
}

/** Cycle: chase, then alternately the board and the arms, each shown first. */
export function updateTurbine(world: World, boss: Enemy): void {
  boss.phaseT -= DT;
  const done = boss.phaseT <= 0;
  switch (boss.phase) {
    case "chase":
      chase(world, boss);
      break;
    case "board":
      tickBoard(world, boss);
      break;
    case "armsWindup":
      if (!done) return;
      setPhase(boss, "arms", armCount(boss) === ARMS ? ARMS_SECONDS : ARMS_SECONDS_ENRAGED);
      world.events.push("arms", boss.x, boss.y);
      break;
    case "arms":
      sweep(world, boss);
      if (done) setPhase(boss, "recover", 0.8);
      break;
    default:
      if (done) setPhase(boss, "chase", chaseSeconds(world, 2.2));
  }
}
