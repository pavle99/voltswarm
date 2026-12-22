import { damageEnemy } from './combat.ts';
import { ARENA_HALF, BOMB_RADIUS, DT, PICKUP_LIFE, STASIS_SECONDS, SURGE_SECONDS } from './constants.ts';
import { clampToArena } from './player.ts';
import { hpScale } from './scaling.ts';
import type { Enemy, PickupKind, World } from './types.ts';

/** How close the player's centre must get. Generous, so grabbing one feels easy. */
const GRAB_DISTANCE = 42;
const HEAL_FRACTION = 0.3;
const FIRST_SUPPLY = 20;
const SUPPLY_EVERY = 45;
const BOMB_DAMAGE = 70;
const BOMB_BOSS_DAMAGE = 400;

const WEIGHTS: Record<PickupKind, number> = { heal: 30, magnet: 20, surge: 22, bomb: 14, stasis: 14 };
const KINDS = Object.keys(WEIGHTS) as PickupKind[];

export function pickKind(roll: number, healAllowed: boolean): PickupKind {
  const kinds = healAllowed ? KINDS : KINDS.filter((k) => k !== 'heal');
  let left = roll * kinds.reduce((sum, k) => sum + WEIGHTS[k], 0);
  for (const kind of kinds) {
    left -= WEIGHTS[kind];
    if (left < 0) return kind;
  }
  return kinds[kinds.length - 1]!;
}

export function addPickup(world: World, kind: PickupKind, x: number, y: number): void {
  // Full: the one closest to expiring makes room.
  if (world.pickups.count >= world.pickups.items.length) {
    let oldest = 0;
    for (let i = 1; i < world.pickups.count; i++) {
      if (world.pickups.items[i]!.life < world.pickups.items[oldest]!.life) oldest = i;
    }
    world.pickups.release(oldest);
  }
  const p = world.pickups.acquire()!;
  p.kind = kind;
  p.x = p.px = clampToArena(x, 20);
  p.y = p.py = clampToArena(y, 20);
  p.life = PICKUP_LIFE;
  p.dead = false;
  world.events.push('drop', p.x, p.y, 0, kind);
}

/** Chance drop from a kill. Always draws one number per kill. */
export function maybeDrop(world: World, e: Enemy): void {
  const rng = world.rng.drop;
  const roll = rng.next();
  const chance = (e.kind === 'bulwark' ? 0.015 : 0.0006) * world.rules.pickupRate;
  if (e.kind === 'boss' || roll >= chance) return;
  addPickup(world, pickKind(rng.next(), world.rules.healDrops), e.x, e.y);
}

/** A timed drop near the player, so pickups never depend on luck alone. */
function supply(world: World): void {
  const first = Math.round(FIRST_SUPPLY / DT);
  const every = Math.round(SUPPLY_EVERY / world.rules.pickupRate / DT);
  const since = world.tick - first;
  if (since < 0 || since % every !== 0) return;
  const rng = world.rng.supply;
  const angle = rng.range(0, Math.PI * 2);
  const dist = rng.range(220, 380);
  const kind = pickKind(rng.next(), world.rules.healDrops);
  let dx = Math.cos(angle) * dist;
  let dy = Math.sin(angle) * dist;
  if (Math.abs(world.player.x + dx) > ARENA_HALF - 20) dx = -dx;
  if (Math.abs(world.player.y + dy) > ARENA_HALF - 20) dy = -dy;
  addPickup(world, kind, world.player.x + dx, world.player.y + dy);
}

function bomb(world: World): void {
  const { x, y } = world.player;
  const inBlast = (tx: number, ty: number) => (tx - x) ** 2 + (ty - y) ** 2 < BOMB_RADIUS * BOMB_RADIUS;
  const damage = BOMB_DAMAGE * hpScale(world.time) * world.rules.enemyHp;
  for (let i = 0; i < world.enemies.count; i++) {
    const e = world.enemies.items[i]!;
    if (inBlast(e.x, e.y)) damageEnemy(world, e, e.kind === 'boss' ? BOMB_BOSS_DAMAGE : damage, 'bomb', 0, 0, false);
  }
  for (let i = world.shots.count - 1; i >= 0; i--) {
    const s = world.shots.items[i]!;
    if (inBlast(s.x, s.y)) world.shots.release(i);
  }
}

export function applyPickup(world: World, kind: PickupKind): void {
  const p = world.player;
  world.events.push('collect', p.x, p.y, 0, kind);
  switch (kind) {
    case 'heal':
      p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * HEAL_FRACTION));
      break;
    case 'magnet':
      for (let i = 0; i < world.gems.count; i++) {
        const g = world.gems.items[i]!;
        g.pulled = true;
        g.speed = Math.max(g.speed, 500);
      }
      break;
    case 'surge':
      world.buffs.surge = SURGE_SECONDS;
      break;
    case 'stasis':
      world.buffs.stasis = STASIS_SECONDS;
      break;
    case 'bomb':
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
    const item = pickups.items[i]!;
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
  KINDS.forEach((kind, i) => {
    const a = (i / KINDS.length) * Math.PI * 2;
    addPickup(world, kind, world.player.x + Math.cos(a) * 170, world.player.y + Math.sin(a) * 170);
  });
}
