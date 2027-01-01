import { damageEnemy } from "../combat.ts";
import { ARENA_HALF, BOMB_RADIUS, DT, STASIS_SECONDS, SURGE_SECONDS } from "../constants.ts";
import { ruleNow } from "../meta/threat.ts";
import { repair } from "../repair.ts";
import { hpScale } from "../scaling.ts";
import type { PickupKind, World } from "../types.ts";
import { addPickup, PICKUP_KINDS, pickPickupKind } from "./drops.ts";

/** How close the player's centre must get. Generous, so grabbing one feels easy. */
const GRAB_DISTANCE = 42;
const HEAL_FRACTION = 0.3;
const FIRST_SUPPLY = 20;
const SUPPLY_EVERY = 45;
const BOMB_DAMAGE = 70;
const BOMB_BOSS_DAMAGE = 400;

/** A timed drop near the player, so pickups never depend on luck alone. */
function supply(world: World): void {
  const first = Math.round(FIRST_SUPPLY / DT);
  const every = Math.round(SUPPLY_EVERY / world.rules.pickupRate / DT);
  const since = world.tick - first;
  if (since < 0 || since % every !== 0) return;
  const rng = world.rng.supply;
  const angle = rng.range(0, Math.PI * 2);
  const dist = rng.range(220, 380);
  const kind = pickPickupKind(rng.next(), world.rules.healDrops);
  let dx = Math.cos(angle) * dist;
  let dy = Math.sin(angle) * dist;
  if (Math.abs(world.player.x + dx) > ARENA_HALF - 20) dx = -dx;
  if (Math.abs(world.player.y + dy) > ARENA_HALF - 20) dy = -dy;
  addPickup(world, kind, world.player.x + dx, world.player.y + dy);
}

function bomb(world: World): void {
  const { x, y } = world.player;
  const inBlast = (tx: number, ty: number) => (tx - x) ** 2 + (ty - y) ** 2 < BOMB_RADIUS * BOMB_RADIUS;
  const damage = BOMB_DAMAGE * hpScale(world.time, world.rules.bossAt) * ruleNow(world, "enemyHp");
  for (let i = 0; i < world.enemies.count; i++) {
    const e = world.enemies.items[i];
    if (inBlast(e.x, e.y)) damageEnemy(world, e, e.kind === "boss" ? BOMB_BOSS_DAMAGE : damage, "bomb", 0, 0, false);
  }
  for (let i = world.shots.count - 1; i >= 0; i--) {
    const s = world.shots.items[i];
    if (inBlast(s.x, s.y)) world.shots.release(i);
  }
}

export function applyPickup(world: World, kind: PickupKind): void {
  const p = world.player;
  world.events.push("collect", p.x, p.y, 0, kind);
  switch (kind) {
    case "heal":
      repair(world, Math.round(p.maxHp * HEAL_FRACTION));
      break;
    case "magnet":
      for (let i = 0; i < world.gems.count; i++) {
        const g = world.gems.items[i];
        g.pulled = true;
        g.speed = Math.max(g.speed, 500);
      }
      break;
    case "surge":
      world.buffs.surge = SURGE_SECONDS;
      break;
    case "stasis":
      world.buffs.stasis = STASIS_SECONDS;
      break;
    case "bomb":
      bomb(world);
      break;
  }
}

export function tickBuffs(world: World): void {
  const b = world.buffs;
  if (b.surge > 0) b.surge = Math.max(0, b.surge - DT);
  if (b.stasis > 0) b.stasis = Math.max(0, b.stasis - DT);
}

export function updatePickups(world: World): void {
  supply(world);
  const { pickups, player } = world;
  for (let i = pickups.count - 1; i >= 0; i--) {
    const item = pickups.items[i];
    item.px = item.x;
    item.py = item.y;
    item.life -= DT;
    const grabbed = (item.x - player.x) ** 2 + (item.y - player.y) ** 2 < GRAB_DISTANCE ** 2;
    if (!grabbed && item.life > 0) continue;
    const { kind } = item;
    pickups.release(i);
    if (grabbed) applyPickup(world, kind);
  }
}

/** Debug: one of each around the player. */
export function spawnTestPickups(world: World): void {
  world.cheated = true;
  PICKUP_KINDS.forEach((kind, i) => {
    const a = (i / PICKUP_KINDS.length) * Math.PI * 2;
    addPickup(world, kind, world.player.x + Math.cos(a) * 170, world.player.y + Math.sin(a) * 170);
  });
}
