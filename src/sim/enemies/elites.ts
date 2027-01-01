/** Elites arrive on a timer, each with a type; each leaves a chest (chests.ts). */
import { ARENA_HALF, ELITE_GAP_MAX, ELITE_GAP_MIN } from "../constants.ts";
import { bossDue } from "../endless.ts";
import { hpScale } from "../scaling.ts";
import type { EnemyKind, World } from "../types.ts";
import { type Affix, affixCodes, AFFIXES, clash, ENDLESS_DAMAGE } from "./affix-info.ts";
import { fits, giveAffix } from "./affixes.ts";
import { addEnemy, makeElite } from "./enemy-core.ts";
import { pickKind } from "./spawner.ts";

/** Just past the view, so the arrow has a moment to announce it. */
const SPAWN_DISTANCE = 880;
/** Elites are drawn from the kinds this far ahead, so they also preview what is coming. */
const KIND_LEAD = 120;
/** None this close to the boss: its chest would come too late to matter. */
const LAST_CALL = 30;
/** From here on two sometimes arrive together, this often. */
export const PAIR_FROM = 300;
const PAIR_CHANCE = 0.3;
/** Weapons only grow, so from here elites get tougher than the swarm does, by up to this much at FULL. */
const TOUGHER_FROM = 180;
const TOUGHER_FULL = 420;
const TOUGHER = 0.3;

/** Whether it can go with all of these: none of them again, and nothing that clashes with one. */
const goesWith = (affix: Affix, others: readonly Affix[]): boolean =>
  !others.some((other) => affix === other || clash(affix, other));

/** A type for a new elite, preferring one no living elite has. `beside` are the ones it mustn't repeat. */
export function pickAffix(world: World, kind: EnemyKind, roll: number, beside: readonly Affix[] = []): Affix | null {
  const open = AFFIXES.filter((a) => fits(a, kind, world.time) && goesWith(a, beside));
  const { items, count } = world.enemies;
  const living = new Set<Affix | null>();
  for (let i = 0; i < count; i++) if (items[i].elite && !items[i].dead) living.add(items[i].affix).add(items[i].affix2);
  const fresh = open.filter((a) => !living.has(a));
  const from = fresh.length > 0 ? fresh : open;
  return from[Math.floor(roll * from.length)] ?? null;
}

/**
 * The second type from Threat 9. Early on a kind may have only one type open, and then the next one to
 * join the run comes early.
 */
function secondAffix(world: World, kind: EnemyKind, beside: readonly Affix[]): Affix | null {
  const picked = pickAffix(world, kind, world.rng.affix.next(), beside);
  return picked ?? AFFIXES.find((a) => fits(a, kind, Infinity) && goesWith(a, beside)) ?? null;
}

/** One elite, in from the side `angle` points to. Returns its types. */
function arrive(world: World, kind: EnemyKind, angle: number, beside: readonly Affix[]): Affix[] {
  const { x, y } = world.player;
  let dx = Math.cos(angle) * SPAWN_DISTANCE;
  let dy = Math.sin(angle) * SPAWN_DISTANCE;
  if (Math.abs(x + dx) > ARENA_HALF) dx = -dx;
  if (Math.abs(y + dy) > ARENA_HALF) dy = -dy;
  const affix = pickAffix(world, kind, world.rng.affix.next(), beside);
  const affix2 = world.rules.twinElites && affix ? secondAffix(world, kind, [...beside, affix]) : null;
  const e = addEnemy(world, kind, x + dx, y + dy, hpScale(world.time, world.rules.bossAt));
  if (!e) return [];
  makeElite(e);
  if (world.endless) e.damage *= ENDLESS_DAMAGE;
  const late = Math.min(1, Math.max(0, (world.time - TOUGHER_FROM) / (TOUGHER_FULL - TOUGHER_FROM)));
  e.hp = e.maxHp = e.maxHp * (1 + TOUGHER * late);
  if (affix) giveAffix(e, affix, affix2);
  world.events.push("elite", e.x, e.y, affixCodes(affix, affix2), e.kind);
  return [affix, affix2].filter((a) => a !== null);
}

export function updateElites(world: World): void {
  if (world.bossSpawned || world.time < world.nextElite || world.time > bossDue(world) - LAST_CALL) return;
  const rng = world.rng.elite;
  const angle = rng.range(0, Math.PI * 2);
  const kind = pickKind(world.time + KIND_LEAD, rng.next(), world.loadout.stage, world.rules.bossAt);
  world.nextElite = world.time + rng.range(ELITE_GAP_MIN, ELITE_GAP_MAX) * world.rules.eliteGap;
  const first = arrive(world, kind, angle, []);
  // A partner rolls on the types' own stream, so the timer's rolls stay the same with or without it.
  const own = world.rng.affix;
  if (world.time < PAIR_FROM || own.next() >= PAIR_CHANCE) return;
  const other = pickKind(world.time + KIND_LEAD, own.next(), world.loadout.stage, world.rules.bossAt);
  arrive(world, other, angle + own.range(0.6, 1.4) * Math.PI, first);
}
