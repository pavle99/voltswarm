/**
 * The Foundry's own enemies and spawn mix, all of them part of its circuit. The Dynamo drinks a
 * discharge and vents it as shots, the Pylon strings a live wire across the way ahead, and the
 * Stoker charges the plate under the player.
 */
import { clampToArena } from "../arena.ts";
import { radialShot } from "../bosses/boss-shots.ts";
import { DT } from "../constants.ts";
import { airborne } from "../dash.ts";
import { markOf } from "../decoy/lure.ts";
import { chargePlate, floorTaken, plateAt, plateX, plateY } from "../floor/plates.ts";
import { hurtPlayer } from "../player.ts";
import { damageScale, lateShare } from "../scaling.ts";
import type { Enemy, EnemyKind, World } from "../types.ts";
import { moveAlong, setPhase } from "./enemy-core.ts";

/** Dynamos join after 45 seconds, then pylons (1:45), darts (2:00), bulwarks (3:00) and stokers (3:20). */
export function pickFoundryKind(time: number, roll: number, bossAt?: number): EnemyKind {
  const late = lateShare(time, bossAt);
  const dynamo = time < 45 ? 0 : Math.min(0.07, 0.025 + (time - 45) / 9000) + 0.06 * late;
  const pylon = time < 105 ? 0 : Math.min(0.03, 0.008 + (time - 105) / 9000) + 0.02 * late;
  const dart = time < 120 ? 0 : Math.min(0.2, 0.08 + (time - 120) / 2000) + 0.07 * late;
  const bulwark = time < 180 ? 0 : Math.min(0.1, 0.03 + (time - 180) / 3500) + 0.05 * late;
  const stoker = time < 200 ? 0 : 0.007 + 0.01 * late;
  let edge = 0;
  if (roll < (edge += bulwark)) return "bulwark";
  if (roll < (edge += dart)) return "dart";
  if (roll < (edge += dynamo)) return "dynamo";
  if (roll < (edge += pylon)) return "pylon";
  if (roll < edge + stoker) return "stoker";
  return "drifter";
}

/** Distance from (x, y) to the stretch from (ax, ay) to (bx, by). */
export function fromSegment(x: number, y: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const k = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - dx * k, y - ay - dy * k);
}

export const VENT_SECONDS = 1;
export const VENT_SHOTS = 6;
/** Further out than this it keeps nothing, so shots do not come from off the map. */
const VENT_SIGHT = 720;
const VENT_SPEED = 170;
const VENT_DAMAGE = 7;

/** One this close to another that is about to vent only drinks: a clump would hide the ways out between the shots. */
const VENT_SPACE = 150;

function crowded(world: World, e: Enemy): boolean {
  const { enemies } = world;
  for (let i = 0; i < enemies.count; i++) {
    const o = enemies.items[i];
    if (o.phase === "vent" && !o.dead && Math.hypot(o.x - e.x, o.y - e.y) < VENT_SPACE) return true;
  }
  return false;
}

/** A discharge caught it: it stops and glows, then lets go in fixed directions, shown first. */
export function soak(world: World, e: Enemy): void {
  if (e.phase !== "chase") return;
  if (Math.hypot(world.player.x - e.x, world.player.y - e.y) > VENT_SIGHT || crowded(world, e)) return;
  // Turned by id, so a group does not fire as one. (dirX, dirY) is the first shot's direction.
  e.dirX = Math.cos(e.id);
  e.dirY = Math.sin(e.id);
  setPhase(e, "vent", VENT_SECONDS);
}

function vent(world: World, e: Enemy): void {
  const first = Math.atan2(e.dirY, e.dirX);
  const damage = VENT_DAMAGE * damageScale(world.time, world.rules.bossAt);
  world.events.push("vent", e.x, e.y, 0, e.kind);
  for (let i = 0; i < VENT_SHOTS; i++) {
    const a = first + (i / VENT_SHOTS) * Math.PI * 2;
    if (!radialShot(world, e.x, e.y, e.radius, a, VENT_SPEED, damage, 2.6, "dynamo shot")) return;
  }
}

/** The floor does not hurt it. Off a live plate it only walks. */
function updateDynamo(world: World, e: Enemy, dx: number, dy: number, dist: number, speed: number): void {
  e.phaseT -= DT;
  switch (e.phase) {
    case "vent":
      if (e.phaseT > 0) return;
      vent(world, e);
      setPhase(e, "recover", 0.5);
      break;
    case "recover":
      if (e.phaseT <= 0) setPhase(e, "chase", 1);
      break;
    default:
      if (dist > 2) moveAlong(e, dx / dist, dy / dist, speed);
  }
}

export const STRING_SECONDS = 0.9;
const WIRE_SECONDS = 2.8;
const WIRE_PAUSE = 3.6;
export const WIRE_HALF_WIDTH = 6;
const WIRE_RANGE = 330;
const WIRE_MAX = 480;
/** How far ahead of the player the wire crosses, and how far past that point it runs. */
const WIRE_AHEAD = 120;
const WIRE_PAST = 1.8;
const WIRE_DAMAGE = 1.2;

/** (dirX, dirY) becomes the wire's far end, in world units. It is fixed from the first warning. */
function string(world: World, e: Enemy): void {
  const p = markOf(world, e);
  const dx = p.x + p.faceX * WIRE_AHEAD - e.x;
  const dy = p.y + p.faceY * WIRE_AHEAD - e.y;
  const length = Math.hypot(dx, dy) || 1;
  const reach = Math.min(WIRE_MAX, length * WIRE_PAST) / length;
  e.dirX = clampToArena(e.x + dx * reach, 0);
  e.dirY = clampToArena(e.y + dy * reach, 0);
  setPhase(e, "stringing", STRING_SECONDS);
}

function burnOnWire(world: World, e: Enemy): void {
  const p = world.player;
  if (airborne(world)) return;
  if (fromSegment(p.x, p.y, e.x, e.y, e.dirX, e.dirY) < WIRE_HALF_WIDTH + p.radius)
    hurtPlayer(world, e.damage * WIRE_DAMAGE, "pylon wire");
}

/** Destroying it cuts the wire. */
function updatePylon(world: World, e: Enemy, dx: number, dy: number, dist: number, speed: number): void {
  e.phaseT -= DT;
  switch (e.phase) {
    case "stringing":
      if (e.phaseT > 0) return;
      setPhase(e, "wire", WIRE_SECONDS);
      world.events.push("wire", e.x, e.y, 0, e.kind, e.dirX, e.dirY);
      break;
    case "wire":
      burnOnWire(world, e);
      if (e.phaseT <= 0) setPhase(e, "chase", WIRE_PAUSE);
      break;
    default:
      if (dist > 2) moveAlong(e, dx / dist, dy / dist, speed);
      if (e.phaseT <= 0 && dist < WIRE_RANGE) string(world, e);
  }
}

const STOKE_SECONDS = 0.7;
/** How long the plate then takes to go off. */
export const STOKED_SECONDS = 1.3;
const STOKE_PAUSE = 5;
const STOKE_RANGE = 540;
/** It works from a distance. */
const STOKER_KEEP = 330;

/** Destroying it while it aims saves the plate. Once charged, the plate goes off by itself. */
function updateStoker(world: World, e: Enemy, dx: number, dy: number, dist: number, speed: number): void {
  e.phaseT -= DT;
  if (e.phase === "stoke") {
    if (e.phaseT > 0) return;
    if (world.floor && !floorTaken(world)) {
      chargePlate(world.floor, plateAt(e.dirX, e.dirY), STOKED_SECONDS);
      world.events.push("stoke", e.x, e.y, 0, e.kind, e.dirX, e.dirY);
    }
    setPhase(e, "chase", STOKE_PAUSE);
    return;
  }
  if (dist > STOKER_KEEP) moveAlong(e, dx / dist, dy / dist, speed);
  if (e.phaseT > 0 || dist > STOKE_RANGE || floorTaken(world)) return;
  // (dirX, dirY) is the middle of the plate it is lighting.
  const mark = markOf(world, e);
  const plate = plateAt(mark.x, mark.y);
  e.dirX = plateX(plate);
  e.dirY = plateY(plate);
  setPhase(e, "stoke", STOKE_SECONDS);
}

type Move = (world: World, e: Enemy, dx: number, dy: number, dist: number, speed: number) => void;

export const FOUNDRY_MOVES: Partial<Record<EnemyKind, Move>> = {
  dynamo: updateDynamo,
  pylon: updatePylon,
  stoker: updateStoker,
};
