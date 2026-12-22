import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addEnemy } from '../src/sim/enemies.ts';
import { MODIFIER_IDS, rulesFor, scoreMultiplier } from '../src/sim/modifiers.ts';
import { createWorld } from '../src/sim/world.ts';

test('modifiers change enemies and the player', () => {
  const base = createWorld('m');
  const hard = createWorld('m', ['hardened', 'frenzy', 'fragile']);
  const a = addEnemy(base, 'drifter', 100, 0)!;
  const b = addEnemy(hard, 'drifter', 100, 0)!;
  assert.equal(b.hp, a.hp * 1.5);
  assert.equal(b.speed, a.speed * 1.25);
  assert.equal(b.damage, a.damage * 1.25);
  assert.equal(hard.player.maxHp, 50);
});

test('no modifiers means no change and a multiplier of one', () => {
  assert.equal(scoreMultiplier([]), 1);
  assert.equal(rulesFor([]).timeScale, 1);
  assert.ok(scoreMultiplier(MODIFIER_IDS) > 2);
});
