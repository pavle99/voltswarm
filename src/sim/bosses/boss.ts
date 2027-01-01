import { DT } from "../constants.ts";
import { bossDue, endlessGrowth, endlessOverrun, overloadAt } from "../endless.ts";
import { addEnemy, moveAlong, setPhase } from "../enemies/enemy-core.ts";
import { dropChest } from "../loot/chests.ts";
import { endlessBossDown } from "../meta/endless.ts";
import { hpScale } from "../scaling.ts";
import type { Boss, Enemy, StageId, World } from "../types.ts";
import { aim, chaseSeconds, stalk } from "./boss-chase.ts";
import { radialShot } from "./boss-shots.ts";
import { arrivals, type BossKind, enterFight, floorPlayed } from "./fight.ts";
import { tickGuard } from "./guard.ts";
import { updateMatriarch } from "./matriarch.ts";
import { updateSunderer } from "./sunderer.ts";
import { updateTurbine } from "./turbine.ts";

const SPAWN_DISTANCE = 700;
const CHARGE_SPEED = 720;
const CHARGE_WINDUP = 1;
const CHARGE_TIME = 0.95;
const NOVA_WINDUP = 1.1;
const NOVA_SHOTS = 20;
const SHOT_SPEED = 260;
const SHOT_DAMAGE = 14;

/** Health next to the Core's, and speed. */
const BODIES: Record<BossKind, { hp: number; speed: number }> = {
  core: { hp: 1, speed: 65 },
  // Her brood soaks up much of the damage.
  matriarch: { hp: 0.75, speed: 50 },
  sunderer: { hp: 1, speed: 60 },
  turbine: { hp: 1, speed: 60 },
};
/** Late builds melt a boss in seconds: enough health that both attacks and the second phase show. */
const STAGE_HP: Record<StageId, number> = { grid: 1, rift: 2.5, foundry: 2.5 };
/** Health of each of two bosses at once, times what it would have alone. Their fight takes that much longer too. */
const PAIR_HP: Record<StageId, number> = { grid: 1.9, rift: 1.2, foundry: 1.2 };
/** The same in endless, on any stage: a pair comes back every few minutes there, so it must not take as long. */
const ENDLESS_PAIR_HP = 1.2;
/** What the body of each does there, times what it would alone: both on the ship at once hurt like one boss. */
const ENDLESS_PAIR_BODY = 0.5;
/** Seconds before the first boss attacks, and how much longer the second one takes. */
const FIRST_ATTACK = 3;
const SECOND_LATER = 1.5;

function arrive(world: World, kind: BossKind, x: number, y: number, paired: boolean): Boss {
  let e = addEnemy(world, "boss", x, y);
  if (!e) {
    // Pool full: recycle a regular enemy. Bosses are never the first in it.
    world.enemies.release(0);
    e = addEnemy(world, "boss", x, y)!;
  }
  const { stage } = world.loadout;
  const body = BODIES[kind];
  e.speed = body.speed;
  e.hp = e.maxHp = e.maxHp * (STAGE_HP[stage] * body.hp) * world.rules.bossHp * endlessGrowth(world, "enemyHp");
  const pairHp = paired ? (world.endless ? ENDLESS_PAIR_HP : PAIR_HP[stage]) : undefined;
  e.hp = e.maxHp = e.maxHp * (pairHp ?? 1) * endlessOverrun(world);
  if (paired && world.endless) e.damage *= ENDLESS_PAIR_BODY;
  const boss = enterFight(world, e, kind, pairHp);
  world.events.push("bossSpawn", boss.x, boss.y);
  return boss;
}

/** Brings the boss, or both of them from two sides, always the ones with more room. */
export function spawnBoss(world: World): void {
  world.bossSpawned = true;
  const { x, y } = world.player;
  const inward = (v: number): number => (v > 0 ? v - SPAWN_DISTANCE : v + SPAWN_DISTANCE);
  const kinds = arrivals(world);
  const paired = kinds.length > 1;
  kinds.forEach((kind, i) => {
    const boss = arrive(world, kind, i === 0 ? inward(x) : x, i === 0 ? y : inward(y), paired);
    setPhase(boss, "chase", FIRST_ATTACK + i * SECOND_LATER);
  });
}

function fireNova(world: World, boss: Enemy): void {
  // Below half health the ring gets denser.
  const count = boss.hp < boss.maxHp / 2 ? NOVA_SHOTS + 8 : NOVA_SHOTS;
  const offset = world.rng.boss.range(0, Math.PI * 2);
  for (let i = 0; i < count; i++) {
    const a = offset + (i / count) * Math.PI * 2;
    if (!radialShot(world, boss.x, boss.y, boss.radius, a, SHOT_SPEED, SHOT_DAMAGE, 4, "boss shot")) break;
  }
}

/** Enemies called in when a shield goes up, around the boss. */
const GUARDS = 24;
const GUARD_RADIUS = 220;

/** The answer to losing a third of its health: help arrives and the next attack is immediate. */
function reinforce(world: World, boss: Boss): void {
  boss.fight.guard.broke = false;
  const offset = world.rng.boss.range(0, Math.PI * 2);
  for (let i = 0; i < GUARDS; i++) {
    const a = offset + (i / GUARDS) * Math.PI * 2;
    addEnemy(
      world,
      i % 3 === 0 ? "dart" : i % 8 === 1 ? "bulwark" : "drifter",
      boss.x + Math.cos(a) * GUARD_RADIUS,
      boss.y + Math.sin(a) * GUARD_RADIUS,
      hpScale(world.time, world.rules.bossAt),
    );
  }
  setPhase(boss, "chase", 0.2);
}

/** Further away than this a ring of shots hardly matters. */
const RING_REACH = 600;

function chase(world: World, boss: Boss): void {
  if (!stalk(world, boss)) return;
  const far = aim.dist > RING_REACH;
  const ringOnly = floorPlayed(world);
  if (ringOnly && far) return;
  // Too far to matter with a ring: dash instead.
  if (!ringOnly && (!boss.fight.second || far)) {
    boss.dirX = aim.x;
    boss.dirY = aim.y;
    setPhase(boss, "chargeWindup", CHARGE_WINDUP);
    boss.fight.second = true;
  } else {
    setPhase(boss, "novaWindup", NOVA_WINDUP);
    boss.fight.second = false;
  }
  world.events.push("bossWindup", boss.x, boss.y);
}

/**
 * Cycle: chase, then alternately a telegraphed dash or a telegraphed ring of
 * shots, each followed by a short pause.
 */
function updateCore(world: World, boss: Boss): void {
  boss.phaseT -= DT;
  const done = boss.phaseT <= 0;

  switch (boss.phase) {
    case "chase":
      chase(world, boss);
      break;
    case "chargeWindup":
      if (done) {
        setPhase(boss, "charge", CHARGE_TIME);
        world.events.push("bossAttack", boss.x, boss.y);
      }
      break;
    case "charge":
      moveAlong(boss, boss.dirX, boss.dirY, CHARGE_SPEED);
      if (done) setPhase(boss, "recover", 0.8);
      break;
    case "novaWindup":
      if (done) {
        fireNova(world, boss);
        world.events.push("bossAttack", boss.x, boss.y);
        setPhase(boss, "recover", 0.8);
      }
      break;
    default:
      if (done) setPhase(boss, "chase", chaseSeconds(world, boss, 2.2));
  }
}

const UPDATES: Record<BossKind, (world: World, boss: Boss) => void> = {
  core: updateCore,
  matriarch: updateMatriarch,
  sunderer: updateSunderer,
  turbine: updateTurbine,
};

export function updateBosses(world: World): void {
  if (!world.bossSpawned && world.time >= bossDue(world)) spawnBoss(world);
  for (const boss of world.bosses) {
    tickGuard(boss);
    if (boss.fight.guard.broke) reinforce(world, boss);
    UPDATES[boss.fight.kind](world, boss);
  }
}

/** Takes the fallen off the list. Returns the last of them once none is left, else null. */
function lastDown(world: World): Boss | null {
  const fallen = world.bosses.filter((b) => b.dead);
  if (fallen.length === 0) return null;
  world.bosses = world.bosses.filter((b) => !b.dead);
  if (world.bosses.length === 0) return fallen[0];
  for (const boss of world.bosses) world.events.push("bossRage", boss.x, boss.y);
  return null;
}

/** How far apart the two caches of a pair lie: one can be picked up without the other. */
const CACHE_GAP = 110;

/** A rich cache for every boss of the fight that `down` ended, and the wait for the next one. */
function payEndless(world: World, down: Boss): void {
  const fallen = down.fight.paired ? 2 : 1;
  for (let i = 0; i < fallen; i++) dropChest(world, down.x + (i - (fallen - 1) / 2) * CACHE_GAP, down.y, true);
  endlessBossDown(world, fallen);
}

/** Destroying every boss wins. Any still standing when the clock runs out loses. In endless neither ends the run. */
export function checkRunEnd(world: World): void {
  if (world.status !== "playing") return;
  const down = lastDown(world);
  if (world.endless) {
    if (down) payEndless(world, down);
  } else if (down) {
    world.status = "won";
    world.events.push("win", world.player.x, world.player.y);
  } else if (world.time >= overloadAt(world) && !world.godMode) {
    world.status = "lost";
    world.events.push("death", world.player.x, world.player.y);
  }
}
