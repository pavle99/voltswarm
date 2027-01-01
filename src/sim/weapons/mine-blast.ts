/** How a mine lying on the ground finds enemies, blows up and sets off others. */
import { clampToArena } from "../arena.ts";
import { damageEnemy } from "../combat.ts";
import { DT } from "../constants.ts";
import { MAX_ENEMY_RADIUS } from "../enemies/enemy-core.ts";
import { eachNear } from "../near.ts";
import { pushOut } from "../terrain/cover.ts";
import type { Enemy, World } from "../types.ts";
import { falloff } from "./falloff.ts";
import { enterPhase, type Mine } from "./mine-state.ts";

/** How far an armed mine senses an enemy's edge, and how close that edge must come to set it off. */
const SENSE = 190;
const TRIGGER = 20;
/** Creeping speed, a bit faster than most enemies walk. */
const CREEP = 130;
/** A mine looks around every few ticks, not all of them in the same one. */
export const LOOK_EVERY = 4;
/** Full damage out to this share of the blast, easing down to EDGE_DAMAGE at its rim. */
const CORE = 0.5;
const EDGE_DAMAGE = 0.5;
const KNOCKBACK = 12;
/** Seconds a blast stays in the pool to be drawn. */
const AFTERGLOW = 0.28;
/** A chained mine waits this long, plus a little per unit of distance, so the chain is seen to spread. */
const CHAIN_DELAY = 0.06;
const CHAIN_PACE = 1 / 900;

const MINE_RADIUS = 11;

function strike(world: World, e: Enemy, x: number, y: number, radius: number, damage: number): void {
  if (e.dead) return;
  const dx = e.x - x;
  const dy = e.y - y;
  const d = Math.hypot(dx, dy);
  const gap = Math.max(0, d - e.radius);
  if (gap > radius) return;
  const k = d > 0 ? KNOCKBACK / d : 0;
  damageEnemy(world, e, damage * falloff(gap, radius * CORE, radius, EDGE_DAMAGE), "mines", dx * k, dy * k);
}

/** Hurts everything in the radius but `spare`, an enemy's id. */
export function blastAt(world: World, x: number, y: number, radius: number, damage: number, spare = -1): void {
  eachNear(world, x, y, radius, (e) => {
    if (e.id !== spare) strike(world, e, x, y, radius, damage);
  });
}

/** Turns a mine into the mark of its own blast. */
export function leaveBlast(world: World, m: Mine, radius: number): void {
  m.blast = radius;
  m.host = -1;
  enterPhase(m, "blast", AFTERGLOW);
  world.events.push("fire", m.x, m.y, radius, "mineblast");
}

/** Lights the armed mines within `chain` that have an enemy to hit; the others are saved for later. */
function lightOthers(world: World, from: Mine, chain: number, wait: number): void {
  const { items, count } = world.mines;
  for (let i = 0; i < count; i++) {
    const m = items[i];
    if (m.phase !== "live" || !m.hunting) continue;
    const d = Math.hypot(m.x - from.x, m.y - from.y);
    if (d <= chain) enterPhase(m, "lit", wait + CHAIN_DELAY + d * CHAIN_PACE);
  }
}

/** Blows a mine up where it is. `chain` is how far it sets off others, 0 for not at all; they then wait `wait` too. */
export function goOff(world: World, m: Mine, chain: number, wait = 0): void {
  leaveBlast(world, m, m.blast);
  blastAt(world, m.x, m.y, m.blast, m.damage);
  if (chain > 0) lightOthers(world, m, chain, wait);
}

/** Heads for the closest enemy in range. True when one is close enough to go off. */
function senses(world: World, m: Mine): boolean {
  const { grid, enemies, bosses } = world;
  let gap = SENSE;
  m.hunting = false;
  const consider = (e: Enemy): void => {
    const next = Math.hypot(e.x - m.x, e.y - m.y) - e.radius;
    if (next > gap || e.dead) return;
    gap = next;
    m.hunting = true;
    m.toX = e.x;
    m.toY = e.y;
  };
  for (const boss of bosses) consider(boss);
  const n = grid.query(m.x, m.y, SENSE + MAX_ENEMY_RADIUS);
  for (let k = 0; k < n; k++) consider(enemies.items[grid.found[k]]);
  return gap <= TRIGGER;
}

function creep(m: Mine): void {
  const dx = m.toX - m.x;
  const dy = m.toY - m.y;
  const d = Math.hypot(dx, dy);
  if (d < 1) return;
  const step = Math.min(d, CREEP * DT);
  m.x = clampToArena(m.x + (dx / d) * step, MINE_RADIUS);
  m.y = clampToArena(m.y + (dy / d) * step, MINE_RADIUS);
}

/** A due mine blows at once, or first lies lit for `wait` seconds. */
export function setOff(world: World, m: Mine, chain: number, wait: number): void {
  if (wait > 0) enterPhase(m, "lit", wait);
  else goOff(world, m, chain);
}

/** One tick of an armed mine. Out of time, it goes off anyway. */
export function hunt(world: World, m: Mine, chain: number, wait: number): void {
  if (m.hunting) creep(m);
  pushOut(world.terrain, m, MINE_RADIUS);
  let due = m.t <= 0;
  if (--m.look <= 0) {
    m.look = LOOK_EVERY;
    due = senses(world, m) || due;
  }
  if (due) setOff(world, m, chain, wait);
}
