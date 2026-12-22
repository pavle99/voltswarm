import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addEnemy } from '../src/sim/enemies.ts';
import { gainXp } from '../src/sim/gems.ts';
import { step } from '../src/sim/step.ts';
import { createWorld } from '../src/sim/world.ts';

const still = { x: 0, y: 0 };

test('arc kills a nearby enemy, which drops a gem that gets collected', () => {
  const w = createWorld('kill');
  addEnemy(w, 'drifter', 60, 0, 0.5);
  for (let i = 0; i < 120 && w.kills === 0; i++) step(w, still);
  assert.equal(w.kills, 1);
  assert.equal(w.enemies.count, 0);
  for (let i = 0; i < 120 && w.player.xp === 0; i++) step(w, still);
  assert.equal(w.player.xp, 1);
  assert.equal(w.gems.count, 0);
});

test('enough XP levels up, possibly several times', () => {
  const w = createWorld('xp');
  gainXp(w, 100);
  assert.ok(w.player.level > 3);
  assert.equal(w.pendingLevels, w.player.level - 1);
  assert.ok(w.player.xp < w.player.xpToNext);
});
