/**
 * A player stand-in for headless runs. It steers away from whatever is about to hurt, drifts
 * towards loot, and takes upgrades by a fixed preference. It is much worse than a person at
 * reading a crowd, so compare its results with each other, not with your own.
 */
import { ARENA_HALF, DT } from "../../src/sim/constants.ts";
import { dashCooldown } from "../../src/sim/dash.ts";
import { EVOLUTION_PASSIVE, EVOLUTIONS } from "../../src/sim/evolutions.ts";
import { burstRadius, FUSE_SECONDS } from "../../src/sim/rift.ts";
import { canPay } from "../../src/sim/sites.ts";
import { CLEAVE_HALF_WIDTH, cleaveSpokes, COLLAPSE_RADIUS } from "../../src/sim/sunderer.ts";
import type { Enemy, EvolutionId, Input, Offer, PassiveId, WeaponId, World } from "../../src/sim/types.ts";

export interface BotOptions {
  /** Forms to aim for, one per weapon at most. Others get one of the two at random per seed. */
  evolve: readonly EvolutionId[];
  /** Whether to go for shrines, zones and the split. */
  events: boolean;
}

/** Ticks between decisions. */
export const THINK_EVERY = 6;
/** Only enemies this close can matter before the next decision or two. */
const SIGHT = 260;
const HEADINGS = Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * Math.PI * 2;
  return { x: Math.cos(a), y: Math.sin(a) };
});
const MOVES = [{ x: 0, y: 0 }, ...HEADINGS];
/** Seconds ahead at which a move is judged. */
const HORIZONS = [0.15, 0.35, 0.6];

const near: Enemy[] = [];

/** Distance from a point to the ray that starts at (x, y) along the unit (dx, dy). */
function fromRay(px: number, py: number, x: number, y: number, dx: number, dy: number, length: number): number {
  const along = Math.min(length, Math.max(0, (px - x) * dx + (py - y) * dy));
  return Math.hypot(px - x - dx * along, py - y - dy * along);
}

/** How bad it is to be at (x, y) in `t` seconds. */
function danger(world: World, x: number, y: number, t: number): number {
  const r = world.player.radius;
  let total = 0;
  for (const e of near) {
    const dx = x - e.x;
    const dy = y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    // Enemies keep coming while we move.
    const gap = d - e.radius - r - (e.phase === "chase" ? e.speed * t : 0);
    total += (e.damage * 40) / (Math.max(gap, 2) + 12) ** 1.6;
    if (e.phase === "windup" || e.phase === "lunge") {
      if (fromRay(x, y, e.x, e.y, e.dirX, e.dirY, 320) < e.radius + r + 15) total += 25;
    } else if (e.phase === "fuse") {
      if (d < burstRadius(e) + r + 10) total += 40 * Math.max(0.2, 1 - e.phaseT / FUSE_SECONDS);
    }
  }
  const { shots, boss } = world;
  for (let i = 0; i < shots.count; i++) {
    const s = shots.items[i];
    const d = Math.hypot(x - s.x - s.vx * t, y - s.y - s.vy * t);
    if (d < s.radius + r + 30) total += (s.damage * (s.radius + r + 30 - d)) / 10;
  }
  if (boss && !boss.dead) {
    const d = Math.hypot(x - boss.x, y - boss.y);
    if (d < boss.radius + r + 90) total += (boss.radius + r + 90 - d) / 2;
    if (boss.phase === "chargeWindup" || boss.phase === "charge") {
      if (fromRay(x, y, boss.x, boss.y, boss.dirX, boss.dirY, 900) < boss.radius + r + 30) total += 60;
    } else if (boss.phase === "cleaveWindup" || boss.phase === "cleaveEcho") {
      const spokes = cleaveSpokes(boss);
      const base = Math.atan2(boss.dirY, boss.dirX);
      for (let i = 0; i < spokes; i++) {
        const a = base + (i / spokes) * Math.PI * 2;
        if (fromRay(x, y, boss.x, boss.y, Math.cos(a), Math.sin(a), 1400) < CLEAVE_HALF_WIDTH + r + 14) total += 50;
      }
    } else if (boss.phase === "collapse") {
      // Here (dirX, dirY) is the circle's centre.
      if (Math.hypot(x - boss.dirX, y - boss.dirY) < COLLAPSE_RADIUS + r + 12) total += 50;
    }
  }
  const wall = ARENA_HALF - 130 - Math.max(Math.abs(x), Math.abs(y));
  if (wall < 0) total += -wall / 6;
  return total;
}

/** The one spot worth walking to right now, and how much it is worth. */
function goal(world: World, options: BotOptions): { x: number; y: number; pull: number } | null {
  const { player: p, chests, pickups, gems, sites, boss } = world;
  let best: { x: number; y: number; pull: number } | null = null;
  let score = 0;
  const offer = (x: number, y: number, pull: number) => {
    const s = pull / (300 + Math.hypot(x - p.x, y - p.y));
    if (s > score) {
      score = s;
      best = { x, y, pull };
    }
  };
  for (let i = 0; i < chests.count; i++) offer(chests.items[i].x, chests.items[i].y, 6);
  for (let i = 0; i < pickups.count; i++) {
    const item = pickups.items[i];
    if (item.kind !== "heal" || p.hp < p.maxHp * 0.75) offer(item.x, item.y, item.kind === "heal" ? 7 : 3);
  }
  // A thinned sample is enough to find where the experience lies.
  for (let i = 0; i < gems.count; i += 1 + Math.floor(gems.count / 40)) offer(gems.items[i].x, gems.items[i].y, 2);
  if (options.events) {
    for (let i = 0; i < sites.count; i++) {
      const s = sites.items[i];
      const wanted =
        s.kind === "shrine"
          ? canPay(world) && p.hp > p.maxHp * 0.6
          : s.kind === "calm"
            ? p.hp < p.maxHp * 0.5
            : p.hp > p.maxHp * 0.5;
      if (wanted) offer(s.x, s.y, 9);
    }
  }
  // Weapons only reach so far: keep the boss in range.
  if (boss && !boss.dead && Math.hypot(boss.x - p.x, boss.y - p.y) > 260) offer(boss.x, boss.y, 20);
  return best;
}

export function steer(world: World, options: BotOptions): Input {
  const { player: p, enemies, stats } = world;
  near.length = 0;
  for (let i = 0; i < enemies.count; i++) {
    const e = enemies.items[i];
    if (e.kind !== "boss" && !e.dead && Math.abs(e.x - p.x) < SIGHT && Math.abs(e.y - p.y) < SIGHT) near.push(e);
  }
  const target = goal(world, options);
  let best = MOVES[0];
  let bestScore = Infinity;
  let bestDanger = 0;
  for (const move of MOVES) {
    let risk = 0;
    for (const t of HORIZONS)
      risk += danger(world, p.x + move.x * stats.moveSpeed * t, p.y + move.y * stats.moveSpeed * t, t);
    let score = risk;
    if (target) {
      const dx = target.x - p.x;
      const dy = target.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      // Standing on the goal is the point of a site; otherwise reward heading there.
      score -= d < 30 ? (move === MOVES[0] ? target.pull : 0) : (target.pull * (move.x * dx + move.y * dy)) / d;
    }
    // Keep going the same way when nothing else matters, so it does not jitter.
    score -= 0.2 * (move.x * p.faceX + move.y * p.faceY);
    if (score < bestScore) {
      best = move;
      bestScore = score;
      bestDanger = risk;
    }
  }
  const dash = bestDanger > 30 && world.dash.cooldown <= DT && dashCooldown(world) > 0;
  return { x: best.x, y: best.y, dash };
}

/** The weapon the run is built around: the first wanted form's, else the one it started with. */
function mainWeapon(world: World, options: BotOptions): WeaponId {
  return options.evolve.length > 0 ? EVOLUTIONS[options.evolve[0]].weapon : world.loadout.weapon;
}

const PASSIVES: Record<PassiveId, number> = {
  overcharge: 50,
  capacitor: 45,
  splitter: 44,
  plating: 40,
  targeting: 30,
  thrusters: 28,
  breaker: 22,
  magnet: 20,
};

/** Both of a weapon's forms come up together: take the wanted one, else let the seed pick. */
function formRank(world: World, id: EvolutionId, options: BotOptions): number {
  const { weapon } = EVOLUTIONS[id];
  const wanted = options.evolve.find((e) => EVOLUTIONS[e].weapon === weapon);
  if (wanted) return wanted === id ? 1000 : 900;
  const even = world.seed.charCodeAt(world.seed.length - 1) % 2 === 0;
  const crowd = id === "stormweb" || id === "maelstrom" || id === "undertow" || id === "daybreak";
  return crowd === even ? 1000 : 900;
}

function rank(world: World, offer: Offer, options: BotOptions): number {
  const main = mainWeapon(world, options);
  switch (offer.kind) {
    case "evolution":
      return formRank(world, offer.id as EvolutionId, options);
    case "mythic":
      return 500;
    case "weapon": {
      if (offer.id === main) return 200;
      // A second weapon early, then finish what we have.
      return offer.isNew ? (world.weapons.length < 3 ? 70 : 10) : 60;
    }
    case "passive": {
      const id = offer.id as PassiveId;
      // The first level of a main weapon's matching passive unlocks its evolution.
      if (offer.isNew && id === EVOLUTION_PASSIVE[main]) return 180;
      return PASSIVES[id];
    }
    default:
      return 0;
  }
}

/** Index of the card to take. */
export function chooseCard(world: World, offers: readonly Offer[], options: BotOptions): number {
  let best = 0;
  for (let i = 1; i < offers.length; i++)
    if (rank(world, offers[i], options) > rank(world, offers[best], options)) best = i;
  return best;
}
