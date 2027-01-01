/**
 * Each ship's own trait, always on. Spark zaps what it dashes through, Wisp turns near misses
 * into a veil, Bastion turns a crowd into a quake, Mirage throws off a decoy when hit. All of it is plain state in world.trait.
 */
import { damageEnemy } from "../combat.ts";
import { DT } from "../constants.ts";
import { airborne, dashCooldown } from "../dash.ts";
import { AFTERIMAGE } from "../decoy/tuning.ts";
import { anchored, MAX_ENEMY_RADIUS, touches } from "../enemies/enemy-core.ts";
import type { ShipId } from "../meta/meta.ts";
import { strength } from "../mythics/strength.ts";
import type { Body, Enemy, World } from "../types.ts";
import type { Near } from "./state.ts";
import { ARC_DASH, QUAKE, VEIL } from "./tuning.ts";

export const TRAITS: Record<ShipId, { name: string; description: string }> = {
  spark: { name: "Jumpstart", description: "Dashing through enemies zaps them and brings the dash back sooner." },
  wisp: { name: "Slip Veil", description: "Near misses raise a veil that takes the next hit." },
  bastion: { name: "Quake", description: "A crowd around you builds up to a shockwave. Slamming into one helps." },
  mirage: {
    name: "Afterimage",
    description: `A hit that costs health throws off a decoy by itself, at most every ${AFTERIMAGE.seconds} seconds.`,
  },
};

/** Elites, the Reaver and the boss press harder than one enemy each. */
const ELITE_WEIGHT = 3;
const BOSS_WEIGHT = 4;
/** Sums of shares fall just short of 1. */
const FULL = 1 - 1e-9;

/** Every enemy the query finds, and the bosses, which are too big for its margin. */
function around(world: World, radius: number, visit: (e: Enemy) => void): void {
  const { grid, enemies, bosses, player } = world;
  const n = grid.query(player.x, player.y, radius + MAX_ENEMY_RADIUS);
  for (let k = 0; k < n; k++) {
    const e = enemies.items[grid.found[k]];
    if (e.kind !== "boss" && !e.dead) visit(e);
  }
  for (const boss of bosses) if (!boss.dead) visit(boss);
}

const gapTo = (world: World, x: number, y: number, radius: number): number =>
  Math.hypot(x - world.player.x, y - world.player.y) - radius - world.player.radius;

function zap(world: World, e: Enemy): void {
  const { player: p, trait, dash } = world;
  if (trait.zapped.includes(e.id) || !touches(e, p.x, p.y, p.radius + ARC_DASH.reach)) return;
  trait.zapped.push(e.id);
  if (trait.zapped.length * ARC_DASH.refund <= ARC_DASH.most + 1e-9)
    dash.cooldown = Math.max(0, dash.cooldown - dashCooldown(world) * ARC_DASH.refund);
  world.events.push("zap", p.x, p.y, 0, "", e.x, e.y);
  damageEnemy(world, e, ARC_DASH.damage * strength(world), "trait", 0, 0, false);
}

function updateArcDash(world: World): void {
  if (!world.trait.sweeping) return;
  world.trait.sweeping = false;
  around(world, world.player.radius + ARC_DASH.reach, (e) => zap(world, e));
}

/** Moves a veil on by one near miss. */
function nearMiss(world: World, x: number, y: number): void {
  const { trait } = world;
  if (trait.charge >= 1) return;
  trait.charge += 1 / VEIL.misses;
  world.events.push("nearMiss", x, y);
  if (trait.charge < FULL) return;
  trait.charge = 1;
  world.events.push("veilUp", world.player.x, world.player.y);
}

/** Follows one thing that can hurt: it counts when it leaves again with the ship untouched. */
function pass(world: World, thing: Body & { near: Near; radius: number }): boolean {
  if (thing.near === 2) return false;
  const close = gapTo(world, thing.x, thing.y, thing.radius) < VEIL.band;
  if (close) thing.near = 1;
  if (close || thing.near !== 1) return false;
  thing.near = 2;
  if (world.player.invuln > 0) return false;
  nearMiss(world, thing.x, thing.y);
  return true;
}

/** A boss stays on the field, so it counts again after a while. */
function passBosses(world: World): void {
  const { bosses, trait } = world;
  if (trait.bossRearm > 0) {
    trait.bossRearm -= DT;
    if (trait.bossRearm <= 0) for (const boss of bosses) boss.near = 0;
  }
  for (const boss of bosses) if (!boss.dead && pass(world, boss)) trait.bossRearm = VEIL.bossRearm;
}

function updateVeil(world: World): void {
  const { enemies, shots } = world;
  for (let i = 0; i < enemies.count; i++) {
    const e = enemies.items[i];
    if (e.kind !== "boss" && !e.dead) pass(world, e);
  }
  for (let i = 0; i < shots.count; i++) pass(world, shots.items[i]);
  passBosses(world);
}

/** Takes a hit that is about to land, if a veil is up. */
export function veilTakes(world: World): boolean {
  const { trait, player } = world;
  if (world.loadout.ship !== "wisp") return false;
  // Whatever just hit is no near miss.
  spendClose(world);
  if (trait.charge < 1) return false;
  trait.charge = 0;
  player.invuln = VEIL.invuln;
  world.events.push("veil", player.x, player.y);
  return true;
}

function spendClose({ enemies, shots, bosses }: World): void {
  const spend = (t: { near: Near }) => {
    if (t.near === 1) t.near = 2;
  };
  for (let i = 0; i < enemies.count; i++) spend(enemies.items[i]);
  for (let i = 0; i < shots.count; i++) spend(shots.items[i]);
  bosses.forEach(spend);
}

/** How many are pressing around the ship, as far as they count. */
function crowd(world: World): number {
  let weight = 0;
  around(world, QUAKE.reach, (e) => {
    if (Math.hypot(e.x - world.player.x, e.y - world.player.y) - e.radius > QUAKE.reach) return;
    if (anchored(e)) weight += BOSS_WEIGHT;
    else weight += e.elite ? ELITE_WEIGHT : 1;
  });
  return Math.min(QUAKE.most, weight);
}

function quake(world: World): void {
  const { x, y } = world.player;
  world.events.push("quake", x, y, QUAKE.radius);
  const damage = QUAKE.damage * strength(world);
  around(world, QUAKE.radius, (e) => {
    const dx = e.x - x;
    const dy = e.y - y;
    const dist = Math.hypot(dx, dy);
    if (dist > QUAKE.radius + e.radius) return;
    const push = dist > 0 ? QUAKE.knockback / dist : 0;
    damageEnemy(world, e, damage, "trait", dx * push, dy * push, false);
  });
}

function updateQuake(world: World): void {
  if (airborne(world)) return;
  const { trait } = world;
  trait.charge = Math.min(1, trait.charge + ((crowd(world) / QUAKE.most) * DT) / QUAKE.seconds);
  if (trait.charge < FULL) return;
  trait.charge = 0;
  quake(world);
}

/** Only gets ready here: what sets it off is a hit (decoy/decoy.ts). */
function updateAfterimage({ trait }: World): void {
  trait.charge = Math.min(1, trait.charge + DT / AFTERIMAGE.seconds);
  if (trait.charge >= FULL) trait.charge = 1;
}

const UPDATES: Record<ShipId, (world: World) => void> = {
  spark: updateArcDash,
  wisp: updateVeil,
  bastion: updateQuake,
  mirage: updateAfterimage,
};

/** Needs this tick's enemy grid, and runs before the Mythics, so its kills set them off. */
export function updateTrait(world: World): void {
  UPDATES[world.loadout.ship](world);
}
