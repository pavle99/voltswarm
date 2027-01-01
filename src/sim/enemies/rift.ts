/**
 * The Rift's own enemies and spawn mix. The blinker teleports to a marked spot ahead of the
 * player, the burster roots itself and explodes, and the siphon drags the player towards it.
 */
import { clampToArena } from "../arena.ts";
import { DT } from "../constants.ts";
import { airborne } from "../dash.ts";
import { markOf } from "../decoy/lure.ts";
import { hurtPlayer } from "../player.ts";
import { lateShare } from "../scaling.ts";
import type { Enemy, EnemyKind, World } from "../types.ts";
import { moveAlong, setPhase } from "./enemy-core.ts";

/** Bursters join after 45 seconds, then blinkers (1:30), darts (2:00), bulwarks (3:00) and siphons (3:30). */
export function pickRiftKind(time: number, roll: number, bossAt?: number): EnemyKind {
  const late = lateShare(time, bossAt);
  const burster = time < 45 ? 0 : Math.min(0.065, 0.025 + (time - 45) / 9000) + 0.02 * late;
  const blinker = time < 90 ? 0 : Math.min(0.035, 0.008 + (time - 90) / 9000);
  const dart = time < 120 ? 0 : Math.min(0.2, 0.08 + (time - 120) / 2000) + 0.07 * late;
  const bulwark = time < 180 ? 0 : Math.min(0.1, 0.03 + (time - 180) / 3500) + 0.03 * late;
  const siphon = time < 210 ? 0 : 0.006 + 0.01 * late;
  let edge = 0;
  if (roll < (edge += bulwark)) return "bulwark";
  if (roll < (edge += dart)) return "dart";
  if (roll < (edge += burster)) return "burster";
  if (roll < (edge += blinker)) return "blinker";
  if (roll < edge + siphon) return "siphon";
  return "drifter";
}

export const BLINK_SECONDS = 0.75;
/** It only jumps from this far out, so it neither blinks in place nor from off the map. */
const BLINK_MIN = 190;
const BLINK_MAX = 700;
/** How far ahead of the player it lands. */
const BLINK_AHEAD = 120;
const BLINK_SETTLE = 0.6;
const BLINK_PAUSE = 3.4;

/**
 * While winding up, (dirX, dirY) is the spot it will land on, in world units. The spot is
 * fixed when the windup starts, so changing course dodges it.
 */
export function updateBlinker(world: World, e: Enemy, dx: number, dy: number, dist: number, speed: number): void {
  e.phaseT -= DT;
  switch (e.phase) {
    case "blinkWindup": {
      if (e.phaseT > 0) return;
      world.events.push("warp", e.x, e.y, 0, e.kind, e.dirX, e.dirY);
      // A teleport: nothing to interpolate.
      e.x = e.px = e.dirX;
      e.y = e.py = e.dirY;
      setPhase(e, "recover", BLINK_SETTLE);
      break;
    }
    case "recover":
      if (e.phaseT <= 0) setPhase(e, "chase", BLINK_PAUSE);
      break;
    default:
      if (dist > 2) moveAlong(e, dx / dist, dy / dist, speed);
      if (e.phaseT <= 0 && dist > BLINK_MIN && dist < BLINK_MAX) {
        const p = markOf(world, e);
        // Spread by id, so a group does not land on one point. No randomness needed.
        const angle = Math.atan2(p.faceY, p.faceX) + ((e.id % 5) - 2) * 0.45;
        e.dirX = clampToArena(p.x + Math.cos(angle) * BLINK_AHEAD, e.radius);
        e.dirY = clampToArena(p.y + Math.sin(angle) * BLINK_AHEAD, e.radius);
        setPhase(e, "blinkWindup", BLINK_SECONDS);
      }
  }
}

export const FUSE_SECONDS = 0.9;
/** Distance to the player's edge at which it lights its fuse. */
const FUSE_RANGE = 70;
export const BURST_RADIUS = 115;
const ELITE_BURST_RADIUS = 180;
/** Times its contact damage. */
const BURST_DAMAGE = 1.1;

export function burstRadius(e: Enemy): number {
  return e.elite ? ELITE_BURST_RADIUS : BURST_RADIUS;
}

/** An elite survives its own blast and lights up again, so its cache can still be won. */
function detonate(world: World, e: Enemy): void {
  const p = world.player;
  const radius = burstRadius(e);
  world.events.push("burst", e.x, e.y, radius, e.kind);
  const reach = radius + p.radius;
  if (!airborne(world) && (p.x - e.x) ** 2 + (p.y - e.y) ** 2 < reach * reach)
    hurtPlayer(world, e.damage * BURST_DAMAGE, "burster blast");
  if (e.elite) setPhase(e, "recover", 1.5);
  else e.dead = true;
}

/** Destroying it before the fuse ends stops the blast. One that goes off is gone, with no gem. */
export function updateBurster(world: World, e: Enemy, dx: number, dy: number, dist: number, speed: number): void {
  e.phaseT -= DT;
  const p = world.player;
  switch (e.phase) {
    case "fuse":
      if (e.phaseT <= 0) detonate(world, e);
      break;
    case "recover":
      if (e.phaseT <= 0) setPhase(e, "chase", 0.5);
      break;
    default:
      if (dist > 2) moveAlong(e, dx / dist, dy / dist, speed);
      if (e.phaseT <= 0 && dist < e.radius + p.radius + FUSE_RANGE) {
        setPhase(e, "fuse", FUSE_SECONDS);
        world.events.push("fuse", e.x, e.y, 0, e.kind);
      }
  }
}

export const PULL_RADIUS = 330;
const PULL_WINDUP = 0.8;
const PULL_SECONDS = 2.2;
const PULL_SPEED = 52;
const PULL_PAUSE = 3.6;
/** It hangs back and lets the swarm do the hurting. */
const SIPHON_KEEP = 210;

export function updateSiphon(world: World, e: Enemy, dx: number, dy: number, dist: number, speed: number): void {
  e.phaseT -= DT;
  switch (e.phase) {
    case "pullWindup":
      if (e.phaseT <= 0) {
        setPhase(e, "pull", PULL_SECONDS);
        world.events.push("pull", e.x, e.y, 0, e.kind);
      }
      break;
    case "pull": {
      const p = world.player;
      // A leap is over the pull, and a dash simply outruns it.
      // One lured by a decoy has hold of that, and of nothing it could drag.
      const held = markOf(world, e) === p && !airborne(world);
      if (held && dist < PULL_RADIUS && dist > e.radius + p.radius) {
        p.x = clampToArena(p.x - (dx / dist) * PULL_SPEED * DT, p.radius);
        p.y = clampToArena(p.y - (dy / dist) * PULL_SPEED * DT, p.radius);
      }
      if (e.phaseT <= 0) setPhase(e, "chase", PULL_PAUSE);
      break;
    }
    default:
      if (dist > SIPHON_KEEP) moveAlong(e, dx / dist, dy / dist, speed);
      if (e.phaseT <= 0 && dist < PULL_RADIUS) setPhase(e, "pullWindup", PULL_WINDUP);
  }
}
