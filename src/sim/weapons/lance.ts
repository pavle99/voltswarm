import { cooldown, damageEnemy } from "../combat.ts";
import { DT } from "../constants.ts";
import type { Enemy, World, WeaponState } from "../types.ts";
import { falloff } from "./falloff.ts";
import { distanceInReach, toughest } from "./focus.ts";
import { layBurn, updateBurns } from "./lance-afterglow.ts";
import { updatePrism } from "./prism.ts";

export const LENGTH = 620;
/** Angle between the extra beams Splitter adds. */
const FAN = 0.4;

export function lanceStats(level: number) {
  return { damage: 30 + 12 * (level - 1), width: 19 + 7 * level, cooldown: 2.4 - 0.18 * (level - 1) };
}

/** Direction of the closest enemy in reach, or null. */
function aim(world: World): number | null {
  const { x, y } = world.player;
  let best = LENGTH * LENGTH;
  let angle: number | null = null;
  for (let i = 0; i < world.enemies.count; i++) {
    const e = world.enemies.items[i];
    if (e.dead) continue;
    const d = (e.x - x) ** 2 + (e.y - y) ** 2;
    if (d < best) {
      best = d;
      angle = Math.atan2(e.y - y, e.x - x);
    }
  }
  return angle;
}

/** A straight beam that goes through everything on its line. */
function fire(world: World, weapon: WeaponState, angle: number, damage: number, width: number): void {
  const { x, y } = world.player;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  world.events.push("beam", x, y, width, "lance", x + dx * LENGTH, y + dy * LENGTH);
  for (let i = 0; i < world.enemies.count; i++) {
    const e = world.enemies.items[i];
    if (e.dead) continue;
    const along = Math.min(LENGTH, Math.max(0, (e.x - x) * dx + (e.y - y) * dy));
    if (Math.hypot(e.x - x - dx * along, e.y - y - dy * along) > e.radius + width) continue;
    damageEnemy(world, e, damage, "lance", dx * 12, dy * 12);
  }
  layBurn(world, weapon, x, y, x + dx * LENGTH, y + dy * LENGTH, width, damage);
}

/** While it sweeps, Afterglow sets a spoke alight every so often. */
function scorchSpokes(world: World, weapon: WeaponState, from: number, beams: number, damage: number): void {
  if (weapon.sweep! % AFTERGLOW_SPOKE !== 0) return;
  const { x, y } = world.player;
  for (let i = 0; i < beams; i++) {
    const angle = from + (i / beams) * Math.PI * 2;
    const ex = x + Math.cos(angle) * DAYBREAK_FADE.far;
    const ey = y + Math.sin(angle) * DAYBREAK_FADE.far;
    layBurn(world, weapon, x, y, ex, ey, DAYBREAK.width, damage);
  }
}

/** Daybreak: one full turn takes `ticks`; the cooldown runs from the start of a sweep. */
export const DAYBREAK = { damage: 66, width: 22, cooldown: 1.9, ticks: 48 };
/** The sweeping beam burns out with range: full damage up to `core`, `edge` of it from `far` on. */
export const DAYBREAK_FADE = { core: 170, far: 400, edge: 0.25 };
/** Radians the beam turns per tick. */
export const DAYBREAK_TURN = (Math.PI * 2) / DAYBREAK.ticks;
/** Ticks of a sweep between two spokes Afterglow leaves burning. */
const AFTERGLOW_SPOKE = 12;

/**
 * A beam turning around the player, striking each enemy as it passes over its centre.
 * Splitter adds evenly spaced beams, each weaker so the total grows gently.
 */
function sweep(world: World, weapon: WeaponState): void {
  if (!weapon.sweep) {
    if (weapon.timer > 0) return;
    const angle = aim(world);
    if (angle === null) {
      weapon.timer = 0.1;
      return;
    }
    weapon.sweep = DAYBREAK.ticks;
    // Just behind the nearest enemy, so it is struck first.
    weapon.sweepAngle = angle - DAYBREAK_TURN / 2;
    weapon.timer = Math.max(cooldown(world, DAYBREAK.cooldown), DAYBREAK.ticks * DT);
    world.events.push("fire", world.player.x, world.player.y, 0, "lance");
  }
  const { x, y } = world.player;
  const from = weapon.sweepAngle!;
  const beams = 1 + world.stats.extraProjectiles;
  const spacing = (Math.PI * 2) / beams;
  const damage = (DAYBREAK.damage * weapon.boost) / Math.sqrt(beams);
  for (let i = 0; i < world.enemies.count; i++) {
    const e = world.enemies.items[i];
    const d = distanceInReach(e, x, y, LENGTH);
    if (d < 0) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    // How far past the last beam behind it this enemy is.
    const past = (((Math.atan2(dy, dx) - from) % spacing) + spacing) % spacing;
    if (past >= DAYBREAK_TURN) continue;
    const k = d > 0 ? 8 / d : 0;
    const share = falloff(d, DAYBREAK_FADE.core, DAYBREAK_FADE.far, DAYBREAK_FADE.edge);
    damageEnemy(world, e, damage * share, "lance", dx * k, dy * k);
  }
  scorchSpokes(world, weapon, from, beams, damage);
  weapon.sweepAngle = from + DAYBREAK_TURN;
  weapon.sweep--;
}

/**
 * Railgun, the focus path: charges for `charge` ticks while following the toughest enemy, then fires.
 * That enemy takes all of it, others on the line `pierce` of it. Splitter adds weak side shots.
 */
export const RAILGUN = { damage: 640, width: 44, range: 900, cooldown: 2.2, charge: 30, pierce: 1, side: 0.45 };

/** One shot along `angle`; `target` takes the full damage. */
function slug(world: World, weapon: WeaponState, angle: number, damage: number, target: Enemy | null): void {
  const { x, y } = world.player;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const { range, width, pierce } = RAILGUN;
  world.events.push("fire", x, y, width, "railgun", x + dx * range, y + dy * range);
  for (let i = 0; i < world.enemies.count; i++) {
    const e = world.enemies.items[i];
    if (e.dead) continue;
    const along = Math.min(range, Math.max(0, (e.x - x) * dx + (e.y - y) * dy));
    if (e !== target && Math.hypot(e.x - x - dx * along, e.y - y - dy * along) > e.radius + width) continue;
    damageEnemy(world, e, e === target ? damage : damage * pierce, "lance", dx * 24, dy * 24);
  }
  layBurn(world, weapon, x, y, x + dx * range, y + dy * range, width, damage);
}

/** While charging, `sweep` counts the ticks left and `sweepAngle` is where the shot will go. */
function railgun(world: World, weapon: WeaponState): void {
  if (!weapon.sweep && weapon.timer > 0) return;
  const { x, y } = world.player;
  const target = toughest(world, RAILGUN.range);
  if (target) weapon.sweepAngle = Math.atan2(target.y - y, target.x - x);
  if (!weapon.sweep) {
    if (!target) {
      weapon.timer = 0.1;
      return;
    }
    weapon.sweep = RAILGUN.charge;
    weapon.timer = Math.max(cooldown(world, RAILGUN.cooldown), RAILGUN.charge * DT);
    world.events.push("fire", x, y, 0, "railcharge");
  }
  if (--weapon.sweep > 0) return;
  const angle = weapon.sweepAngle!;
  const damage = RAILGUN.damage * weapon.boost;
  slug(world, weapon, angle, damage, target);
  for (let i = 1; i <= world.stats.extraProjectiles; i++) {
    const side = i % 2 === 1 ? (i + 1) / 2 : -i / 2;
    slug(world, weapon, angle + side * FAN, damage * RAILGUN.side, null);
  }
}

export function updateLance(world: World, weapon: WeaponState): void {
  updateBurns(world);
  if (weapon.evolved === "prism") return updatePrism(world, weapon);
  if (weapon.evolved === "daybreak") return sweep(world, weapon);
  if (weapon.evolved === "railgun") return railgun(world, weapon);
  if (weapon.timer > 0) return;
  const stats = lanceStats(weapon.level);
  const angle = aim(world);
  if (angle === null) {
    weapon.timer = 0.1;
    return;
  }
  const beams = 1 + world.stats.extraProjectiles;
  // Alternate either side of the aimed beam: 0, +1, -1, +2.
  for (let i = 0; i < beams; i++) {
    const side = i % 2 === 1 ? (i + 1) / 2 : -i / 2;
    fire(world, weapon, angle + side * FAN, stats.damage * weapon.boost, stats.width);
  }
  world.events.push("fire", world.player.x, world.player.y, 0, "lance");
  weapon.timer = cooldown(world, stats.cooldown);
}
