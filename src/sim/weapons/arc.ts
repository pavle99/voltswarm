import { cooldown, damageEnemy } from "../combat.ts";
import type { Enemy, World, WeaponState } from "../types.ts";
import { ground, holdGrounded } from "./arc-grounding.ts";
import { updateFaraday } from "./faraday.ts";

const RANGE = 340;
const JUMP = 185;

export function arcStats(level: number) {
  return { damage: 14 + 18 * (level - 1), targets: 2 + level, cooldown: 1.15 - 0.08 * (level - 1) };
}

/** The boss, unless there is none, it is dead or this bolt has hit it. */
function unstruckBoss(world: World, hit: Set<number>): Enemy | null {
  const boss = world.boss;
  return boss && !boss.dead && !hit.has(boss.id) ? boss : null;
}

/** Closest living enemy within range that this bolt has not hit yet. */
function nearest(world: World, x: number, y: number, range: number, hit: Set<number>): Enemy | null {
  const n = world.grid.query(x, y, range);
  let best: Enemy | null = null;
  let bestD = range * range;
  for (let k = 0; k < n; k++) {
    const e = world.enemies.items[world.grid.found[k]];
    if (e.dead || hit.has(e.id)) continue;
    const d = (e.x - x) ** 2 + (e.y - y) ** 2;
    if (d < bestD) {
      best = e;
      bestD = d;
    }
  }
  // The boss is large, so measure to its edge.
  const boss = unstruckBoss(world, hit);
  if (boss) {
    const edge = Math.max(0, Math.hypot(boss.x - x, boss.y - y) - boss.radius);
    if (edge < range && (!best || edge * edge < bestD)) return boss;
  }
  return best;
}

const hit = new Set<number>();

/** Stormweb: very many enemies, each hit lightly and slowed. */
export const WEB = { damage: 20, targets: 56, forks: 3, cooldown: 0.56, slow: 0.3 };
/** Struck enemies still waiting to fork. */
const web: Enemy[] = [];
/** For each of them, which of the first enemy's forks it hangs from; -1 for that one itself. */
const branch: number[] = [];

/** The chain ends once on each of the web's main branches: on the last enemy left standing there. */
function groundTips(world: World, weapon: WeaponState): void {
  const tips: Enemy[] = [];
  web.forEach((e, i) => {
    if (i > 0 && !e.dead) tips[branch[i]] = e;
  });
  for (const tip of tips) ground(world, weapon, tip);
}

/** Every struck enemy passes the charge on, so the bolt spreads as a tree. */
function updateWeb(world: World, weapon: WeaponState): void {
  const targets = WEB.targets + 2 * world.stats.extraProjectiles;
  const damage = WEB.damage * weapon.boost;
  const { x, y } = world.player;
  hit.clear();
  web.length = 0;
  branch.length = 0;
  const strike = (fromX: number, fromY: number, e: Enemy) => {
    world.events.push("arc", fromX, fromY, 0, "stormweb", e.x, e.y);
    hit.add(e.id);
    web.push(e);
    e.slow = WEB.slow;
    damageEnemy(world, e, damage, "arc");
  };
  const first = nearest(world, x, y, RANGE, hit);
  if (first) {
    world.events.push("fire", x, y, 0, "arc");
    strike(x, y, first);
    branch.push(-1);
  }
  for (let i = 0; i < web.length; i++) {
    const from = web[i];
    for (let f = 0; f < WEB.forks && hit.size < targets; f++) {
      const e = nearest(world, from.x, from.y, JUMP, hit);
      if (!e) break;
      strike(from.x, from.y, e);
      branch.push(i === 0 ? f : branch[i]);
    }
  }
  groundTips(world, weapon);
  weapon.timer = first ? cooldown(world, WEB.cooldown) : 0.1;
}

/**
 * Thunderhead: hammers one enemy, harder with every strike in a row (up to maxRamp of them),
 * with a few weak sparks to its neighbours.
 */
export const STORM = {
  damage: 30,
  cooldown: 0.34,
  range: 420,
  ramp: 0.1,
  maxRamp: 10,
  splash: 20,
  splashDamage: 80,
};

/** The boss, if it is alive and its edge is within Thunderhead's range. */
function stormBoss(world: World, x: number, y: number): Enemy | null {
  const boss = world.boss;
  return boss && !boss.dead && Math.hypot(boss.x - x, boss.y - y) - boss.radius < STORM.range ? boss : null;
}

/** More health wins; among equals the lower rank does. */
function outranks(e: Enemy, rank: number, best: Enemy | null, bestRank: number): boolean {
  return !best || e.maxHp > best.maxHp || (e.maxHp === best.maxHp && rank < bestRank);
}

/** The boss if in range, else the enemy with the most health; ties stay on the current one, then go to the nearest. */
function toughest(world: World, x: number, y: number, current: number | undefined): Enemy | null {
  const boss = stormBoss(world, x, y);
  if (boss) return boss;
  const { enemies, grid } = world;
  const n = grid.query(x, y, STORM.range);
  let best: Enemy | null = null;
  let bestD = Infinity;
  for (let k = 0; k < n; k++) {
    const e = enemies.items[grid.found[k]];
    if (e.dead || e.kind === "boss") continue;
    const d = (e.x - x) ** 2 + (e.y - y) ** 2;
    if (d >= STORM.range * STORM.range) continue;
    const rank = e.id === current ? -1 : d;
    if (outranks(e, rank, best, bestD)) {
      best = e;
      bestD = rank;
    }
  }
  return best;
}

function updateThunderhead(world: World, weapon: WeaponState): void {
  const { x, y } = world.player;
  const e = toughest(world, x, y, weapon.target);
  if (!e) {
    weapon.target = undefined;
    weapon.timer = 0.1;
    return;
  }
  weapon.ramp = e.id === weapon.target ? Math.min(STORM.maxRamp, (weapon.ramp ?? 0) + 1) : 0;
  weapon.target = e.id;
  const damage = STORM.damage * (1 + STORM.ramp * weapon.ramp) * weapon.boost;
  world.events.push("fire", x, y, 0, "arc");
  // The value is how far the ramp has built, for the look of the bolt.
  world.events.push("arc", x, y, weapon.ramp / STORM.maxRamp, "thunderhead", e.x, e.y);
  hit.clear();
  hit.add(e.id);
  damageEnemy(world, e, damage, "arc");
  // The chain ends on the last spark, or on the hammered enemy if it has no neighbours.
  let last = e;
  for (let i = 0; i < STORM.splash + world.stats.extraProjectiles; i++) {
    const near = nearest(world, e.x, e.y, JUMP, hit);
    if (!near) break;
    hit.add(near.id);
    world.events.push("arc", e.x, e.y, 0, "arc", near.x, near.y);
    damageEnemy(world, near, STORM.splashDamage * weapon.boost, "arc");
    if (!near.dead) last = near;
  }
  ground(world, weapon, last);
  weapon.timer = cooldown(world, STORM.cooldown);
}

/** Chain lightning: strikes the nearest enemy, then jumps between neighbours. */
export function updateArc(world: World, weapon: WeaponState): void {
  holdGrounded(world);
  if (weapon.evolved === "faraday") return updateFaraday(world, weapon);
  if (weapon.timer > 0) return;
  if (weapon.evolved === "stormweb") return updateWeb(world, weapon);
  if (weapon.evolved === "thunderhead") return updateThunderhead(world, weapon);
  const stats = arcStats(weapon.level);
  const targets = stats.targets + world.stats.extraProjectiles;
  hit.clear();
  let x = world.player.x;
  let y = world.player.y;
  let range = RANGE;
  let last: Enemy | null = null;
  for (let i = 0; i < targets; i++) {
    const e = nearest(world, x, y, range, hit);
    if (!e) break;
    if (i === 0) world.events.push("fire", x, y, 0, "arc");
    world.events.push("arc", x, y, 0, "arc", e.x, e.y);
    hit.add(e.id);
    x = e.x;
    y = e.y;
    range = JUMP;
    damageEnemy(world, e, stats.damage * weapon.boost, "arc");
    if (!e.dead) last = e;
  }
  ground(world, weapon, last);
  // Nothing in range: look again shortly.
  weapon.timer = hit.size > 0 ? cooldown(world, stats.cooldown) : 0.1;
}
