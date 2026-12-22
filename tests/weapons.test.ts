import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addEnemy } from '../src/sim/enemies.ts';
import { step } from '../src/sim/step.ts';
import { createWorld } from '../src/sim/world.ts';

const still = { x: 0, y: 0 };

test('orbit blades hit enemies on their circle', () => {
  const w = createWorld('orbit');
  w.weapons = [{ id: 'orbit', level: 1, timer: 0 }];
  w.godMode = true;
  addEnemy(w, 'bulwark', 101, 0);
  for (let i = 0; i < 180; i++) step(w, still);
  assert.equal(w.blades.count, 2);
  const e = w.enemies.items[0]!;
  assert.ok(e.hp < e.maxHp);
});

test('a pulse ring hits each enemy once, and its echo hits again', () => {
  for (const extra of [0, 1]) {
    const w = createWorld('pulse');
    w.weapons = [{ id: 'pulse', level: 1, timer: 0 }];
    w.stats.extraProjectiles = extra;
    w.godMode = true;
    const e = addEnemy(w, 'bulwark', 150, 0)!;
    let hits = 0;
    for (let i = 0; i < 90; i++) {
      step(w, still);
      for (let k = 0; k < w.events.count; k++) if (w.events.items[k]!.type === 'hit') hits++;
      w.events.clear();
    }
    assert.equal(hits, 1 + extra);
    assert.ok(e.hp < e.maxHp);
    assert.equal(w.rings.count, 0);
  }
});
