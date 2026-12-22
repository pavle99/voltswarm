import { expect, test } from 'vitest';

import { damageEnemy } from '../src/sim/combat.ts';
import { BOSS_SECONDS, DT, RUN_SECONDS } from '../src/sim/constants.ts';
import { step } from '../src/sim/step.ts';
import { createWorld } from '../src/sim/world.ts';

const still = { x: 0, y: 0 };

/** A world a moment before the boss is due, with nothing else going on. */
function beforeBoss() {
  const w = createWorld('boss');
  w.weapons.length = 0;
  w.godMode = true;
  w.tick = Math.floor(BOSS_SECONDS / DT) - 1;
  step(w, still);
  step(w, still);
  return w;
}

test('the boss arrives on time and uses both telegraphed attacks', () => {
  const w = beforeBoss();
  expect(w.boss).toBeTruthy();
  const phases = new Set<string>();
  let shots = 0;
  for (let i = 0; i < 1500; i++) {
    step(w, still);
    phases.add(w.boss!.phase);
    shots = Math.max(shots, w.shots.count);
    w.events.clear();
  }
  expect(phases.has('chargeWindup') && phases.has('charge') && phases.has('novaWindup')).toBeTruthy();
  expect(shots).toBeGreaterThanOrEqual(20);
});

test('killing the boss wins the run', () => {
  const w = beforeBoss();
  damageEnemy(w, w.boss!, 1e9, 'arc');
  step(w, still);
  expect(w.status).toBe('won');
});

test('the run is lost if the boss outlives the clock', () => {
  const w = beforeBoss();
  w.godMode = false;
  w.player.hp = w.player.maxHp = 1e9;
  w.tick = Math.floor(RUN_SECONDS / DT);
  step(w, still);
  expect(w.status).toBe('lost');
});
