import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ACHIEVEMENTS } from '../src/sim/achievements.ts';
import { damageEnemy } from '../src/sim/combat.ts';
import { emptyProfile, parseProfile, settleRun } from '../src/sim/meta.ts';
import { claimChest } from '../src/sim/upgrades.ts';
import { createWorld } from '../src/sim/world.ts';

test('an achievement pays its Charge once', () => {
  const w = createWorld('feat');
  w.kills = 600;
  w.status = 'lost';
  const first = settleRun(emptyProfile(), w);
  assert.deepEqual(first.achieved, ['static']);
  const second = settleRun(first.profile, w);
  assert.deepEqual(second.achieved, []);
  assert.equal(first.earned - second.earned, ACHIEVEMENTS.static.reward);
  assert.deepEqual(second.profile.achievements, ['static']);
});

test('elites destroyed and caches opened are counted', () => {
  const w = createWorld('count');
  const e = w.enemies.acquire()!;
  Object.assign(e, { id: 1, kind: 'drifter', hp: 1, elite: true, dead: false, xp: 0 });
  damageEnemy(w, e, 10, 'arc');
  w.status = 'chest';
  w.pendingChests = 1;
  claimChest(w);
  assert.equal(w.eliteKills, 1);
  assert.equal(w.chestsOpened, 1);
});

test('a debugged run earns no achievements', () => {
  const w = createWorld('cheat');
  w.kills = 9999;
  w.status = 'won';
  w.cheated = true;
  assert.deepEqual(settleRun(emptyProfile(), w).achieved, []);
});

test('profiles from before achievements still load', () => {
  const old = parseProfile({ version: 1, charge: 7, unlocked: ['wisp'] });
  assert.equal(old.charge, 7);
  assert.deepEqual(old.achievements, []);
  assert.deepEqual(old.daily, { day: '', score: 0 });
  assert.deepEqual(parseProfile({ achievements: ['breaker', 'bogus'] }).achievements, ['breaker']);
});
