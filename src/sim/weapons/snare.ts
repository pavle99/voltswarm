import { cooldown, damageEnemy } from "../combat.ts";
import { DT, MAX_EMBERS } from "../constants.ts";
import { airborne } from "../dash.ts";
/**
 * Snare, Wake's third form: close a loop with the trail and everything inside it detonates.
 * The trail's embers change places in their pool, so the path is kept in order here.
 */
import { fromSegment } from "../enemies/foundry.ts";
import { OVERLOAD } from "../mods/tuning.ts";
import type { Enemy, WeaponState, World } from "../types.ts";
import { rekindle } from "./rekindle.ts";
import type { LoopPoint, WakeRig } from "./wake-rig.ts";

/**
 * The trail part is that of any Wake, with light burns and few sparks. `blast` is what a loop does to
 * everything in it, at most once every `recharge` seconds. Each Splitter level lets a loop reach
 * `margin` further beyond its own line.
 */
export const SNARE = {
  damage: 48,
  life: 6,
  width: 44,
  sparks: 8,
  rehit: 0.4,
  reach: 150,
  spark: 0.6,
  blast: 600,
  recharge: 1.2,
  margin: 25,
};

/** The head of the trail this close to an older stretch closes the loop, as crossing it does. */
const CLOSE = 50;
/** Trail needed between the two ends of a loop. */
const ROUND = 300;
/** A loop must hold this much ground, and this much for each unit of its line: a circle 56 across its radius. */
const LEAST_AREA = 9000;
const LEAST_DEPTH = 28;
/** A longer step between two points of the trail is a blink or a leap. */
const BREAK = 60;
/** Seconds a loop that went off is drawn. */
export const LOOP_FLASH = 0.45;

/** Is (x, y) inside the loop given as x, y pairs? */
export function inLoop(loop: readonly number[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = loop.length - 2; i < loop.length; j = i, i += 2) {
    const ay = loop[i + 1];
    const by = loop[j + 1];
    if (ay > y !== by > y && x < loop[i] + ((loop[j] - loop[i]) * (y - ay)) / (by - ay)) inside = !inside;
  }
  return inside;
}

/** Inside the loop, or within `reach` of its line: a big enemy only partly inside counts. */
function caught(loop: readonly number[], e: Enemy, reach: number): boolean {
  if (inLoop(loop, e.x, e.y)) return true;
  for (let i = 0, j = loop.length - 2; i < loop.length; j = i, i += 2)
    if (fromSegment(e.x, e.y, loop[j], loop[j + 1], loop[i], loop[i + 1]) <= reach) return true;
  return false;
}

const side = (a: LoopPoint, b: LoopPoint, c: LoopPoint): number =>
  Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));

const crosses = (a: LoopPoint, b: LoopPoint, c: LoopPoint, d: LoopPoint): boolean =>
  side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b);

/** Whether the path from `first` to its head holds enough ground to be a loop and not a jitter or a sliver. */
function holds(path: readonly LoopPoint[], first: number): boolean {
  let twice = 0;
  let around = 0;
  for (let i = first, j = path.length - 1; i < path.length; j = i++) {
    const a = path[j];
    const b = path[i];
    twice += a.x * b.y - b.x * a.y;
    around += Math.hypot(b.x - a.x, b.y - a.y);
  }
  const area = Math.abs(twice) / 2;
  return area >= LEAST_AREA && area >= around * LEAST_DEPTH;
}

/** Where the loop that the head of the path has just closed begins, or -1. The smallest one counts. */
function closedAt(path: readonly LoopPoint[]): number {
  const last = path.length - 1;
  if (last < 3) return -1;
  const head = path[last];
  const before = path[last - 1];
  let back = 0;
  for (let i = last - 1; i >= 0; i--) {
    back += Math.hypot(path[i + 1].x - path[i].x, path[i + 1].y - path[i].y);
    if (back < ROUND) continue;
    const near = Math.hypot(head.x - path[i].x, head.y - path[i].y) <= CLOSE;
    if ((near || crosses(before, head, path[i], path[i + 1])) && holds(path, i)) return i;
  }
  return -1;
}

/** Adds the trail's newest point. False when there is none. */
function follow(world: World, weapon: WeaponState, rig: WakeRig): boolean {
  const { path } = rig;
  if (airborne(world)) {
    path.length = 0;
    return false;
  }
  const { trailX: x, trailY: y } = weapon;
  if (x === undefined || y === undefined) return false;
  const head = path[path.length - 1];
  if (head) {
    const step = Math.hypot(x - head.x, y - head.y);
    if (step === 0) return false;
    if (step > BREAK) path.length = 0;
  }
  path.push({ x, y, at: world.tick });
  if (path.length > MAX_EMBERS) path.shift();
  return true;
}

const inside: Enemy[] = [];

function detonate(world: World, weapon: WeaponState, loop: readonly number[]): void {
  const extra = SNARE.margin * world.stats.extraProjectiles;
  const { enemies } = world;
  // Gathered first: a death can add to the pool, and what it adds was not in the loop.
  inside.length = 0;
  for (let i = 0; i < enemies.count; i++) {
    const e = enemies.items[i];
    if (!e.dead && caught(loop, e, e.radius + extra)) inside.push(e);
  }
  const damage = SNARE.blast * weapon.boost;
  for (const e of inside) {
    damageEnemy(world, e, damage, "wake");
    rekindle(world, weapon, e);
  }
}

/** Sets off the loop from `first` to the head, and starts a new path. */
function spring(world: World, weapon: WeaponState, rig: WakeRig, first: number): void {
  const loop: number[] = [];
  let cx = 0;
  let cy = 0;
  for (let i = first; i < rig.path.length; i++) {
    loop.push(rig.path[i].x, rig.path[i].y);
    cx += rig.path[i].x;
    cy += rig.path[i].y;
  }
  const points = loop.length / 2;
  rig.loop = loop;
  rig.flash = LOOP_FLASH;
  rig.ready = cooldown(world, SNARE.recharge);
  rig.path.splice(0, rig.path.length - 1);
  world.events.push("fire", cx / points, cy / points, points, "snare");
  detonate(world, weapon, loop);
}

/** Run after the trail is laid. The burning and the sparks are the Wake's own. */
export function updateSnare(world: World, weapon: WeaponState): void {
  const rig = world.rigs.wake;
  // Overload stretches this recharge too.
  if (rig.ready > 0) rig.ready -= weapon.mods?.includes("overload") ? DT * OVERLOAD.rate : DT;
  if (rig.flash > 0) rig.flash -= DT;
  const oldest = world.tick - SNARE.life / DT;
  while (rig.path.length > 0 && rig.path[0].at < oldest) rig.path.shift();
  if (!follow(world, weapon, rig) || rig.ready > 0) return;
  const first = closedAt(rig.path);
  if (first >= 0) spring(world, weapon, rig, first);
}
