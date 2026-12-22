import { expect, test } from 'vitest';

import { emptyProfile, loadoutFor, parseProfile, settleRun } from '../src/sim/meta.ts';
import { rulesFor } from '../src/sim/modifiers.ts';
import { applyThreat, MAX_THREAT } from '../src/sim/threat.ts';
import { createWorld } from '../src/sim/world.ts';

test('each level adds to the ones below', () => {
  const rules = rulesFor([]);
  applyThreat(rules, MAX_THREAT);
  expect(rules.enemyHp).toBeCloseTo(1.25 * 1.3);
  expect(rules.spawnRate).toBeCloseTo(1.2);
  expect(rules.bossHp).toBeCloseTo(1.6);
});

test('winning opens the next level of that stage', () => {
  const world = createWorld('threat', [], loadoutFor(emptyProfile()));
  world.status = 'won';
  const { profile, unlocked } = settleRun(emptyProfile(), world);
  expect(profile.threats).toStrictEqual({ grid: 1, rift: 0 });
  expect(unlocked).toContain('rift');
});

test('a level that is not open is not used', () => {
  const profile = parseProfile({ threat: 4, stage: 'rift' });
  expect([profile.stage, profile.threat]).toStrictEqual(['grid', 0]);
  expect(parseProfile({ records: { wins: 2 } }).threats.grid).toBe(1);
});
