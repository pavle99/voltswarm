import { clampToArena } from "../arena.ts";
import { ARENA_HALF, DT } from "../constants.ts";
import { airborne } from "../dash.ts";
import { moveAlong, setPhase } from "../enemies/enemy-core.ts";
import { chargePlate, PLATE_COLS, plateAt } from "../floor/plates.ts";
import { ruleNow } from "../meta/threat.ts";
import { hurtPlayer } from "../player.ts";
import { openWay } from "../terrain/cover.ts";
import type { Enemy, World } from "../types.ts";
import { radialShot } from "./boss-shots.ts";
/**
 * How the Reaver moves and fights. It circles the player and takes three attacks in turn, each
 * shown before it lands: two returning saws that leave a pocket between their paths, a ring of
 * wire closing round the player with one way out, and a pounce on the spot they are heading for.
 * The pounce uses the stage: on the Foundry it charges the floor, elsewhere it throws shots.
 */
import type { MiniBoss } from "./reaver-state.ts";

/** The distance it likes to hold, and how far it will attack from. */
const ORBIT = 300;
const REACH = 520;
/** Further out than this it closes in fast, so it cannot be left behind. */
const FAR = 600;
const HURRY = 2.4;
const CHASE_SECONDS = 1.2;
const CHASE_SECONDS_ENRAGED = 0.8;
const RECOVER_SECONDS = 0.7;
const RECOVER_SECONDS_ENRAGED = 0.45;

const SAW_WINDUP = 0.9;
const SAW_FLIGHT = 1.6;
const SAW_FLIGHT_ENRAGED = 1.4;
/** The aim stops following the player this long before the throw. */
const SAW_LOCK = 0.35;
export const SAW_RADIUS = 24;
const SAW_WIDTH = 125;
const SAW_MIN_REACH = 240;

const NOOSE_WINDUP = 0.9;
const NOOSE_CLOSE = 1.7;
export const NOOSE_RADIUS = 250;
const NOOSE_END = 8;
export const NOOSE_HALF_WIDTH = 12;
/** Half the angle of the way out. */
const NOOSE_GAP = 0.62;
const NOOSE_GAP_ENRAGED = 0.5;
/** Under half health the way out creeps round. */
const NOOSE_TURN = 0.45;

const POUNCE_WINDUP = 0.9;
const POUNCE_LEAP = 0.35;
export const POUNCE_RADIUS = 135;
/** How far ahead of the player's movement it aims. */
const POUNCE_LEAD = 0.55;
const PLATE_CHARGE = 1.6;
const POUNCE_SHOTS = 8;
const POUNCE_SHOTS_ENRAGED = 12;
const SHOT_SPEED = 170;

/** Damage of each attack, as a multiple of its contact damage. */
const SAW_HURT = 0.9;
const NOOSE_HURT = 1.1;
const POUNCE_HURT = 1.2;
const SHOT_HURT = 0.55;

const reaverEnraged = (e: Enemy): boolean => e.hp < e.maxHp / 2;

/** 0 to 1 through the current phase. */
const progress = (e: Enemy): number => Math.min(1, Math.max(0, 1 - e.phaseT / e.phaseDur));

/** Read from the flight's length, so dropping below half mid-throw adds no blade. */
export const sawCount = (e: Enemy): number =>
  (e.phase === "saws" ? e.phaseDur === SAW_FLIGHT_ENRAGED : reaverEnraged(e)) ? 3 : 2;

/**
 * Where blade `index` is, `u` of the way through its flight. The first two swing out to either side
 * and come back crossed over; the third flies straight down the middle, closing the pocket.
 */
export function sawAt(e: Enemy, mini: MiniBoss, index: number, u: number): { x: number; y: number } {
  const along = mini.reach * Math.sin(Math.PI * u);
  const side = index === 2 ? 0 : (index === 0 ? 1 : -1) * SAW_WIDTH * Math.sin(2 * Math.PI * u);
  const ux = Math.cos(mini.angle);
  const uy = Math.sin(mini.angle);
  return { x: e.x + ux * along - uy * side, y: e.y + uy * along + ux * side };
}

/** The wire's radius now, and the middle and half angle of the way out. */
export function noose(e: Enemy, mini: MiniBoss): { radius: number; gap: number; half: number } {
  const closing = e.phase === "noose";
  const u = closing ? progress(e) : 0;
  const enraged = mini.reach > 0;
  const turned = enraged && closing ? NOOSE_TURN * mini.spin * u * NOOSE_CLOSE : 0;
  return {
    radius: NOOSE_RADIUS + (NOOSE_END - NOOSE_RADIUS) * u,
    gap: mini.angle + turned,
    half: enraged ? NOOSE_GAP_ENRAGED : NOOSE_GAP,
  };
}

function strike(world: World, e: Enemy, share: number): void {
  if (!airborne(world)) hurtPlayer(world, e.damage * share, `reaver ${e.phase}`);
}

function aimSaws(world: World, e: Enemy): void {
  const mini = world.miniBoss;
  const { x, y } = world.player;
  mini.angle = Math.atan2(y - e.y, x - e.x);
  mini.reach = Math.min(REACH, Math.max(SAW_MIN_REACH, Math.hypot(x - e.x, y - e.y)));
}

function startSaws(world: World, e: Enemy): void {
  setPhase(e, "sawWindup", SAW_WINDUP);
  aimSaws(world, e);
}

function startNoose(world: World, e: Enemy): void {
  const mini = world.miniBoss;
  const { x, y } = world.player;
  setPhase(e, "nooseWindup", NOOSE_WINDUP);
  mini.x = x;
  mini.y = y;
  // Never a way out into a wall.
  let angle = world.rng.mini.range(0, Math.PI * 2);
  const limit = ARENA_HALF - 30;
  if (Math.abs(x + Math.cos(angle) * NOOSE_RADIUS) > limit || Math.abs(y + Math.sin(angle) * NOOSE_RADIUS) > limit)
    angle = Math.atan2(-y, -x);
  mini.angle = openWay(world, x, y, angle, NOOSE_RADIUS + 60);
  // Holds whether it was under half health when thrown.
  mini.reach = reaverEnraged(e) ? 1 : 0;
}

function startPounce(world: World, e: Enemy): void {
  const mini = world.miniBoss;
  const p = world.player;
  setPhase(e, "pounceWindup", POUNCE_WINDUP);
  const lead = POUNCE_LEAD / DT;
  mini.x = clampToArena(p.x + (p.x - p.px) * lead, e.radius);
  mini.y = clampToArena(p.y + (p.y - p.py) * lead, e.radius);
}

const ATTACKS = [startSaws, startNoose, startPounce];

/** Moves round the player at a distance, or closes in if it was left behind. */
function circle(world: World, e: Enemy): void {
  const mini = world.miniBoss;
  const dx = world.player.x - e.x;
  const dy = world.player.y - e.y;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = dx / dist;
  const ny = dy / dist;
  if (dist > FAR) return moveAlong(e, nx, ny, e.speed * HURRY);
  const radial = Math.max(-1, Math.min(1, (dist - ORBIT) / 90));
  const around = 1 - Math.abs(radial) * 0.5;
  const x = nx * radial - ny * mini.spin * around;
  const y = ny * radial + nx * mini.spin * around;
  const length = Math.hypot(x, y) || 1;
  const before = { x: e.x, y: e.y };
  moveAlong(e, x / length, y / length, e.speed);
  // Up against a wall: go round the other way.
  if (Math.hypot(e.x - before.x, e.y - before.y) < e.speed * DT * 0.5) mini.spin = -mini.spin;
}

function chase(world: World, e: Enemy): void {
  circle(world, e);
  if (e.phaseT > 0 || Math.hypot(world.player.x - e.x, world.player.y - e.y) > REACH) return;
  const mini = world.miniBoss;
  const attack = mini.casts % ATTACKS.length;
  mini.casts++;
  ATTACKS[attack](world, e);
  world.events.push("miniWindup", e.x, e.y, 0, e.phase);
}

function sawWindup(world: World, e: Enemy): void {
  if (e.phaseT > SAW_LOCK) aimSaws(world, e);
  if (e.phaseT > 0) return;
  setPhase(e, "saws", reaverEnraged(e) ? SAW_FLIGHT_ENRAGED : SAW_FLIGHT);
  world.events.push("miniStrike", e.x, e.y, 0, "saws");
}

function saws(world: World, e: Enemy): void {
  const p = world.player;
  const u = progress(e);
  const reach = SAW_RADIUS + p.radius;
  for (let i = 0; i < sawCount(e); i++) {
    const at = sawAt(e, world.miniBoss, i, u);
    if ((p.x - at.x) ** 2 + (p.y - at.y) ** 2 < reach * reach) strike(world, e, SAW_HURT);
  }
  if (e.phaseT <= 0) recover(e);
}

function nooseWindup(world: World, e: Enemy): void {
  if (e.phaseT > 0) return;
  setPhase(e, "noose", NOOSE_CLOSE);
  world.events.push("miniStrike", world.miniBoss.x, world.miniBoss.y, NOOSE_RADIUS, "noose");
}

function inWire(world: World, e: Enemy): boolean {
  const mini = world.miniBoss;
  const p = world.player;
  const { radius, gap, half } = noose(e, mini);
  const dx = p.x - mini.x;
  const dy = p.y - mini.y;
  const d = Math.hypot(dx, dy);
  // A little kinder than the ship's full size: the wire is thin.
  const margin = NOOSE_HALF_WIDTH + p.radius * 0.6;
  if (Math.abs(d - radius) > margin) return false;
  // Drawn tight, it has no way out left for whoever stayed in the middle.
  if (radius < margin) return true;
  const off = Math.atan2(dy, dx) - gap;
  return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > half;
}

function closeNoose(world: World, e: Enemy): void {
  if (inWire(world, e)) strike(world, e, NOOSE_HURT);
  if (e.phaseT <= 0) recover(e);
}

function pounceWindup(world: World, e: Enemy): void {
  if (e.phaseT > 0) return;
  setPhase(e, "pounce", POUNCE_LEAP);
  world.miniBoss.fromX = e.x;
  world.miniBoss.fromY = e.y;
  world.events.push("miniStrike", e.x, e.y, 0, "pounce");
}

/** The plate under the landing and the four beside it. */
function chargeFloor(world: World, x: number, y: number): void {
  const floor = world.floor!;
  const plate = plateAt(x, y);
  const col = plate % PLATE_COLS;
  for (const [step, open] of [
    [0, true],
    [-1, col > 0],
    [1, col < PLATE_COLS - 1],
    [-PLATE_COLS, plate >= PLATE_COLS],
    [PLATE_COLS, plate < PLATE_COLS * (PLATE_COLS - 1)],
  ] as const) {
    if (open) chargePlate(floor, plate + step, PLATE_CHARGE);
  }
  world.events.push("charge", x, y);
}

function throwShots(world: World, e: Enemy): void {
  const count = reaverEnraged(e) ? POUNCE_SHOTS_ENRAGED : POUNCE_SHOTS;
  const offset = world.rng.mini.range(0, Math.PI * 2);
  for (let i = 0; i < count; i++) {
    const a = offset + (i / count) * Math.PI * 2;
    // Its damage already carries the threat level's, which radialShot adds again.
    const damage = (e.damage * SHOT_HURT) / ruleNow(world, "enemyDamage");
    // From the rim, so the landing itself is never a second hit.
    if (!radialShot(world, e.x, e.y, POUNCE_RADIUS, a, SHOT_SPEED, damage, 3, "reaver shot")) return;
  }
}

function land(world: World, e: Enemy): void {
  const p = world.player;
  world.events.push("miniStrike", e.x, e.y, POUNCE_RADIUS, "slam");
  const reach = POUNCE_RADIUS + p.radius;
  if ((p.x - e.x) ** 2 + (p.y - e.y) ** 2 < reach * reach) strike(world, e, POUNCE_HURT);
  if (world.floor) chargeFloor(world, e.x, e.y);
  else throwShots(world, e);
}

function pounce(world: World, e: Enemy): void {
  const mini = world.miniBoss;
  const u = progress(e);
  e.x = mini.fromX + (mini.x - mini.fromX) * u;
  e.y = mini.fromY + (mini.y - mini.fromY) * u;
  if (e.phaseT > 0) return;
  land(world, e);
  recover(e);
}

function recover(e: Enemy): void {
  setPhase(e, "recover", reaverEnraged(e) ? RECOVER_SECONDS_ENRAGED : RECOVER_SECONDS);
}

function rest(world: World, e: Enemy): void {
  if (e.phaseT > 0) return;
  setPhase(e, "chase", reaverEnraged(e) ? CHASE_SECONDS_ENRAGED : CHASE_SECONDS);
  world.miniBoss.spin = -world.miniBoss.spin;
}

const PHASES: Partial<Record<Enemy["phase"], (world: World, e: Enemy) => void>> = {
  chase,
  sawWindup,
  saws,
  nooseWindup,
  noose: closeNoose,
  pounceWindup,
  pounce,
  recover: rest,
};

export function fightReaver(world: World, e: Enemy): void {
  e.phaseT -= DT;
  PHASES[e.phase]?.(world, e);
}
