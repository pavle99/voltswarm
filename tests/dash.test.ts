import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dashCooldown, DASHES } from '../src/sim/dash.ts';
import { addEnemy } from '../src/sim/enemies.ts';
import { defaultLoadout, type ShipId } from '../src/sim/meta.ts';
import { restoreRun, serializeRun } from '../src/sim/save.ts';
import { step } from '../src/sim/step.ts';
import type { World } from '../src/sim/types.ts';
import { createWorld } from '../src/sim/world.ts';

function ship(id: ShipId): World {
  const w = createWorld('dash', [], { ...defaultLoadout(), ship: id });
  w.weapons = [];
  return w;
}

const still = { x: 0, y: 0 };
const press = { x: 0, y: 0, dash: true };

function wait(w: World, ticks: number): void {
  for (let i = 0; i < ticks; i++) step(w, still);
}

test('Spark rushes forward, safely, and then has to recharge', () => {
  const w = ship('spark');
  step(w, press);
  assert.ok(w.player.invuln > 0);
  wait(w, DASHES.spark.ticks);
  assert.ok(Math.abs(w.player.x - DASHES.spark.distance) < 1e-6);
  step(w, press);
  assert.ok(Math.abs(w.player.x - DASHES.spark.distance) < 1e-6, 'still cooling down');
  wait(w, 60 * 4);
  step(w, press);
  assert.ok(w.player.x > DASHES.spark.distance);
});

test('the dash follows the movement keys, not the old facing', () => {
  const w = ship('spark');
  step(w, { x: 0, y: -1, dash: true });
  wait(w, DASHES.spark.ticks);
  assert.equal(w.player.x, 0);
  assert.ok(w.player.y < -150);
});

test('Wisp blinks at once, with nothing to interpolate', () => {
  const w = ship('wisp');
  step(w, press);
  assert.equal(w.player.x, DASHES.wisp.distance);
  assert.equal(w.player.px, w.player.x);
});

test('Bastion leaps over the swarm and slams it on landing', () => {
  const w = ship('bastion');
  const near = addEnemy(w, 'drifter', DASHES.bastion.distance + 40, 0)!;
  const heavy = addEnemy(w, 'bulwark', DASHES.bastion.distance - 60, 0)!;
  near.speed = heavy.speed = 0;
  step(w, press);
  wait(w, DASHES.bastion.ticks - 2);
  assert.equal(w.damageBy.dash, undefined, 'still in the air');
  wait(w, 1);
  assert.equal(w.player.hp, w.player.maxHp);
  assert.equal(w.kills, 1);
  assert.ok((w.damageBy.dash ?? 0) > 14);
  assert.ok(heavy.x < DASHES.bastion.distance - 60, 'knocked back');
});

test('the Workshop shortens the cooldown', () => {
  const w = ship('spark');
  const base = dashCooldown(w);
  w.loadout.ranks.reflex = 3;
  assert.ok(dashCooldown(w) < base);
});

test('a run saved mid-leap lands the same way', () => {
  const w = ship('bastion');
  step(w, press);
  wait(w, 10);
  const copy = restoreRun(serializeRun(w))!;
  wait(w, 60);
  wait(copy, 60);
  assert.equal(serializeRun(copy), serializeRun(w));
});
