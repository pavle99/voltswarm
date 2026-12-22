import { expect, test } from 'vitest';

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
  expect(Math.abs(a.player.x - Math.hypot(b.player.x, b.player.y))).toBeLessThan(1e-6);
});

test('player stays inside the arena', () => {
  const w = createWorld('t');
  for (let i = 0; i < 2000; i++) step(w, { x: -1, y: 0 });
  expect(w.player.x).toBe(-(ARENA_HALF - w.player.radius));
});

test('the same seed and stream give the same numbers', () => {
  const a = createRng('seed', 'spawn');
  const b = createRng('seed', 'spawn');
  const c = createRng('seed', 'offer');
  const first = [a.next(), a.next(), a.next()];
  expect([b.next(), b.next(), b.next()]).toStrictEqual(first);
  expect([c.next(), c.next(), c.next()]).not.toStrictEqual(first);
});
