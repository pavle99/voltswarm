import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ARENA_HALF } from '../src/sim/constants.ts';
import { createRng } from '../src/sim/rng.ts';
import { step } from '../src/sim/step.ts';
import { createWorld } from '../src/sim/world.ts';

test('diagonal movement is not faster than straight', () => {
  const a = createWorld('t');
  const b = createWorld('t');
  for (let i = 0; i < 60; i++) {
    step(a, { x: 1, y: 0 });
    step(b, { x: 1, y: 1 });
  }
  assert.ok(Math.abs(a.player.x - Math.hypot(b.player.x, b.player.y)) < 1e-6);
});

test('player stays inside the arena', () => {
  const w = createWorld('t');
  for (let i = 0; i < 2000; i++) step(w, { x: -1, y: 0 });
  assert.equal(w.player.x, -(ARENA_HALF - w.player.radius));
});

test('the same seed and stream give the same numbers', () => {
  const a = createRng('seed', 'spawn');
  const b = createRng('seed', 'spawn');
  const c = createRng('seed', 'offer');
  const first = [a.next(), a.next(), a.next()];
  assert.deepEqual([b.next(), b.next(), b.next()], first);
  assert.notDeepEqual([c.next(), c.next(), c.next()], first);
});
