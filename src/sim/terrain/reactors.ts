/**
 * Reactors. Kills nearby charge one; once full, touching it lights a fuse, which draws the swarm in,
 * and it blows up over a wide circle that takes a share of the swarm's health and hurts the player
 * too. Then it recovers.
 */
import { damageEnemy } from "../combat.ts";
import { DT } from "../constants.ts";
import { airborne } from "../dash.ts";
import { anchored } from "../enemies/enemy-core.ts";
import { ruleNow } from "../meta/threat.ts";
import { eachNear } from "../near.ts";
import { hurtPlayer } from "../player.ts";
import { damageScale } from "../scaling.ts";
import type { Enemy, World } from "../types.ts";
import { pushOut } from "./cover.ts";
import { BLAST_RADIUS, FUSE_SECONDS, touch } from "./fuse.ts";
import type { Reactor } from "./terrain-state.ts";

const CHARGE_RADIUS = 700;
/** Nothing charges before this: the first kills come long before there is a crowd worth blowing up. */
export const WAKE_SECONDS = 90;
/** Kills it takes at the start, and one more for every this many seconds of the run. */
const CHARGE_KILLS = 25;
const SECONDS_PER_KILL = 8;
export const RECOVER_SECONDS = 20;
/** While the fuse burns, enemies this close are drawn in this fast, and stop short of the middle. */
const PULL_RADIUS = 750;
/** How far the pull carries an enemy over a whole fuse, so a longer one draws in no more of them. */
const PULL_DISTANCE = 285;
const PULL_STOP = 60;
/** Shares of full health. A boss and the Reaver take theirs through their own limits. */
const SHARES = { swarm: 0.9, elite: 0.12, boss: 0.03, reaver: 0.06 };
const BLAST_DAMAGE = 16;

const share = (e: Enemy): number => {
  if (e.kind === "boss" || e.kind === "reaver") return SHARES[e.kind];
  return e.elite ? SHARES.elite : SHARES.swarm;
};

/** Counts this tick's dead around it, before they are removed. */
function feed(world: World, r: Reactor): void {
  if (world.time < WAKE_SECONDS) return;
  const need = CHARGE_KILLS + world.time / SECONDS_PER_KILL;
  const { enemies } = world;
  for (let i = 0; i < enemies.count; i++) {
    const e = enemies.items[i];
    if (e.dead && e.hp <= 0 && (e.x - r.x) ** 2 + (e.y - r.y) ** 2 < CHARGE_RADIUS ** 2) r.charge += 1 / need;
  }
  if (r.charge < 1) return;
  r.charge = 1;
  r.phase = "ready";
  world.events.push("reactorReady", r.x, r.y);
}

/** Draws the swarm in. Elites, bosses and the Reaver are too heavy for it. */
function pull(world: World, r: Reactor): void {
  eachNear(world, r.x, r.y, PULL_RADIUS, (e) => {
    const dx = r.x - e.x;
    const dy = r.y - e.y;
    const d = Math.hypot(dx, dy);
    if (e.dead || e.elite || anchored(e) || d <= PULL_STOP || d > PULL_RADIUS) return;
    const step = Math.min(d - PULL_STOP, (PULL_DISTANCE / FUSE_SECONDS) * DT);
    e.x += (dx / d) * step;
    e.y += (dy / d) * step;
    pushOut(world.terrain, e, e.radius);
  });
}

/** What the blast killed, and what died while it drew the swarm in, sends its gems to the ship. */
function gather(world: World, r: Reactor): void {
  const { gems } = world;
  for (let i = 0; i < gems.count; i++) {
    const g = gems.items[i];
    if (Math.hypot(g.x - r.x, g.y - r.y) < BLAST_RADIUS) g.pulled = true;
  }
}

function blow(world: World, r: Reactor): void {
  r.phase = "spent";
  r.timer = RECOVER_SECONDS;
  r.charge = 0;
  world.events.push("reactorBlast", r.x, r.y, BLAST_RADIUS);
  eachNear(world, r.x, r.y, BLAST_RADIUS, (e) => {
    if (e.dead || Math.hypot(e.x - r.x, e.y - r.y) > BLAST_RADIUS + e.radius) return;
    damageEnemy(world, e, e.maxHp * share(e), "reactor", 0, 0, false);
  });
  gather(world, r);
  const p = world.player;
  if (!airborne(world) && Math.hypot(p.x - r.x, p.y - r.y) < BLAST_RADIUS)
    hurtPlayer(
      world,
      BLAST_DAMAGE * damageScale(world.time, world.rules.bossAt) * ruleNow(world, "enemyDamage"),
      "reactor blast",
    );
}

/** Counts down a fuse or a recovery. */
function wait(world: World, r: Reactor): void {
  if (r.phase === "fuse") pull(world, r);
  r.timer -= DT;
  if (r.timer > 0) return;
  r.timer = 0;
  if (r.phase === "fuse") blow(world, r);
  else r.phase = "idle";
}

/** Late in the tick, when everything that can kill has had its turn. */
export function updateReactors(world: World): void {
  const { player: p, terrain } = world;
  for (const r of terrain.reactors) {
    if (r.phase === "idle") feed(world, r);
    else if (r.phase === "ready") touch(world, r, p.px, p.py, p.x, p.y);
    else wait(world, r);
  }
}
