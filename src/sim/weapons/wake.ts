/** Wake: the ship lays a burning trail as it moves. Standing still lays nothing. */
import { cooldown, damageEnemy } from "../combat.ts";
import { DT } from "../constants.ts";
import { airborne } from "../dash.ts";
import { MAX_ENEMY_RADIUS } from "../enemies/enemy-core.ts";
import type { Ember, Enemy, World, WeaponState } from "../types.ts";

/** World units between embers: less than any radius, so the trail has no gaps. */
const SPACING = 18;
/** A longer hop than any dash makes in a tick is a blink or a leap: the trail breaks there. */
const BREAK = 60;
/** Extra width per Splitter level. */
const WIDEN = 0.2;
/** Enemies burn in turns, a share of them at a time, so a big crowd doesn't all flash at once. */
const TURNS = 4;

/** `life` is how long the trail burns, `width` its half width, `rehit` the seconds between two burns of one enemy. */
export function wakeStats(level: number) {
  return { damage: 18 + 8 * (level - 1), life: 1.6 + 0.35 * (level - 1), width: 24 + 4 * (level - 1), rehit: 0.4 };
}

/** Livewire, the crowd path: a long, wide trail that stays. */
export const LIVEWIRE = { damage: 32, life: 6, width: 52, rehit: 0.4 };

/**
 * Afterburner, the focus path: a short trail. Each `rehit` the toughest enemy within `reach` of it takes
 * the full damage, the others only burn for `splash` of it where they touch the trail.
 */
export const AFTERBURNER = { damage: 260, life: 0.9, width: 40, rehit: 0.3, reach: 170, splash: 0.3 };

function formStats(weapon: WeaponState) {
  if (weapon.evolved === "livewire") return LIVEWIRE;
  return weapon.evolved === "afterburner" ? AFTERBURNER : wakeStats(weapon.level);
}

/** A free ember, or the one closest to burning out. */
function nextEmber(world: World): Ember {
  const { embers } = world;
  const free = embers.acquire();
  if (free) return free;
  let oldest = embers.items[0];
  for (let i = 1; i < embers.count; i++) if (embers.items[i].life < oldest.life) oldest = embers.items[i];
  return oldest;
}

/** Drops an ember for every stretch covered since the last one. */
function lay(world: World, weapon: WeaponState, life: number, width: number): void {
  const { x, y } = world.player;
  const fromX = weapon.trailX ?? x;
  const fromY = weapon.trailY ?? y;
  const moved = Math.hypot(x - fromX, y - fromY);
  const broken = moved > BREAK || airborne(world);
  if (weapon.trailX !== undefined && !broken && moved < SPACING) return;
  weapon.trailX = x;
  weapon.trailY = y;
  if (broken || moved < SPACING) return;
  const ember = nextEmber(world);
  ember.x = x;
  ember.y = y;
  ember.fromX = fromX;
  ember.fromY = fromY;
  ember.width = width * (1 + WIDEN * world.stats.extraProjectiles);
  ember.life = ember.full = life;
}

function fade(world: World): void {
  const { embers } = world;
  for (let i = embers.count - 1; i >= 0; i--) {
    embers.items[i].life -= DT;
    if (embers.items[i].life <= 0) embers.release(i);
  }
}

/** How far an enemy's edge is from the edge of the trail. Negative when it touches. */
function gapTo(world: World, e: Enemy): number {
  const { items, count } = world.embers;
  let gap = Infinity;
  for (let i = 0; i < count; i++) {
    const m = items[i];
    gap = Math.min(gap, Math.hypot(e.x - m.x, e.y - m.y) - m.width - e.radius);
  }
  return gap;
}

const burnt = new Set<number>();

const due = (e: Enemy, turn: number): boolean => e.id % TURNS === turn && !e.dead && !burnt.has(e.id);

function onEmber(e: Enemy, { x, y, width }: Ember): boolean {
  const reach = width + e.radius;
  return (e.x - x) ** 2 + (e.y - y) ** 2 <= reach * reach;
}

/** Burns the enemies on one ember that have not burnt this turn. The boss is handled apart. */
function burnOn(world: World, ember: Ember, damage: number, turn: number): void {
  const { enemies, grid } = world;
  const n = grid.query(ember.x, ember.y, ember.width + MAX_ENEMY_RADIUS);
  for (let k = 0; k < n; k++) {
    const e = enemies.items[grid.found[k]];
    if (e.kind === "boss" || !due(e, turn) || !onEmber(e, ember)) continue;
    burnt.add(e.id);
    damageEnemy(world, e, damage, "wake");
  }
}

/** Burns this turn's share of the enemies on the trail, each once however many embers it touches. */
function burn(world: World, damage: number, turn: number): void {
  const { embers, boss } = world;
  burnt.clear();
  for (let i = 0; i < embers.count; i++) burnOn(world, embers.items[i], damage, turn);
  if (boss && due(boss, turn) && gapTo(world, boss) <= 0) {
    burnt.add(boss.id);
    damageEnemy(world, boss, damage, "wake");
  }
  if (burnt.size > 0) world.events.push("fire", world.player.x, world.player.y, 0, "wake");
}

/** The boss first, then the most health. */
const outranks = (e: Enemy, best: Enemy | null): boolean =>
  !best || (best.kind !== "boss" && (e.kind === "boss" || e.maxHp > best.maxHp));

const touching: Enemy[] = [];

/** The Afterburner's strike. False when nothing is in reach. */
function scorch(world: World, damage: number): boolean {
  const { enemies, player } = world;
  let target: Enemy | null = null;
  touching.length = 0;
  for (let i = 0; i < enemies.count; i++) {
    const e = enemies.items[i];
    if (e.dead) continue;
    const gap = gapTo(world, e);
    if (gap <= 0) touching.push(e);
    if (gap <= AFTERBURNER.reach && outranks(e, target)) target = e;
  }
  if (!target) return false;
  world.events.push("fire", player.x, player.y, 0, "afterburner", target.x, target.y);
  damageEnemy(world, target, damage, "wake");
  for (const e of touching) if (e !== target) damageEnemy(world, e, damage * AFTERBURNER.splash, "wake");
  return true;
}

export function updateWake(world: World, weapon: WeaponState): void {
  const { damage, life, width, rehit } = formStats(weapon);
  fade(world);
  lay(world, weapon, life, width);
  if (world.embers.count === 0) {
    weapon.timer = Math.max(weapon.timer, 0);
    return;
  }
  if (weapon.timer > 0) return;
  if (weapon.evolved === "afterburner") {
    weapon.timer = scorch(world, damage * weapon.boost) ? cooldown(world, rehit) : 0.1;
    return;
  }
  weapon.turn = ((weapon.turn ?? 0) + 1) % TURNS;
  burn(world, damage * weapon.boost, weapon.turn);
  // Added to what is left, so turns shorter than a few ticks still keep their pace.
  weapon.timer += cooldown(world, rehit) / TURNS;
}
