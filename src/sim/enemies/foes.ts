/** Behaviour of the late-run enemies: the spitter, the herald and the cluster. */
import { DT, VIEW_HEIGHT } from "../constants.ts";
import { markOf } from "../decoy/lure.ts";
import { ruleNow } from "../meta/threat.ts";
import { damageScale, hpScale } from "../scaling.ts";
import { tagShot } from "../shot-source.ts";
import type { Enemy, World } from "../types.ts";
import { anchored, addEnemy, moveAlong, setPhase } from "./enemy-core.ts";

/** A spitter backs off inside the first distance, closes in beyond the second, and circles between. */
const KEEP_NEAR = 380;
const KEEP_FAR = 500;
/** Close enough to open fire. Wider than the view is tall, so it also has to be in sight. */
export const FIRE_RANGE = 540;
/** How far above or below the player a spitter is still in plain sight, clear of the XP bar along the top. */
export const SIGHT_Y = VIEW_HEIGHT / 2 - 60;
const AIM_SECONDS = 0.6;
/** Long, so a weak build that leaves spitters alive isn't buried in shots. A strong one mostly meets first shots. */
const AIM_PAUSE = 5;
const SPIT_SPEED = 260;
const SPIT_DAMAGE = 7;

function keepDistance(e: Enemy, nx: number, ny: number, dist: number, speed: number): void {
  if (dist > KEEP_FAR) moveAlong(e, nx, ny, speed);
  else if (dist < KEEP_NEAR) moveAlong(e, -nx, -ny, speed);
  else {
    const turn = e.id % 2 === 0 ? 1 : -1;
    moveAlong(e, -ny * turn, nx * turn, speed * 0.5);
  }
}

/**
 * It aims where the player was when the windup began, so stepping aside dodges it. It never fires
 * from off screen: out of sight it closes in, and a player who flees that far spoils the shot.
 */
export function updateSpitter(world: World, e: Enemy, dx: number, dy: number, dist: number, speed: number): void {
  e.phaseT -= DT;
  const nx = dx / dist;
  const ny = dy / dist;
  const inSight = Math.abs(dy) < SIGHT_Y;
  switch (e.phase) {
    case "aim":
      if (e.phaseT <= 0) {
        if (!inSight) return setPhase(e, "chase", 0);
        spit(world, e);
        setPhase(e, "recover", 0.4);
      }
      break;
    case "recover":
      if (e.phaseT <= 0) setPhase(e, "chase", AIM_PAUSE);
      break;
    default:
      // One lured by a decoy does not back away from it: that would take it out of the lure and in again.
      const apart = markOf(world, e) === world.player ? dist : Math.max(dist, KEEP_NEAR);
      keepDistance(e, nx, ny, inSight ? apart : Infinity, speed);
      if (e.phaseT <= 0 && dist < FIRE_RANGE && inSight) {
        e.dirX = nx;
        e.dirY = ny;
        setPhase(e, "aim", AIM_SECONDS);
      }
  }
}

function spit(world: World, e: Enemy): void {
  const s = world.shots.acquire();
  if (!s) return;
  s.vx = e.dirX * SPIT_SPEED;
  s.vy = e.dirY * SPIT_SPEED;
  s.x = s.px = e.x + e.dirX * e.radius;
  s.y = s.py = e.y + e.dirY * e.radius;
  s.radius = 7;
  s.damage = SPIT_DAMAGE * damageScale(world.time, world.rules.bossAt) * ruleNow(world, "enemyDamage");
  s.life = 2.6;
  s.near = 0;
  s.dead = false;
  tagShot(s, "spitter shot");
  world.events.push("spit", s.x, s.y);
}

export const HERALD_RADIUS = 170;
export const HASTE_SPEED = 1.3;
/** Seconds the boost outlasts the aura, so the edge doesn't flicker. */
const HASTE_SECONDS = 0.25;
/** It stays back among the swarm it is driving on. */
const HERALD_KEEP = 230;

export function updateHerald(e: Enemy, dx: number, dy: number, dist: number, speed: number): void {
  if (dist > HERALD_KEEP) moveAlong(e, dx / dist, dy / dist, speed);
}

/** Speeds up everything near each herald. Needs a freshly built grid. */
export function spreadHaste(world: World): void {
  const { enemies, grid } = world;
  for (let i = 0; i < enemies.count; i++) {
    const herald = enemies.items[i];
    if (herald.kind !== "herald" || herald.dead) continue;
    const n = grid.query(herald.x, herald.y, HERALD_RADIUS);
    for (let k = 0; k < n; k++) {
      const e = enemies.items[grid.found[k]];
      if (e.kind === "herald" || anchored(e)) continue;
      if ((e.x - herald.x) ** 2 + (e.y - herald.y) ** 2 < HERALD_RADIUS * HERALD_RADIUS) e.haste = HASTE_SECONDS;
    }
  }
}

export const CLUSTER_SHARDS = 3;

/** A dead cluster breaks into shards, spread around where it was. */
export function splitCluster(world: World, x: number, y: number): void {
  for (let i = 0; i < CLUSTER_SHARDS; i++) {
    const a = (i / CLUSTER_SHARDS) * Math.PI * 2 + x;
    addEnemy(world, "shard", x + Math.cos(a) * 24, y + Math.sin(a) * 24, hpScale(world.time, world.rules.bossAt));
  }
}
