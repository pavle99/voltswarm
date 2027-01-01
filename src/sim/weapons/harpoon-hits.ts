/** Whom the harpoons hold, whom they go for, and what a swinging catch runs over. */
import { isBoss } from "../bosses/fight.ts";
import { damageEnemy } from "../combat.ts";
import { interruptAffix } from "../enemies/affixes.ts";
import { anchored, MAX_ENEMY_RADIUS, setPhase, touches } from "../enemies/enemy-core.ts";
import type { Enemy, World } from "../types.ts";
import { distanceInReach } from "./focus.ts";
import type { Hook } from "./hook-state.ts";

/** How far the bare hook hits, and what a catch adds per unit of its radius. */
const BARE_PLOUGH = 26;
const PLOUGH_PER_SIZE = 0.95;
/** Share of the damage a bare hook deals, and what a catch adds per unit of its radius. */
const BARE_WEIGHT = 0.75;
const WEIGHT_PER_SIZE = 0.02;
/** Ticks between two hits on one enemy: about as long as a catch takes to pass over it. */
export const GAP = 7;
/** World units a light enemy is thrown away from the ship. */
const KNOCK = 22;
/** A bare hook leaves anything closer to the ship than this alone: it could not swing it safely at once. */
const CATCH_FROM = 100;
/** The grid is as old as this tick's enemy moves; caught ones have moved since. */
const GRID_MARGIN = 12;
/** Seconds a caught enemy takes to come round before it can attack again. */
const DAZE = 0.8;

/** Enemies on a hook or about to be, by id. Refilled every tick. */
const held = new Map<number, Enemy | null>();

export function findCatches(world: World): void {
  const { hooks, enemies } = world;
  held.clear();
  for (let i = 0; i < hooks.count; i++) if (hooks.items[i].target >= 0) held.set(hooks.items[i].target, null);
  if (held.size === 0) return;
  for (let i = 0; i < enemies.count; i++) {
    const e = enemies.items[i];
    if (!e.dead && held.has(e.id)) held.set(e.id, e);
  }
}

/** The living enemy this harpoon flies at or holds. */
export function catchOf(h: Hook): Enemy | null {
  const e = held.get(h.target);
  return e && !e.dead ? e : null;
}

export function claim(h: Hook, e: Enemy): void {
  h.target = e.id;
  held.set(e.id, e);
}

/**
 * Keeps a caught enemy from attacking: every attack starts from a chase whose timer has run out.
 * It also puts out a lit fuse and stops a teleport. A swarm event's march ends by itself.
 */
export function daze(e: Enemy): void {
  if (anchored(e) || e.phase === "march") return;
  setPhase(e, "chase", DAZE);
  interruptAffix(e);
}

export interface Search {
  reach: number;
  /** Whether it may go for an enemy another harpoon has: rather not, or `any` time. The boss can always be shared. */
  taken: "never" | "last" | "any";
  /** Only this far, in radians, to either side of `angle`. */
  within: number;
  angle: number;
  /** Pass over bosses and the mini-boss. */
  loose?: boolean;
}

const inSector = (dx: number, dy: number, s: Search): boolean =>
  s.within >= Math.PI || dx * Math.cos(s.angle) + dy * Math.sin(s.angle) >= Math.hypot(dx, dy) * Math.cos(s.within);

/** Free ones first if that matters, then the boss, then the most health to start with. */
function outranks(e: Enemy, best: Enemy, freeFirst: boolean): boolean {
  const free = !held.has(e.id);
  if (freeFirst && free === held.has(best.id)) return free;
  if ((e.kind === "boss") !== (best.kind === "boss")) return e.kind === "boss";
  return e.maxHp > best.maxHp;
}

/** The toughest enemy around the ship for one more harpoon, the nearest among equals. */
export function nextTarget(world: World, search: Search): Enemy | null {
  const { x, y } = world.player;
  const freeFirst = search.taken !== "any";
  let best: Enemy | null = null;
  let distance = Infinity;
  for (let i = 0; i < world.enemies.count; i++) {
    const e = world.enemies.items[i];
    const d = distanceInReach(e, x, y, search.reach);
    if (d < 0 || (search.loose && anchored(e)) || !inSector(e.x - x, e.y - y, search)) continue;
    if (held.has(e.id) && search.taken === "never" && e.kind !== "boss") continue;
    if (best && !outranks(e, best, freeFirst) && (d >= distance || outranks(best, e, freeFirst))) continue;
    best = e;
    distance = d;
  }
  return best;
}

export const ploughRadius = (size: number): number => BARE_PLOUGH + size * PLOUGH_PER_SIZE;
const ploughWeight = (size: number): number => BARE_WEIGHT + size * WEIGHT_PER_SIZE;

/** Every enemy has its own tick in turn, so one hook hits it at most once per GAP and usually once a pass. */
const due = (world: World, e: Enemy, every: number): boolean =>
  (e.id + world.tick) % every === 0 && !e.dead && !held.has(e.id);

/** Runs over everything the hook and its catch touch. Returns the toughest survivor that could be caught. */
export function plough(world: World, h: Hook, damage: number, every = GAP, wide = 0): Enemy | null {
  const { enemies, grid, player, bosses } = world;
  const radius = ploughRadius(h.size) + wide;
  const amount = damage * h.share * ploughWeight(h.size);
  let best: Enemy | null = null;
  const n = grid.query(h.x, h.y, radius + MAX_ENEMY_RADIUS + GRID_MARGIN);
  for (let k = 0; k < n; k++) {
    const e = enemies.items[grid.found[k]];
    if (e.kind === "boss" || !due(world, e, every) || !touches(e, h.x, h.y, radius)) continue;
    // Always away from the ship, never at it.
    const d = Math.hypot(e.x - player.x, e.y - player.y) || 1;
    damageEnemy(world, e, amount, "harpoon", ((e.x - player.x) / d) * KNOCK, ((e.y - player.y) / d) * KNOCK);
    if (!e.dead && d >= CATCH_FROM && (!best || e.maxHp > best.maxHp)) best = e;
  }
  for (const boss of bosses)
    if (due(world, boss, every) && touches(boss, h.x, h.y, radius)) damageEnemy(world, boss, amount, "harpoon");
  return best;
}

/** What a charge does to the others around the enemy it was meant for. */
export function splash(world: World, from: Enemy, radius: number, damage: number): void {
  const { enemies, grid } = world;
  const n = grid.query(from.x, from.y, from.radius + radius + MAX_ENEMY_RADIUS);
  for (let k = 0; k < n; k++) {
    const e = enemies.items[grid.found[k]];
    if (e === from || e.kind === "boss" || !touches(e, from.x, from.y, from.radius + radius)) continue;
    damageEnemy(world, e, damage, "harpoon");
  }
  if (!isBoss(from)) return;
  for (const boss of world.bosses)
    if (boss !== from && touches(boss, from.x, from.y, from.radius + radius))
      damageEnemy(world, boss, damage, "harpoon");
}
