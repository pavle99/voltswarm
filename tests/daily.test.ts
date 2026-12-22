import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDailyWorld, dailyKey, dailyModifiers } from '../src/sim/daily.ts';
import { defaultLoadout, emptyProfile, parseProfile, settleRun } from '../src/sim/meta.ts';
import { restoreRun, serializeRun } from '../src/sim/save.ts';

test('the day is UTC and decides the whole setup', () => {
  assert.equal(dailyKey(new Date('2026-12-22T23:30:00-05:00')), '2026-12-23');
  const w = createDailyWorld('2026-12-22');
  assert.deepEqual(w.modifiers, dailyModifiers('2026-12-22'));
  assert.deepEqual(w.loadout, defaultLoadout());
  assert.equal(serializeRun(w), serializeRun(createDailyWorld('2026-12-22')));
});

test('dailies have zero to two different modifiers', () => {
  const counts = new Set<number>();
  for (let i = 1; i <= 28; i++) {
    const mods = dailyModifiers(`2027-01-${String(i).padStart(2, '0')}`);
    assert.equal(new Set(mods).size, mods.length);
    counts.add(mods.length);
  }
  assert.deepEqual([...counts].sort(), [0, 1, 2]);
});

test('a saved daily is still a daily', () => {
  assert.equal(restoreRun(serializeRun(createDailyWorld('2026-12-22')))!.daily, '2026-12-22');
});

test("only the latest day's best daily score is kept", () => {
  const run = (day: string, kills: number) => {
    const w = createDailyWorld(day);
    w.kills = kills;
    w.status = 'lost';
    return w;
  };
  const first = settleRun(emptyProfile(), run('2026-12-22', 100));
  assert.ok(first.records.includes('dailyBest'));
  const worse = settleRun(first.profile, run('2026-12-22', 10));
  assert.deepEqual(worse.profile.daily, first.profile.daily);
  const next = settleRun(worse.profile, run('2026-12-23', 10));
  assert.equal(next.profile.daily.day, '2026-12-23');
  // Yesterday's run, continued and finished late.
  assert.deepEqual(settleRun(next.profile, run('2026-12-22', 999)).profile.daily, next.profile.daily);
  assert.deepEqual(parseProfile(JSON.parse(JSON.stringify(next.profile))), next.profile);
});
