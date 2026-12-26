/**
 * The Rift's boss. It splits the arena with cleaves along spokes through itself, and collapses
 * circles under the player one after another. Below half health the cleave strikes twice and
 * the collapses come faster and throw shots.
 */
import { chaseSeconds } from "./boss.ts";
import { DT } from "./constants.ts";
import { airborne } from "./dash.ts";
import { moveAlong, setPhase } from "./enemies.ts";
import { hurtPlayer } from "./player.ts";
import type { Enemy, World } from "./types.ts";

export const CLEAVE_LENGTH = 1400;
export const CLEAVE_HALF_WIDTH = 34;
const CLEAVE_WINDUP = 1.1;
const CLEAVE_WINDUP_ENRAGED = 1;
const CLEAVE_ECHO = 0.75;
const CLEAVE_SPOKES = 4;
const CLEAVE_SPOKES_ENRAGED = 6;
const CLEAVE_DAMAGE = 22;

export const COLLAPSE_RADIUS = 125;
/** Ticks each circle is shown before it goes off, and how many come in a row. */
const STEP_TICKS = 54;
const STEP_TICKS_ENRAGED = 44;
const COLLAPSES = 3;
const COLLAPSES_ENRAGED = 5;
const COLLAPSE_DAMAGE = 20;
const SHARDS = 8;
const SHOT_SPEED = 190;
const SHOT_DAMAGE = 11;

const ENRAGED_COLLAPSE = (COLLAPSES_ENRAGED * STEP_TICKS_ENRAGED) / 60;

const enraged = (boss: Enemy): boolean => boss.hp < boss.maxHp / 2;

/**
 * Read from the phase's length, not from health, so dropping below half mid-attack
 * cannot make the strike differ from what was shown.
 */
export function cleaveSpokes(boss: Enemy): number {
  if (boss.phase === "cleaveEcho") return CLEAVE_SPOKES_ENRAGED;
  return boss.phaseDur === CLEAVE_WINDUP ? CLEAVE_SPOKES : CLEAVE_SPOKES_ENRAGED;
}

const stepTicks = (boss: Enemy): number => (boss.phaseDur === ENRAGED_COLLAPSE ? STEP_TICKS_ENRAGED : STEP_TICKS);
const elapsedTicks = (boss: Enemy): number => Math.round((boss.phaseDur - boss.phaseT) / DT);

/** How far the current circle has filled, 0 to 1. */
export function collapseProgress(boss: Enemy): number {
  const step = stepTicks(boss);
  return (elapsedTicks(boss) % step) / step;
}

function cleave(world: World, boss: Enemy): void {
  const p = world.player;
  const spokes = cleaveSpokes(boss);
  const base = Math.atan2(boss.dirY, boss.dirX);
  let hit = false;
  for (let i = 0; i < spokes; i++) {
    const a = base + (i / spokes) * Math.PI * 2;
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    const along = Math.min(CLEAVE_LENGTH, Math.max(0, (p.x - boss.x) * ux + (p.y - boss.y) * uy));
    hit ||= Math.hypot(p.x - boss.x - ux * along, p.y - boss.y - uy * along) < CLEAVE_HALF_WIDTH + p.radius;
    world.events.push(
      "cleave",
      boss.x,
      boss.y,
      CLEAVE_HALF_WIDTH,
      "boss",
      boss.x + ux * CLEAVE_LENGTH,
      boss.y + uy * CLEAVE_LENGTH,
    );
  }
  if (hit && !airborne(world)) hurtPlayer(world, CLEAVE_DAMAGE * world.rules.enemyDamage);
}

/** (dirX, dirY) holds the circle's centre, in world units. */
function mark(world: World, boss: Enemy): void {
  boss.dirX = world.player.x;
  boss.dirY = world.player.y;
}

function collapse(world: World, boss: Enemy): void {
  const p = world.player;
  const x = boss.dirX;
  const y = boss.dirY;
  world.events.push("collapse", x, y, COLLAPSE_RADIUS, "boss");
  const reach = COLLAPSE_RADIUS + p.radius;
  if (!airborne(world) && (p.x - x) ** 2 + (p.y - y) ** 2 < reach * reach)
    hurtPlayer(world, COLLAPSE_DAMAGE * world.rules.enemyDamage);
  if (stepTicks(boss) !== STEP_TICKS_ENRAGED) return;
  const offset = world.rng.boss.range(0, Math.PI * 2);
  for (let i = 0; i < SHARDS; i++) {
    const s = world.shots.acquire();
    if (!s) return;
    const a = offset + (i / SHARDS) * Math.PI * 2;
    s.vx = Math.cos(a) * SHOT_SPEED;
    s.vy = Math.sin(a) * SHOT_SPEED;
    // From the rim, so the blast itself is never a second hit.
    s.x = s.px = x + Math.cos(a) * COLLAPSE_RADIUS;
    s.y = s.py = y + Math.sin(a) * COLLAPSE_RADIUS;
    s.radius = 8;
    s.damage = SHOT_DAMAGE * world.rules.enemyDamage;
    s.life = 3;
    s.dead = false;
  }
}

/** Cycle: chase, then alternately a cleave or a run of collapses, each shown first. */
export function updateSunderer(world: World, boss: Enemy): void {
  boss.phaseT -= DT;
  const done = boss.phaseT <= 0;
  const dx = world.player.x - boss.x;
  const dy = world.player.y - boss.y;
  const dist = Math.hypot(dx, dy) || 1;
  switch (boss.phase) {
    case "chase":
      if (dist > 2) moveAlong(boss, dx / dist, dy / dist, boss.speed);
      if (!done) break;
      // bossNova doubles as "the collapse is next".
      if (world.bossNova) {
        setPhase(boss, "collapse", enraged(boss) ? ENRAGED_COLLAPSE : (COLLAPSES * STEP_TICKS) / 60);
        mark(world, boss);
      } else {
        // One spoke points at the player, so standing still is never safe.
        boss.dirX = dx / dist;
        boss.dirY = dy / dist;
        setPhase(boss, "cleaveWindup", enraged(boss) ? CLEAVE_WINDUP_ENRAGED : CLEAVE_WINDUP);
      }
      world.bossNova = !world.bossNova;
      world.events.push("bossWindup", boss.x, boss.y);
      break;
    case "cleaveWindup": {
      if (!done) break;
      const again = cleaveSpokes(boss) === CLEAVE_SPOKES_ENRAGED;
      cleave(world, boss);
      if (!again) {
        setPhase(boss, "recover", 0.8);
        break;
      }
      // The echo falls halfway between the first spokes.
      const turned = Math.atan2(boss.dirY, boss.dirX) + Math.PI / CLEAVE_SPOKES_ENRAGED;
      boss.dirX = Math.cos(turned);
      boss.dirY = Math.sin(turned);
      setPhase(boss, "cleaveEcho", CLEAVE_ECHO);
      break;
    }
    case "cleaveEcho":
      if (done) {
        cleave(world, boss);
        setPhase(boss, "recover", 0.8);
      }
      break;
    case "collapse": {
      const elapsed = elapsedTicks(boss);
      const step = stepTicks(boss);
      const last = elapsed >= Math.round(boss.phaseDur / DT);
      if (elapsed % step === 0) {
        collapse(world, boss);
        if (!last) mark(world, boss);
      }
      if (last) setPhase(boss, "recover", 0.8);
      break;
    }
    default:
      if (done) setPhase(boss, "chase", chaseSeconds(world, 2.2));
  }
}
