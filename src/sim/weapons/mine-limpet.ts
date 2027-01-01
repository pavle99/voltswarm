/** Limpet's charges: they leap onto tough enemies, ride along and blow up together. */
import { damageEnemy } from "../combat.ts";
import type { Enemy, World } from "../types.ts";
import { bossInReach, distanceInReach } from "./focus.ts";
import { pull } from "./lodestone.ts";
import { blastAt, leaveBlast } from "./mine-blast.ts";
import { fly, enterPhase, type Mine } from "./mine-state.ts";

export interface LimpetStats {
  fuse: number;
  hop: number;
  splash: number;
  stack: number;
  most: number;
}

const LEAP_SECONDS = 0.28;
/** Where on its host a charge sits, as a share of the host's radius. */
const SEAT = 0.75;
const GOLDEN_ANGLE = 2.399963;

/** Damage already on its way to each enemy, by id. */
const bound = new Map<number, number>();

/** Adds up what the charges in play will do to their hosts. */
export function tallyCharges(world: World): void {
  bound.clear();
  const { items, count } = world.mines;
  for (let i = 0; i < count; i++) if (items[i].host >= 0) bind(world, items[i].host, items[i].damage);
}

function bind(world: World, id: number, damage: number): void {
  bound.set(id, (bound.get(id) ?? 0) + damage * world.stats.damageMul);
}

/**
 * A boss if one is in reach, else the enemy with the most health to start with that the charges
 * on it won't kill yet; the nearest among equals. Call tallyCharges first.
 */
export function pickHost(world: World, x: number, y: number, reach: number): Enemy | null {
  const boss = bossInReach(world, x, y, reach);
  if (boss) return boss;
  let best: Enemy | null = null;
  let bestDistance = Infinity;
  for (let i = 0; i < world.enemies.count; i++) {
    const e = world.enemies.items[i];
    if (best && e.maxHp < best.maxHp) continue;
    const d = distanceInReach(e, x, y, reach);
    if (d < 0) continue;
    if ((bound.get(e.id) ?? 0) >= e.hp + e.shield || (best && e.maxHp === best.maxHp && d >= bestDistance)) continue;
    best = e;
    bestDistance = d;
  }
  return best;
}

/** Sends a charge from where it is to `host`. `seat` spreads charges round the host. */
export function leapTo(world: World, m: Mine, host: Enemy, seat: number): void {
  const angle = seat * GOLDEN_ANGLE;
  m.host = host.id;
  m.offX = Math.cos(angle) * host.radius * SEAT;
  m.offY = Math.sin(angle) * host.radius * SEAT;
  m.fromX = m.x;
  m.fromY = m.y;
  enterPhase(m, "leap", LEAP_SECONDS);
  bind(world, host.id, m.damage);
}

const hosts = new Map<number, Enemy | null>();

/** Looks up every charge's host. Enemies change places in their pool, so this is done anew each tick. */
export function findHosts(world: World): void {
  const { mines, enemies } = world;
  hosts.clear();
  for (let i = 0; i < mines.count; i++) if (mines.items[i].host >= 0) hosts.set(mines.items[i].host, null);
  if (hosts.size === 0) return;
  for (let i = 0; i < enemies.count; i++)
    if (hosts.has(enemies.items[i].id)) hosts.set(enemies.items[i].id, enemies.items[i]);
}

/** Blows up a charge together with every other one stuck to the same enemy. */
export function setOffCharges(world: World, stats: LimpetStats, first: Mine): void {
  const { items, count } = world.mines;
  const host = hosts.get(first.host);
  let charges = 1;
  let damage = first.damage;
  for (let i = 0; i < count; i++) {
    const m = items[i];
    if (m === first || m.phase !== "stuck" || m.host !== first.host) continue;
    charges++;
    damage += m.damage;
    m.phase = "gone";
    m.host = -1;
  }
  damage *= 1 + stats.stack * Math.min(charges - 1, stats.most);
  let radius = first.blast;
  let spare = -1;
  if (host && !host.dead && first.phase === "stuck") {
    // From the middle of the host, so the blast clears its body however big it is.
    first.x = host.x;
    first.y = host.y;
    radius += host.radius;
    spare = host.id;
    damageEnemy(world, host, damage, "mines");
  }
  leaveBlast(world, first, radius);
  blastAt(world, first.x, first.y, radius, damage * stats.splash, spare);
}

/** Its host is gone: one more leap if there is someone else close by, else it goes off here. */
function dropOff(world: World, stats: LimpetStats, m: Mine): void {
  m.host = -1;
  tallyCharges(world);
  const next = m.hops === 0 ? pickHost(world, m.x, m.y, stats.hop) : null;
  if (next) {
    m.hops++;
    leapTo(world, m, next, m.look);
    hosts.set(next.id, next);
    return;
  }
  leaveBlast(world, m, m.blast);
  blastAt(world, m.x, m.y, m.blast, m.damage * stats.splash);
}

/** Lodestone on a stuck charge: it pulls as its fuse ends. One charge a host, or a stack would pull harder. */
function drag(world: World, m: Mine, wait: number): void {
  if (m.phase !== "stuck" || m.t > wait) return;
  const { items, count } = world.mines;
  for (let i = 0; i < count; i++) {
    const other = items[i];
    if (other === m) break;
    if (other.phase === "stuck" && other.host === m.host && other.t <= wait) return;
  }
  pull(world, m.x, m.y, m.blast);
}

/** One tick of a leaping or stuck charge. `wait` is how long it pulls before it blows, 0 for not at all. */
export function ride(world: World, stats: LimpetStats, m: Mine, wait: number): void {
  const host = hosts.get(m.host);
  if (!host || host.dead) {
    dropOff(world, stats, m);
    return;
  }
  const x = host.x + m.offX;
  const y = host.y + m.offY;
  if (m.phase === "leap") {
    fly(m, x, y);
    if (m.t <= 0) enterPhase(m, "stuck", stats.fuse);
    return;
  }
  m.x = x;
  m.y = y;
  drag(world, m, wait);
  if (m.t <= 0) setOffCharges(world, stats, m);
}
