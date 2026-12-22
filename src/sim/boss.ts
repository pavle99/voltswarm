import { BOSS_SECONDS, DT, RUN_SECONDS } from './constants.ts';
import { addEnemy, moveAlong, setPhase } from './enemies.ts';
import { updateMatriarch } from './matriarch.ts';
import { updateSunderer } from './sunderer.ts';
import type { Enemy, World } from './types.ts';

const SPAWN_DISTANCE = 700;
const CHARGE_SPEED = 720;
const CHARGE_WINDUP = 1;
const CHARGE_TIME = 0.95;
const NOVA_WINDUP = 1.1;
const NOVA_SHOTS = 20;
const SHOT_SPEED = 260;
const SHOT_DAMAGE = 14;

export function spawnBoss(world: World): void {
  world.bossSpawned = true;
  const { x, y } = world.player;
  // Arrive on whichever side has more room.
  const sx = x > 0 ? x - SPAWN_DISTANCE : x + SPAWN_DISTANCE;
  let boss = addEnemy(world, 'boss', sx, y);
  if (!boss) {
    // Pool full: recycle a regular enemy.
    world.enemies.release(0);
    boss = addEnemy(world, 'boss', sx, y)!;
  }
  if (world.loadout.stage === 'rift') {
    // Late builds melt a boss in seconds: enough health that both attacks and the second phase show.
    boss.hp = boss.maxHp = boss.maxHp * 2.5;
    boss.speed = 60;
  } else if (world.loadout.boss === 'matriarch') {
    // Less health than the Core, since her brood soaks up much of the damage.
    boss.hp = boss.maxHp = boss.maxHp * 0.75;
    boss.speed = 50;
  }
  boss.hp = boss.maxHp = boss.maxHp * world.rules.bossHp;
  setPhase(boss, 'chase', 3);
  world.boss = boss;
  world.bossNova = false;
  world.events.push('bossSpawn', boss.x, boss.y);
}

function fireNova(world: World, boss: Enemy): void {
  // Below half health the ring gets denser.
  const count = boss.hp < boss.maxHp / 2 ? NOVA_SHOTS + 8 : NOVA_SHOTS;
  const offset = world.rng.boss.range(0, Math.PI * 2);
  for (let i = 0; i < count; i++) {
    const s = world.shots.acquire();
    if (!s) break;
    const a = offset + (i / count) * Math.PI * 2;
    s.vx = Math.cos(a) * SHOT_SPEED;
    s.vy = Math.sin(a) * SHOT_SPEED;
    s.x = s.px = boss.x + Math.cos(a) * boss.radius;
    s.y = s.py = boss.y + Math.sin(a) * boss.radius;
    s.radius = 8;
    s.damage = SHOT_DAMAGE * world.rules.enemyDamage;
    s.life = 4;
    s.dead = false;
  }
}

/**
 * Cycle: chase, then alternately a telegraphed dash or a telegraphed ring of
 * shots, each followed by a short pause.
 */
export function updateBoss(world: World): void {
  if (!world.bossSpawned && world.time >= BOSS_SECONDS) spawnBoss(world);
  const boss = world.boss;
  if (!boss || boss.dead) return;
  if (world.loadout.stage === 'rift') return updateSunderer(world, boss);
  if (world.loadout.boss === 'matriarch') return updateMatriarch(world, boss);

  boss.phaseT -= DT;
  const dx = world.player.x - boss.x;
  const dy = world.player.y - boss.y;
  const dist = Math.hypot(dx, dy) || 1;
  const done = boss.phaseT <= 0;

  switch (boss.phase) {
    case 'chase':
      if (dist > 2) moveAlong(boss, dx / dist, dy / dist, boss.speed);
      if (!done) break;
      // Too far to matter with a ring: dash instead.
      if (!world.bossNova || dist > 600) {
        boss.dirX = dx / dist;
        boss.dirY = dy / dist;
        setPhase(boss, 'chargeWindup', CHARGE_WINDUP);
        world.bossNova = true;
      } else {
        setPhase(boss, 'novaWindup', NOVA_WINDUP);
        world.bossNova = false;
      }
      world.events.push('bossWindup', boss.x, boss.y);
      break;
    case 'chargeWindup':
      if (done) {
        setPhase(boss, 'charge', CHARGE_TIME);
        world.events.push('bossAttack', boss.x, boss.y);
      }
      break;
    case 'charge':
      moveAlong(boss, boss.dirX, boss.dirY, CHARGE_SPEED);
      if (done) setPhase(boss, 'recover', 0.8);
      break;
    case 'novaWindup':
      if (done) {
        fireNova(world, boss);
        world.events.push('bossAttack', boss.x, boss.y);
        setPhase(boss, 'recover', 0.8);
      }
      break;
    default:
      if (done) setPhase(boss, 'chase', boss.hp < boss.maxHp / 2 ? 1.2 : 2.2);
  }
}

/** Killing the boss wins. Still standing when the clock runs out loses. */
export function checkRunEnd(world: World): void {
  if (world.status !== 'playing') return;
  if (world.boss?.dead) {
    world.status = 'won';
    world.events.push('win', world.player.x, world.player.y);
  } else if (world.time >= RUN_SECONDS && !world.godMode) {
    world.status = 'lost';
    world.events.push('death', world.player.x, world.player.y);
  }
}
