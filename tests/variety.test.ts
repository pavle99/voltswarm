import assert from 'node:assert/strict';
import { test } from 'node:test';
import { damageEnemy, removeDeadEnemies } from '../src/sim/combat.ts';
import { BOSS_SECONDS, DT } from '../src/sim/constants.ts';
import { addEnemy } from '../src/sim/enemies.ts';
import { CLUSTER_SHARDS } from '../src/sim/foes.ts';
import { restoreRun, serializeRun } from '../src/sim/save.ts';
import { pickKind } from '../src/sim/spawner.ts';
import { step } from '../src/sim/step.ts';
import { SWARM_TIMES } from '../src/sim/swarms.ts';
import type { World } from '../src/sim/types.ts';
import { createWorld } from '../src/sim/world.ts';

const still = { x: 0, y: 0 };

/** No weapons, no damage taken: only the enemies act. */
function quiet(seed: string): World {
  const w = createWorld(seed);
  w.weapons.length = 0;
  w.godMode = true;
  return w;
}

/** Runs through to the boss and reports each announced swarm. */
function swarms(seed: string): { tick: number; kind: string; side: string }[] {
  const w = quiet(seed);
  const seen: { tick: number; kind: string; side: string }[] = [];
  while (w.time < BOSS_SECONDS + 5) {
    step(w, still);
    for (let i = 0; i < w.events.count; i++) {
      const e = w.events.items[i]!;
      if (e.type === 'swarm') seen.push({ tick: w.tick, kind: e.kind, side: `${w.swarm.dirX},${w.swarm.dirY}` });
    }
    w.events.clear();
    // Cleared so the run stays quick.
    w.enemies.clear();
    w.shots.clear();
    w.gems.clear();
  }
  return seen;
}

test('swarm events follow the seed and stop before the boss', () => {
  const first = swarms('events');
  assert.equal(first.length, SWARM_TIMES.length);
  assert.equal(new Set(first.map((s) => s.kind)).size, 3);
  assert.ok(first.every((s) => s.tick * DT < BOSS_SECONDS - 60));
  assert.deepEqual(swarms('events'), first);
});

test('a swarm arrives after its warning and marches before it chases', () => {
  const w = quiet('march');
  w.tick = w.swarm.next - 1;
  step(w, still);
  assert.ok(w.swarm.strikeAt > w.tick);
  w.enemies.clear();
  w.tick = w.swarm.strikeAt - 1;
  step(w, still);
  const marching = w.enemies.items.slice(0, w.enemies.count).filter((e) => e.phase === 'march');
  assert.ok(marching.length >= 15);
  for (const e of marching) assert.ok(Math.hypot(e.x, e.y) > 500, 'spawns out of the way');
  const e = marching[0]!;
  for (let i = 0; i < 660; i++) step(w, still);
  assert.equal(e.phase, 'chase');
  assert.ok(e.speed < 130);
});

test('a resumed run keeps a pending swarm', () => {
  const w = quiet('pending');
  w.tick = w.swarm.next - 1;
  step(w, still);
  const copy = restoreRun(serializeRun(w))!;
  for (let i = 0; i < 300; i++) {
    step(w, still);
    step(copy, still);
    w.events.clear();
    copy.events.clear();
  }
  assert.equal(serializeRun(copy), serializeRun(w));
});

test('a spitter holds its distance and telegraphs before firing', () => {
  const w = quiet('spit');
  const e = addEnemy(w, 'spitter', 120, 0)!;
  let aimedAt = 0;
  let firedAt = 0;
  for (let i = 0; i < 400 && !firedAt; i++) {
    step(w, still);
    if (e.phase === 'aim') aimedAt ||= w.tick;
    if (w.shots.count > 0) firedAt = w.tick;
  }
  assert.ok(aimedAt > 0 && (firedAt - aimedAt) * DT > 0.7);
  assert.ok(Math.hypot(e.x, e.y) > 180, 'backed away');
});

test('a cluster breaks into shards when destroyed', () => {
  const w = quiet('split');
  const e = addEnemy(w, 'cluster', 100, 0)!;
  damageEnemy(w, e, 1e9, 'arc');
  removeDeadEnemies(w);
  assert.equal(w.enemies.count, CLUSTER_SHARDS);
  assert.ok(w.enemies.items.slice(0, w.enemies.count).every((s) => s.kind === 'shard' && !s.dead && s.hp > 0));
});

test('a herald speeds up its neighbours', () => {
  const w = quiet('haste');
  addEnemy(w, 'herald', 400, 0);
  const near = addEnemy(w, 'drifter', 420, 60)!;
  const far = addEnemy(w, 'drifter', -420, 60)!;
  step(w, still);
  const nearX = near.x;
  const farX = far.x;
  step(w, still);
  assert.ok(Math.hypot(near.x - near.px, near.y - near.py) > Math.hypot(far.x - far.px, far.y - far.py) * 1.3);
  assert.ok(near.x < nearX && far.x > farX);
});

test('the new kinds join over the run', () => {
  const kinds = (time: number) => new Set(Array.from({ length: 1000 }, (_, i) => pickKind(time, i / 1000)));
  assert.ok(!kinds(170).has('spitter'));
  assert.ok(kinds(200).has('spitter') && !kinds(200).has('cluster'));
  assert.ok(kinds(250).has('cluster') && !kinds(250).has('herald'));
  assert.ok(kinds(320).has('herald'));
});
