import assert from 'node:assert/strict';
import { test } from 'node:test';
import { restoreRun, serializeRun } from '../src/sim/save.ts';
import { spawnStress } from '../src/sim/spawner.ts';
import { step } from '../src/sim/step.ts';
import type { World } from '../src/sim/types.ts';
import { chooseUpgrade, claimChest } from '../src/sim/upgrades.ts';
import { createWorld } from '../src/sim/world.ts';

function play(w: World, ticks: number): void {
  for (let i = 0; i < ticks; i++) {
    if (w.status === 'chest') claimChest(w);
    if (w.status === 'levelup') chooseUpgrade(w, 0);
    w.events.clear();
    step(w, { x: Math.sin(w.tick / 90), y: Math.cos(w.tick / 90) });
  }
}

test('a restored run carries on exactly like the original', () => {
  const original = createWorld('resume', ['swarm']);
  original.godMode = true;
  original.weapons.push({ id: 'pulse', level: 3, boost: 1, timer: 0 }, { id: 'orbit', level: 2, boost: 1, timer: 0 });
  play(original, 600);
  spawnStress(original, 200);
  play(original, 45);
  const copy = restoreRun(serializeRun(original))!;
  assert.equal(serializeRun(copy), serializeRun(original));
  play(original, 900);
  play(copy, 900);
  assert.ok(original.kills > 0);
  assert.equal(serializeRun(copy), serializeRun(original));
});

test('unreadable saves are dropped', () => {
  assert.equal(restoreRun('nonsense'), null);
  assert.equal(restoreRun('{"version":0}'), null);
});
