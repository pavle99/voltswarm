/**
 * Lands what the mods queued, and burns what stands in their spots. It runs at the end of the tick, as
 * a weapon halfway through a neighbour query can't start another.
 */
import { modDamage } from "../combat.ts";
import { DT } from "../constants.ts";
import { touches } from "../enemies/enemy-core.ts";
import { eachNear } from "../near.ts";
import type { Enemy, WeaponId, World } from "../types.ts";
import { leechNow } from "./hits.ts";
import type { Patch, Strike } from "./state.ts";
import { CINDERS, FRACTURE, LEECH, SPLINTER } from "./tuning.ts";

/** Everything alive that touches the circle. */
function eachIn(world: World, x: number, y: number, radius: number, hit: (e: Enemy) => void): void {
  eachNear(world, x, y, radius, (e) => {
    if (!e.dead && touches(e, x, y, radius)) hit(e);
  });
}

function burst(world: World, s: Strike): void {
  eachIn(world, s.x, s.y, FRACTURE.radius, (e) => modDamage(world, e, s.damage, s.source));
}

function jump(world: World, s: Strike): void {
  let nearest: Enemy | null = null;
  let best = Infinity;
  eachIn(world, s.x, s.y, SPLINTER.range, (e) => {
    const gap = (e.x - s.x) ** 2 + (e.y - s.y) ** 2;
    if (e.id !== s.from && gap < best) [nearest, best] = [e, gap];
  });
  const target = nearest as Enemy | null;
  if (!target) return;
  world.events.push("arc", s.x, s.y, 0, "", target.x, target.y);
  modDamage(world, target, s.damage, s.source);
}

function burn(world: World, p: Patch): void {
  if (--p.ticks % CINDERS.everyTicks !== 0) return;
  eachIn(world, p.x, p.y, CINDERS.radius, (e) => modDamage(world, e, p.damage, p.source));
}

function echoes(world: World): void {
  for (const e of world.enemies.items) {
    if (e.echo === 0 || e.dead || world.tick < e.echoAt) continue;
    const damage = e.echo;
    e.echo = 0;
    modDamage(world, e, damage, e.echoFrom as WeaponId);
  }
}

function refillLeech(world: World): void {
  const state = world.modState;
  const { heal, share } = leechNow(world);
  const rate = world.player.maxHp * share;
  // At low max HP two seconds come to less than one repair, which must still be payable.
  const most = Math.max(heal, rate * LEECH.seconds);
  state.repairs = Math.min(most, state.repairs + rate * DT);
}

export function updateMods(world: World): void {
  const state = world.modState;
  refillLeech(world);
  if (world.weapons.some((w) => w.mods?.includes("echo"))) echoes(world);
  for (const s of state.strikes) (s.burst ? burst : jump)(world, s);
  state.strikes.length = 0;
  if (state.patches.length === 0) return;
  for (const p of state.patches) burn(world, p);
  state.patches = state.patches.filter((p) => p.ticks > 0);
}
