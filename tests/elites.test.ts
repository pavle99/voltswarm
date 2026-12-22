import assert from 'node:assert/strict';
import { test } from 'node:test';
import { damageEnemy } from '../src/sim/combat.ts';
import { FIRST_ELITE } from '../src/sim/constants.ts';
import { dropChest, updateElites } from '../src/sim/elites.ts';
import { addEnemy, ENEMY_KINDS, makeElite, MAX_ENEMY_RADIUS } from '../src/sim/enemies.ts';
import { gainXp } from '../src/sim/gems.ts';
import { restoreRun, serializeRun } from '../src/sim/save.ts';
import { step } from '../src/sim/step.ts';
import type { EnemyKind, World } from '../src/sim/types.ts';
import { chestReward, claimChest } from '../src/sim/upgrades.ts';
import { createWorld } from '../src/sim/world.ts';

const still = { x: 0, y: 0 };

/** Drops a chest on the player and steps once. */
function openChest(w: World): void {
  dropChest(w, w.player.x, w.player.y);
  step(w, still);
}

test('an elite arrives on time and then every 60 to 75 seconds', () => {
  const w = createWorld('elite');
  w.time = FIRST_ELITE - 0.01;
  updateElites(w);
  assert.equal(w.enemies.count, 0);
  w.time = FIRST_ELITE;
  updateElites(w);
  updateElites(w);
  assert.equal(w.enemies.count, 1);
  const e = w.enemies.items[0]!;
  assert.ok(e.elite && e.hp > 10 * ENEMY_KINDS[e.kind].hp);
  assert.ok(w.nextElite >= FIRST_ELITE + 60 && w.nextElite <= FIRST_ELITE + 75);
});

test('every regular kind can be an elite and fits the neighbour queries', () => {
  const w = createWorld('kinds');
  for (const kind of Object.keys(ENEMY_KINDS) as EnemyKind[]) {
    if (kind === 'boss') continue;
    const e = addEnemy(w, kind, 0, 0)!;
    makeElite(e);
    assert.ok(e.radius > ENEMY_KINDS[kind].radius && e.radius <= MAX_ENEMY_RADIUS);
  }
});

test('killing an elite leaves a chest that stays until touched', () => {
  const w = createWorld('chest');
  w.nextElite = Infinity;
  w.godMode = true;
  const e = addEnemy(w, 'drifter', 600, 0)!;
  makeElite(e);
  damageEnemy(w, e, 1e9, 'arc');
  assert.equal(w.chests.count, 1);
  w.weapons.length = 0;
  for (let i = 0; i < 60 * 120; i++) {
    if (w.status === 'playing') step(w, still);
    w.events.clear();
  }
  assert.equal(w.chests.count, 1);
});

test('a chest grants rare or better upgrades of what is owned', () => {
  for (let i = 0; i < 40; i++) {
    const w = createWorld(`reward${i}`);
    w.passives = { overcharge: 1 };
    const reward = chestReward(w);
    assert.ok(reward.length >= 1 && reward.length <= 2);
    assert.equal(new Set(reward.map((o) => o.id)).size, reward.length);
    for (const o of reward) {
      assert.ok(o.id === 'arc' || o.id === 'overcharge');
      assert.ok(o.rarity !== 'common' && o.rarity !== 'uncommon');
    }
  }
});

test('the chest comes before a pending level-up, and both are served', () => {
  const w = createWorld('both');
  gainXp(w, w.player.xpToNext);
  openChest(w);
  assert.equal(w.status, 'chest');
  const [first] = w.reward;
  claimChest(w);
  assert.equal(w.weapons[0]!.level, first!.level);
  assert.equal(w.status, 'levelup');
  assert.equal(w.offers.length, 3);
});

test('a locked card is brought up to date after a chest, or its lock returned', () => {
  const w = createWorld('lock');
  const card = { kind: 'weapon' as const, id: 'arc' as const, rarity: 'epic' as const, name: 'Arc', description: '', maxLevel: 5, isNew: false, locked: 'held' as const };
  w.offers = [{ ...card, level: 2 }];
  openChest(w);
  claimChest(w);
  assert.equal(w.offers[0]!.level, 3);
  assert.equal(w.offers[0]!.rarity, 'epic');
  assert.equal(w.offers[0]!.locked, 'held');
  w.weapons[0]!.level = 4;
  w.offers = [{ ...card, level: 5 }];
  const locks = w.locks;
  openChest(w);
  claimChest(w);
  assert.equal(w.offers.length, 0);
  assert.equal(w.locks, locks + 1);
});

test('an open chest survives save and resume', () => {
  const w = createWorld('resume-chest');
  dropChest(w, 500, 500);
  openChest(w);
  const copy = restoreRun(serializeRun(w))!;
  assert.equal(copy.status, 'chest');
  assert.equal(copy.chests.count, 1);
  claimChest(w);
  claimChest(copy);
  assert.equal(serializeRun(copy), serializeRun(w));
});

test('a ready evolution is always in the chest', () => {
  const w = createWorld('evolving chest');
  w.weapons[0]!.level = 5;
  w.passives.capacitor = 1;
  assert.equal(chestReward(w)[0]!.kind, 'evolution');
  openChest(w);
  claimChest(w);
  assert.equal(w.weapons[0]!.evolved, true);
});
