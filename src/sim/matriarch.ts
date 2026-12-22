/** The second boss: slow, but fills the arena with her brood and spirals of shots. */
import { DT } from './constants.ts';
import { addEnemy, moveAlong, setPhase } from './enemies.ts';
import { hpScale } from './scaling.ts';
import type { Enemy, World } from './types.ts';

const BROOD_WINDUP = 1;
const BROOD_SIZE = 16;
const SPIRAL_WINDUP = 0.9;
const SPIRAL_TIME = 2.6;
/** Ticks between volleys, and how far the spiral turns between them. */
const VOLLEY_TICKS = 8;
const TURN = 0.23;
const ARMS = 4;
const SHOT_SPEED = 200;
const SHOT_DAMAGE = 12;

function brood(world: World, boss: Enemy): void {
  const size = boss.hp < boss.maxHp / 2 ? BROOD_SIZE + 8 : BROOD_SIZE;
  const offset = world.rng.boss.range(0, Math.PI * 2);
  for (let i = 0; i < size; i++) {
    const a = offset + (i / size) * Math.PI * 2;
    addEnemy(
      world,
      i % 4 === 0 ? 'dart' : 'drifter',
      boss.x + Math.cos(a) * 110,
      boss.y + Math.sin(a) * 110,
      hpScale(world.time),
    );
  }
}

function volley(world: World, boss: Enemy): void {
  const arms = boss.hp < boss.maxHp / 2 ? ARMS + 2 : ARMS;
  const turn = Math.round((boss.phaseDur - boss.phaseT) / DT / VOLLEY_TICKS) * TURN;
  for (let i = 0; i < arms; i++) {
    const s = world.shots.acquire();
    if (!s) return;
    const a = turn + (i / arms) * Math.PI * 2;
    s.vx = Math.cos(a) * SHOT_SPEED;
    s.vy = Math.sin(a) * SHOT_SPEED;
    s.x = s.px = boss.x + Math.cos(a) * boss.radius;
    s.y = s.py = boss.y + Math.sin(a) * boss.radius;
    s.radius = 8;
    s.damage = SHOT_DAMAGE * world.rules.enemyDamage;
    s.life = 4.5;
    s.dead = false;
  }
}

/** Cycle: chase, then alternately a brood or a spiral, each announced first. */
export function updateMatriarch(world: World, boss: Enemy): void {
  boss.phaseT -= DT;
  const done = boss.phaseT <= 0;
  switch (boss.phase) {
    case 'chase': {
      const dx = world.player.x - boss.x;
      const dy = world.player.y - boss.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist > 2) moveAlong(boss, dx / dist, dy / dist, boss.speed);
      if (!done) break;
      // bossNova doubles as "the spiral is next".
      if (world.bossNova) setPhase(boss, 'spiralWindup', SPIRAL_WINDUP);
      else setPhase(boss, 'broodWindup', BROOD_WINDUP);
      world.bossNova = !world.bossNova;
      world.events.push('bossWindup', boss.x, boss.y);
      break;
    }
    case 'broodWindup':
      if (done) {
        brood(world, boss);
        world.events.push('bossAttack', boss.x, boss.y);
        setPhase(boss, 'recover', 0.8);
      }
      break;
    case 'spiralWindup':
      if (done) {
        setPhase(boss, 'spiral', SPIRAL_TIME);
        world.events.push('bossAttack', boss.x, boss.y);
      }
      break;
    case 'spiral':
      if (Math.round(boss.phaseT / DT) % VOLLEY_TICKS === 0) volley(world, boss);
      if (done) setPhase(boss, 'recover', 0.8);
      break;
    default:
      if (done) setPhase(boss, 'chase', boss.hp < boss.maxHp / 2 ? 1.4 : 2.4);
  }
}
