import { DT } from './constants.ts';
import { HASTE_SPEED, spreadHaste, updateHerald, updateSpitter } from './foes.ts';
import { clampToArena, hurtPlayer } from './player.ts';
import { updateBlinker, updateBurster, updateSiphon } from './rift.ts';
import { damageScale, speedScale } from './scaling.ts';
import type { Enemy, EnemyKind, World } from './types.ts';

interface KindInfo {
  radius: number;
  hp: number;
  speed: number;
  damage: number;
  xp: number;
}

export const ENEMY_KINDS: Record<EnemyKind, KindInfo> = {
  drifter: { radius: 13, hp: 14, speed: 75, damage: 8, xp: 1 },
  dart: { radius: 11, hp: 9, speed: 115, damage: 12, xp: 2 },
  bulwark: { radius: 26, hp: 90, speed: 46, damage: 18, xp: 6 },
  boss: { radius: 70, hp: 15000, speed: 65, damage: 28, xp: 0 },
  spitter: { radius: 15, hp: 26, speed: 70, damage: 8, xp: 3 },
  cluster: { radius: 20, hp: 34, speed: 58, damage: 10, xp: 3 },
  shard: { radius: 9, hp: 6, speed: 95, damage: 5, xp: 1 },
  herald: { radius: 17, hp: 48, speed: 68, damage: 8, xp: 5 },
  blinker: { radius: 13, hp: 20, speed: 62, damage: 10, xp: 3 },
  burster: { radius: 16, hp: 30, speed: 88, damage: 14, xp: 3 },
  siphon: { radius: 20, hp: 70, speed: 52, damage: 10, xp: 6 },
};

/** Elites: size and damage are multiples of the kind's, health has a floor so small kinds are tough too. */
const ELITE_SIZE = 1.7;
const ELITE_MIN_RADIUS = 24;
const ELITE_HP = 7;
const ELITE_MIN_HP = 350;
const ELITE_DAMAGE = 1.6;
const ELITE_SPEED = 1.3;
const ELITE_XP = 10;

/** Largest non-boss radius (an elite's), used to size neighbour queries. */
export const MAX_ENEMY_RADIUS = 42;

export function addEnemy(world: World, kind: EnemyKind, x: number, y: number, hpScale = 1): Enemy | null {
  const e = world.enemies.acquire();
  if (!e) return null;
  const info = ENEMY_KINDS[kind];
  e.id = world.nextId++;
  e.kind = kind;
  e.x = e.px = clampToArena(x, info.radius);
  e.y = e.py = clampToArena(y, info.radius);
  e.radius = info.radius;
  const boss = kind === 'boss';
  const { rules } = world;
  // The boss fight has a time limit, so it gets only half the extra health.
  e.hp = e.maxHp = info.hp * hpScale * (boss ? 1 + (rules.enemyHp - 1) / 2 : rules.enemyHp);
  e.speed = info.speed * (boss ? 1 : speedScale(world.time) * rules.enemySpeed);
  e.damage = info.damage * (boss ? 1 : damageScale(world.time)) * rules.enemyDamage;
  e.xp = info.xp;
  e.flash = 0;
  e.phase = 'chase';
  // Darts wait a little before their first lunge.
  e.phaseT = 1;
  e.phaseDur = 1;
  e.dirX = 1;
  e.dirY = 0;
  e.bladeCd = 0;
  e.elite = false;
  e.haste = 0;
  e.slow = 0;
  e.dead = false;
  return e;
}

/** Turns a freshly added regular enemy, of any kind, into an elite. */
export function makeElite(e: Enemy): void {
  const info = ENEMY_KINDS[e.kind];
  // addEnemy has already scaled hp for time and rules; keep that factor.
  const scale = e.maxHp / info.hp;
  e.elite = true;
  e.radius = Math.min(MAX_ENEMY_RADIUS, Math.max(ELITE_MIN_RADIUS, info.radius * ELITE_SIZE));
  e.x = e.px = clampToArena(e.x, e.radius);
  e.y = e.py = clampToArena(e.y, e.radius);
  e.hp = e.maxHp = Math.max(ELITE_MIN_HP, info.hp * ELITE_HP) * scale;
  e.damage *= ELITE_DAMAGE;
  e.speed *= ELITE_SPEED;
  e.xp = info.xp + ELITE_XP;
}

export function setPhase(e: Enemy, phase: Enemy['phase'], seconds: number): void {
  e.phase = phase;
  e.phaseT = e.phaseDur = seconds;
}

/** Share of its walking speed a slowed enemy keeps. Lunges and teleports are unaffected. */
export const SLOWED_SPEED = 0.4;

const LUNGE_RANGE = 260;
const LUNGE_SPEED = 520;

function updateDart(e: Enemy, dx: number, dy: number, dist: number, speed: number): void {
  e.phaseT -= DT;
  switch (e.phase) {
    case 'chase':
      moveAlong(e, dx / dist, dy / dist, speed);
      if (e.phaseT <= 0 && dist < LUNGE_RANGE) {
        e.dirX = dx / dist;
        e.dirY = dy / dist;
        setPhase(e, 'windup', 0.55);
      }
      break;
    case 'windup':
      if (e.phaseT <= 0) setPhase(e, 'lunge', 0.35);
      break;
    case 'lunge':
      moveAlong(e, e.dirX, e.dirY, LUNGE_SPEED);
      if (e.phaseT <= 0) setPhase(e, 'recover', 0.6);
      break;
    default:
      if (e.phaseT <= 0) setPhase(e, 'chase', 1.2);
  }
}

export function moveAlong(e: Enemy, nx: number, ny: number, speed: number): void {
  e.x = clampToArena(e.x + nx * speed * DT, e.radius);
  e.y = clampToArena(e.y + ny * speed * DT, e.radius);
}

/** Moves every enemy, then rebuilds the grid that the rest of the tick queries. */
export function updateEnemies(world: World): void {
  const { enemies, player } = world;
  const frozen = world.buffs.stasis > 0;
  for (let i = 0; i < enemies.count; i++) {
    const e = enemies.items[i];
    e.px = e.x;
    e.py = e.y;
    if (e.flash > 0) e.flash -= DT;
    if (e.bladeCd > 0) e.bladeCd -= DT;
    if (e.kind === 'boss' || frozen) continue; // the boss is driven by updateBoss
    const dx = player.x - e.x;
    const dy = player.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (e.haste > 0) e.haste -= DT;
    let speed = e.haste > 0 ? e.speed * HASTE_SPEED : e.speed;
    if (e.slow > 0) {
      e.slow -= DT;
      speed *= SLOWED_SPEED;
    }
    if (e.phase === 'march') updateMarch(world, e, e.slow > 0 ? SLOWED_SPEED : 1);
    else if (e.kind === 'dart') updateDart(e, dx, dy, dist, speed);
    else if (e.kind === 'spitter') updateSpitter(world, e, dx, dy, dist, speed);
    else if (e.kind === 'herald') updateHerald(e, dx, dy, dist, speed);
    else if (e.kind === 'blinker') updateBlinker(world, e, dx, dy, dist, speed);
    else if (e.kind === 'burster') updateBurster(world, e, dx, dy, dist, speed);
    else if (e.kind === 'siphon') updateSiphon(world, e, dx, dy, dist, speed);
    else if (dist > 2) moveAlong(e, dx / dist, dy / dist, speed);
  }
  rebuildGrid(world);
  if (frozen) return;
  separate(world);
  rebuildGrid(world);
  spreadHaste(world);
}

/** A swarm event's straight run; afterwards it chases like any other. */
function updateMarch(world: World, e: Enemy, pace: number): void {
  moveAlong(e, e.dirX, e.dirY, e.speed * pace);
  e.phaseT -= DT;
  if (e.phaseT > 0) return;
  e.speed = ENEMY_KINDS[e.kind].speed * speedScale(world.time) * world.rules.enemySpeed;
  setPhase(e, 'chase', 1);
}

export function rebuildGrid(world: World): void {
  const { enemies, grid } = world;
  grid.clear();
  for (let i = 0; i < enemies.count; i++) {
    const e = enemies.items[i];
    grid.insert(i, e.x, e.y);
  }
}

/** Overlap checks per enemy per tick, so a dense pile stays cheap. */
const MAX_PUSHES = 8;

/** Soft push so the swarm spreads out instead of stacking on one point. */
function separate(world: World): void {
  const { enemies, grid } = world;
  for (let i = 0; i < enemies.count; i++) {
    const a = enemies.items[i];
    // Elites shoulder through the crowd rather than being shoved by it.
    if (a.kind === 'boss' || a.elite) continue;
    const n = grid.query(a.x, a.y, a.radius * 2);
    let pushes = 0;
    for (let k = 0; k < n && pushes < MAX_PUSHES; k++) {
      const j = grid.found[k];
      if (j === i) continue;
      const b = enemies.items[j];
      if (b.kind === 'boss') continue;
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const min = a.radius + b.radius;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min) continue;
      pushes++;
      const d = Math.sqrt(d2);
      // Exactly stacked: split them along a direction that depends on the index.
      const nx = d > 0 ? dx / d : Math.cos(i);
      const ny = d > 0 ? dy / d : Math.sin(i);
      const push = (min - d) * 0.25;
      a.x = clampToArena(a.x + nx * push, a.radius);
      a.y = clampToArena(a.y + ny * push, a.radius);
    }
  }
}

export function damagePlayerOnContact(world: World): void {
  const { enemies, grid, player } = world;
  if (player.invuln > 0) return;
  const n = grid.query(player.x, player.y, player.radius + MAX_ENEMY_RADIUS);
  for (let k = 0; k < n; k++) {
    const e = enemies.items[grid.found[k]];
    if (e.dead || e.kind === 'boss') continue;
    if (touches(e, player.x, player.y, player.radius)) {
      hurtPlayer(world, e.damage);
      return;
    }
  }
  const boss = world.boss;
  if (boss && !boss.dead && touches(boss, player.x, player.y, player.radius)) hurtPlayer(world, boss.damage);
}

export function touches(e: Enemy, x: number, y: number, radius: number): boolean {
  const dx = e.x - x;
  const dy = e.y - y;
  const min = e.radius + radius;
  return dx * dx + dy * dy < min * min;
}
