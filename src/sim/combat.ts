import { guardHit } from "./bosses/guard.ts";
import { CHAIN_RADIUS, CHAIN_SHARE, DT, SPARK_SHARE } from "./constants.ts";
import { splitCluster } from "./enemies/foes.ts";
import { dropChest } from "./loot/chests.ts";
import { maybeDrop } from "./loot/drops.ts";
import { dropGem } from "./loot/gems.ts";
import { damageAgainst, fireRate } from "./mythics/bonus.ts";
import { entangle } from "./mythics/entangle.ts";
import { countShardKill } from "./mythics/halo.ts";
import type { DamageSource, Enemy, World } from "./types.ts";

const HIT_FLASH = 0.09;

/** The share of a knockback that moves this enemy: heavy ones barely budge. */
function give(e: Enemy): number {
  if (e.elite) return 0.15;
  if (e.kind === "bulwark") return 0.25;
  return e.kind === "cluster" || e.kind === "herald" || e.kind === "siphon" ? 0.5 : 1;
}

function knockBack(e: Enemy, knockX: number, knockY: number): void {
  if (e.kind === "boss") return;
  const share = give(e);
  e.x += knockX * share;
  e.y += knockY * share;
}

/** What Mythics make of a death. */
function mythicKill(world: World, e: Enemy): void {
  if (e.kind !== "boss" && world.mythics.includes("chain")) {
    world.blasts.push({ x: e.x, y: e.y, radius: CHAIN_RADIUS, damage: e.maxHp * CHAIN_SHARE, source: "chain" });
  }
  if (world.mythics.includes("halo")) countShardKill(world);
}

/** What Mythics make of a hit. `damage` is without any bonus: those are added when it lands again elsewhere. */
function mythicHit(world: World, e: Enemy, damage: number, source: DamageSource, crit: boolean): void {
  if (crit && world.mythics.includes("conductor"))
    world.sparks.push({ x: e.x, y: e.y, damage: damage * SPARK_SHARE, from: e.id });
  if (world.mythics.includes("entangle")) entangle(world, e, damage, source, crit);
}

/** Death: what Mythics add, the event and the drops. */
function kill(world: World, e: Enemy): void {
  e.dead = true;
  world.kills++;
  mythicKill(world, e);
  world.events.push("kill", e.x, e.y, 0, e.kind);
  if (e.xp > 0) dropGem(world, e.x, e.y, e.xp);
  maybeDrop(world, e);
  if (e.elite) {
    world.eliteKills++;
    dropChest(world, e.x, e.y);
  }
}

/** Everything that multiplies the player's damage to this enemy, apart from critical hits. */
const bonusAgainst = (world: World, e: Enemy): number =>
  world.stats.damageMul * (world.buffs.surge > 0 ? 2 : 1) * damageAgainst(world, e);

/** All player damage goes through here: flash, events, death and drops. */
export function damageEnemy(
  world: World,
  e: Enemy,
  baseDamage: number,
  source: DamageSource,
  knockX = 0,
  knockY = 0,
  canCrit = true,
): void {
  if (e.dead) return;
  // Its own stream, one roll per hit, so crits never shift spawns or offers.
  const crit = canCrit && world.rng.crit.next() < world.stats.critChance;
  // Chain blasts are a share of the dead enemy's health. Boosted, one death would clear everything like it nearby.
  const bonus = source === "chain" ? 1 : bonusAgainst(world, e);
  let amount = baseDamage * bonus * (crit ? world.stats.critMul : 1);
  if (e.kind === "boss") {
    amount = guardHit(world, e, amount, source);
    if (amount <= 0) return;
  }
  // Overkill doesn't count.
  world.damageBy[source] = (world.damageBy[source] ?? 0) + Math.min(amount, Math.max(e.hp, 0));
  e.hp -= amount;
  mythicHit(world, e, baseDamage, source, crit);
  e.flash = HIT_FLASH;
  world.events.push(crit ? "crit" : "hit", e.x, e.y, amount, e.kind);
  knockBack(e, knockX, knockY);
  if (e.hp <= 0) kill(world, e);
}

/** Run at the end of a tick: the grid stores indexes into the enemy pool. */
export function removeDeadEnemies(world: World): void {
  const { enemies } = world;
  for (let i = enemies.count - 1; i >= 0; i--) {
    const e = enemies.items[i];
    if (!e.dead) continue;
    const { kind, x, y } = e;
    enemies.release(i);
    // Split only now: the shards go to the end of the pool, so no weapon or grid query sees them mid-tick.
    if (kind === "cluster") splitCluster(world, x, y);
  }
}

export function cooldown(world: World, seconds: number): number {
  return Math.max(DT, (seconds * world.stats.cooldownMul) / fireRate(world));
}
