import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gainXp } from '../src/sim/gems.ts';
import { step } from '../src/sim/step.ts';
import { chooseUpgrade, PASSIVE_INFO, WEAPON_INFO } from '../src/sim/upgrades.ts';
import { createWorld } from '../src/sim/world.ts';

const still = { x: 0, y: 0 };

test('level up pauses the game with three distinct offers', () => {
  const w = createWorld('lv');
  gainXp(w, w.player.xpToNext);
  step(w, still);
  assert.equal(w.status, 'levelup');
  assert.equal(new Set(w.offers.map((o) => o.id)).size, 3);
  const tick = w.tick;
  step(w, still);
  assert.equal(w.tick, tick);
  chooseUpgrade(w, 0);
  assert.equal(w.status, 'playing');
});

test('the same seed and picks give the same offers', () => {
  const run = () => {
    const w = createWorld('offers');
    const seen: string[] = [];
    for (let i = 0; i < 10; i++) {
      gainXp(w, w.player.xpToNext);
      step(w, still);
      seen.push(w.offers.map((o) => o.id).join());
      chooseUpgrade(w, i % w.offers.length);
    }
    return seen;
  };
  assert.deepEqual(run(), run());
});

test('everything can be maxed, after which only a repair is offered', () => {
  const w = createWorld('max');
  gainXp(w, 1e6);
  step(w, still);
  const total = [...Object.values(WEAPON_INFO), ...Object.values(PASSIVE_INFO)].reduce((n, i) => n + i.maxLevel, 0);
  for (let i = 1; i < total; i++) chooseUpgrade(w, 0);
  assert.deepEqual(w.offers.map((o) => o.id), ['heal']);
  assert.equal(w.stats.extraProjectiles, 3);
  assert.equal(w.player.maxHp, 200);
});
