import { isBoss } from "./bosses/fight.ts";
import { guardHit } from "./bosses/guard.ts";
import { reaverHit } from "./bosses/reaver-state.ts";
import { DT } from "./constants.ts";
import { eliteHit, leaveBlast, pastLock, shieldTakes, splitElite, splitOf, wardShare } from "./enemies/affix-hits.ts";
import { affixCodes } from "./enemies/affix-info.ts";
import { breedOf } from "./enemies/breeds.ts";
import { anchored } from "./enemies/enemy-core.ts";
import { splitCluster } from "./enemies/foes.ts";
import { plateShare } from "./enemies/kin.ts";
import { dropChest } from "./loot/chests.ts";
import { maybeDrop } from "./loot/drops.ts";
import { dropGem } from "./loot/gems.ts";
import { markSalvage, modded, modHit, modPower, salvage, shove } from "./mods/hits.ts";
import { CULL } from "./mods/tuning.ts";
import { damageAgainst, fireRate } from "./mythics/bonus.ts";
import { mythicHit, mythicKill } from "./mythics/triggers.ts";
import { crack, passiveBonus } from "./passives/bonus.ts";
import { critTier } from "./stats.ts";
import { pushOut } from "./terrain/cover.ts";
import type { DamageSource, Enemy, WeaponState, World } from "./types.ts";

const HIT_FLASH = 0.09;

/** The share of a knockback that moves this enemy: heavy ones barely budge. */
function give(e: Enemy): number {
  if (e.elite) return 0.15;
  if (breedOf(e.kind) === "bulwark") return 0.25;
  return e.kind === "cluster" || e.kind === "herald" || e.kind === "siphon" || e.kind === "stoker" ? 0.5 : 1;
}

function knockBack(world: World, e: Enemy, knockX: number, knockY: number): void {
  if (anchored(e)) return;
  const share = give(e);
  e.x += knockX * share;
  e.y += knockY * share;
  pushOut(world.terrain, e, e.radius);
}

/** Death: what Mythics add, the event and the drops. */
function kill(world: World, e: Enemy): void {
  e.dead = true;
  world.kills++;
  mythicKill(world, e);
  world.events.push("kill", e.x, e.y, 0, e.kind);
  if (e.xp > 0) dropGem(world, e.x, e.y, e.xp / world.rules.crowd);
  maybeDrop(world, e);
  leaveBlast(world, e);
  if (e.elite) {
    world.eliteKills++;
    salvage(world, e);
    dropChest(world, e.x, e.y, false, affixCodes(e.affix, e.affix2));
  }
}

/** Everything that multiplies the player's damage to this enemy, apart from critical hits. */
const bonusAgainst = (world: World, e: Enemy): number =>
  world.stats.damageMul * (world.buffs.surge > 0 ? 2 : 1) * damageAgainst(world, e) * passiveBonus(world, e);

/** What a boss, the Reaver or an elite in endless lets through of a hit. Anything else takes all of it. */
function through(world: World, e: Enemy, amount: number, source: DamageSource): number {
  if (isBoss(e)) return guardHit(world, e, amount, source);
  return e.kind === "reaver" ? reaverHit(world, amount) : eliteHit(world, e, amount * wardShare(e));
}

/**
 * Takes health off and counts it. The part of every hit that nothing can multiply. Returns the number to
 * show for it: the whole hit, unless a lock held some of it back.
 */
function wound(world: World, e: Enemy, amount: number, source: DamageSource): number {
  const past = shieldTakes(e, amount);
  const off = pastLock(e, past);
  const shown = amount - past + off;
  // Overkill doesn't count.
  world.damageBy[source] = (world.damageBy[source] ?? 0) + amount - past + Math.min(off, Math.max(e.hp, 0));
  e.hp -= off;
  if (e.elite) markSalvage(world, e, source);
  e.flash = HIT_FLASH;
  return shown;
}

/** Repulsor's push, straight away from the player. */
function repel(world: World, weapon: WeaponState, e: Enemy): void {
  const push = shove(world, weapon, e);
  if (push === 0) return;
  const dx = e.x - world.player.x;
  const dy = e.y - world.player.y;
  const d = Math.hypot(dx, dy) || 1;
  knockBack(world, e, (dx / d) * push, (dy / d) * push);
}

/** Cull takes what little is left of an enemy that has one of those mods' weapons on it. */
function cull(world: World, e: Enemy, source: DamageSource): void {
  if (anchored(e) || e.lock > 0 || e.shield > 0 || e.hp <= 0 || e.hp > e.maxHp * (e.elite ? CULL.elite : CULL.below))
    return;
  wound(world, e, e.hp, source);
}

/** Shielded: the first hit only breaks the coat, whatever it was and however hard. */
function coatTakes(e: Enemy): boolean {
  if (!e.coat) return false;
  e.coat = false;
  e.flash = HIT_FLASH;
  return true;
}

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
  // The hit still pushes.
  if (coatTakes(e)) {
    knockBack(world, e, knockX, knockY);
    return;
  }
  // Its own stream, one roll per hit, so crits never shift spawns or offers.
  const tier = canCrit ? critTier(world.stats.critChance, world.rng.crit.next()) : 0;
  const crit = tier > 0;
  // Chain blasts, the floor and reactors take a share of an enemy's health. Boosted, one death would clear everything like it nearby.
  const bonus = source === "chain" || source === "floor" || source === "reactor" ? 1 : bonusAgainst(world, e);
  const weapon = modded(world, source);
  const base = weapon ? baseDamage * modPower(weapon, e) : baseDamage;
  let amount = base * bonus * (1 + tier * (world.stats.critMul - 1));
  amount = through(world, e, amount, source) * plateShare(world, e, source, knockX, knockY);
  if (amount <= 0) return;
  const shown = wound(world, e, amount, source);
  if (crit) crack(world, e);
  mythicHit(world, e, base, source, crit);
  if (shown > 0) world.events.push(crit ? "crit" : "hit", e.x, e.y, shown, e.kind, tier);
  knockBack(world, e, knockX, knockY);
  if (weapon) repel(world, weapon, e);
  if (weapon?.mods!.includes("cull")) cull(world, e, source);
  if (e.hp <= 0) kill(world, e);
  if (weapon) modHit(world, weapon, e, amount);
}

/** What a mod does on top of a hit: no critical roll, no multipliers and no mods of its own. */
export function modDamage(world: World, e: Enemy, damage: number, source: DamageSource): void {
  if (e.dead || coatTakes(e)) return;
  const amount = through(world, e, damage, source);
  if (amount <= 0) return;
  const shown = wound(world, e, amount, source);
  if (shown > 0) world.events.push("hit", e.x, e.y, shown, e.kind);
  if (e.hp <= 0) kill(world, e);
}

/** Run at the end of a tick: the grid stores indexes into the enemy pool. */
export function removeDeadEnemies(world: World): void {
  const { enemies } = world;
  for (let i = enemies.count - 1; i >= 0; i--) {
    const e = enemies.items[i];
    if (!e.dead) continue;
    const { kind, x, y } = e;
    const split = splitOf(e);
    enemies.release(i);
    // Split only now: the shards go to the end of the pool, so no weapon or grid query sees them mid-tick.
    if (kind === "cluster") splitCluster(world, x, y);
    if (split) splitElite(world, split);
  }
}

export function cooldown(world: World, seconds: number): number {
  return Math.max(DT, (seconds * world.stats.cooldownMul) / fireRate(world));
}
