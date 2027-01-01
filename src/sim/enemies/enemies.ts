import { clampToArena } from "../arena.ts";
import { DT } from "../constants.ts";
import { markOf } from "../decoy/lure.ts";
import { ruleNow } from "../meta/threat.ts";
import { hurtPlayer } from "../player.ts";
import { speedScale } from "../scaling.ts";
import { blockCrowd } from "../terrain/crowd.ts";
import type { Enemy, World } from "../types.ts";
import { contactSource, spreadWard, updateAffix } from "./affixes.ts";
import { anchored, ENEMY_KINDS, MAX_ENEMY_RADIUS, moveAlong, setPhase, touches } from "./enemy-core.ts";
import { HASTE_SPEED, spreadHaste, updateHerald, updateSpitter } from "./foes.ts";
import { FOUNDRY_MOVES } from "./foundry.ts";
import { KIN_MOVES } from "./kin.ts";
import { updateBlinker, updateBurster, updateSiphon } from "./rift.ts";

/** Share of its walking speed a slowed enemy keeps. Lunges and teleports are unaffected. */
const SLOWED_SPEED = 0.4;

const LUNGE_RANGE = 260;
const LUNGE_SPEED = 520;

function updateDart(e: Enemy, dx: number, dy: number, dist: number, speed: number): void {
  e.phaseT -= DT;
  switch (e.phase) {
    case "chase":
      moveAlong(e, dx / dist, dy / dist, speed);
      if (e.phaseT <= 0 && dist < LUNGE_RANGE) {
        e.dirX = dx / dist;
        e.dirY = dy / dist;
        setPhase(e, "windup", 0.55);
      }
      break;
    case "windup":
      if (e.phaseT <= 0) setPhase(e, "lunge", 0.35);
      break;
    case "lunge":
      moveAlong(e, e.dirX, e.dirY, LUNGE_SPEED);
      if (e.phaseT <= 0) setPhase(e, "recover", 0.6);
      break;
    default:
      if (e.phaseT <= 0) setPhase(e, "chase", 1.2);
  }
}

/** Moves every enemy, then rebuilds the grid that the rest of the tick queries. */
export function updateEnemies(world: World): void {
  const { enemies } = world;
  const frozen = world.buffs.stasis > 0;
  for (let i = 0; i < enemies.count; i++) {
    const e = enemies.items[i];
    e.px = e.x;
    e.py = e.y;
    if (e.flash > 0) e.flash -= DT;
    if (e.bladeCd > 0) e.bladeCd -= DT;
    if (anchored(e) || frozen) continue; // bosses are driven by their own modules
    drive(world, e);
  }
  rebuildGrid(world);
  if (frozen) return;
  separate(world);
  blockCrowd(world);
  rebuildGrid(world);
  spreadHaste(world);
  spreadWard(world);
}

/** One enemy's own movement for this tick, with haste and slow applied. */
function drive(world: World, e: Enemy): void {
  const mark = markOf(world, e);
  const dx = mark.x - e.x;
  const dy = mark.y - e.y;
  const dist = Math.hypot(dx, dy) || 1;
  if (e.haste > 0) e.haste -= DT;
  let speed = e.haste > 0 ? e.speed * HASTE_SPEED : e.speed;
  if (e.slow > 0) {
    e.slow -= DT;
    speed *= SLOWED_SPEED;
  }
  if (e.affix && updateAffix(world, e, dx, dy, dist)) return;
  if (e.phase === "march") updateMarch(world, e, e.slow > 0 ? SLOWED_SPEED : 1);
  else behave(world, e, dx, dy, dist, speed);
}

/** The kinds that move by a module of their stage's own. */
const OWN_MOVES = { ...FOUNDRY_MOVES, ...KIN_MOVES };

function behave(world: World, e: Enemy, dx: number, dy: number, dist: number, speed: number): void {
  const own = OWN_MOVES[e.kind];
  if (own) return own(world, e, dx, dy, dist, speed);
  switch (e.kind) {
    case "dart":
      updateDart(e, dx, dy, dist, speed);
      break;
    case "spitter":
      updateSpitter(world, e, dx, dy, dist, speed);
      break;
    case "herald":
      updateHerald(e, dx, dy, dist, speed);
      break;
    case "blinker":
      updateBlinker(world, e, dx, dy, dist, speed);
      break;
    case "burster":
      updateBurster(world, e, dx, dy, dist, speed);
      break;
    case "siphon":
      updateSiphon(world, e, dx, dy, dist, speed);
      break;
    default:
      if (dist > 2) moveAlong(e, dx / dist, dy / dist, speed);
  }
}

/** A swarm event's straight run; afterwards it chases like any other. */
function updateMarch(world: World, e: Enemy, pace: number): void {
  moveAlong(e, e.dirX, e.dirY, e.speed * pace);
  e.phaseT -= DT;
  if (e.phaseT > 0) return;
  e.speed = ENEMY_KINDS[e.kind].speed * speedScale(world.time, world.rules.bossAt) * ruleNow(world, "enemySpeed");
  setPhase(e, "chase", 1);
}

function rebuildGrid(world: World): void {
  const { enemies, grid } = world;
  grid.clear();
  for (let i = 0; i < enemies.count; i++) {
    const e = enemies.items[i];
    grid.insert(i, e.x, e.y);
  }
}

/** Overlap checks per enemy per tick, so a dense pile stays cheap. */
const MAX_PUSHES = 8;

/** Soft push so the swarm spreads out instead of stacking on one point. */
function separate(world: World): void {
  const { enemies, grid } = world;
  for (let i = 0; i < enemies.count; i++) {
    const a = enemies.items[i];
    // Elites shoulder through the crowd rather than being shoved by it.
    if (anchored(a) || a.elite) continue;
    const n = grid.query(a.x, a.y, a.radius * 2);
    let pushes = 0;
    for (let k = 0; k < n && pushes < MAX_PUSHES; k++) {
      const j = grid.found[k];
      if (j !== i && pushAway(a, enemies.items[j], i)) pushes++;
    }
  }
}

/** Moves `a` out of an overlap with `b`. False if there was none to resolve. */
function pushAway(a: Enemy, b: Enemy, index: number): boolean {
  if (b.kind === "boss") return false;
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const min = a.radius + b.radius;
  const d2 = dx * dx + dy * dy;
  if (d2 >= min * min) return false;
  const d = Math.sqrt(d2);
  // Exactly stacked: split them along a direction that depends on the index.
  const nx = d > 0 ? dx / d : Math.cos(index);
  const ny = d > 0 ? dy / d : Math.sin(index);
  const push = (min - d) * 0.25;
  a.x = clampToArena(a.x + nx * push, a.radius);
  a.y = clampToArena(a.y + ny * push, a.radius);
  return true;
}

export function damagePlayerOnContact(world: World): void {
  const { enemies, grid, player } = world;
  if (player.invuln > 0) return;
  const n = grid.query(player.x, player.y, player.radius + MAX_ENEMY_RADIUS);
  for (let k = 0; k < n; k++) {
    const e = enemies.items[grid.found[k]];
    if (e.dead || e.kind === "boss") continue;
    if (touches(e, player.x, player.y, player.radius)) {
      hurtPlayer(world, e.damage, contactSource(e));
      return;
    }
  }
  const boss = world.bosses.find((b) => !b.dead && touches(b, player.x, player.y, player.radius));
  if (boss) hurtPlayer(world, boss.damage, "boss contact");
}
