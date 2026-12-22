import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buy, defaultLoadout, emptyProfile, loadoutFor, parseProfile, refund, settleRun, UPGRADE_IDS, UPGRADES,
} from '../src/sim/meta.ts';
import { spawnStress } from '../src/sim/spawner.ts';
import { spawnBoss, updateBoss } from '../src/sim/boss.ts';
import { step } from '../src/sim/step.ts';
import { banishOffer, chooseUpgrade, openLevelUp, rerollOffers, toggleLock } from '../src/sim/upgrades.ts';
import { createWorld } from '../src/sim/world.ts';

test('buying costs Charge, stops at the last rank and refunds in full', () => {
  let p = { ...emptyProfile(), charge: 10_000 };
  for (const id of UPGRADE_IDS) {
    for (let i = 0; i < UPGRADES[id].max; i++) p = buy(p, id)!;
    assert.equal(buy(p, id), null);
  }
  assert.equal(refund(p).charge, 10_000);
  assert.equal(buy(emptyProfile(), 'hull'), null);
});

test('a broken or edited save is cleaned up', () => {
  assert.deepEqual(parseProfile('nonsense'), emptyProfile());
  const p = parseProfile({ charge: -5, ranks: { hull: 99 }, unlocked: ['wisp', 'bogus'], ship: 'bastion', weapon: 'orbit' });
  assert.equal(p.charge, 0);
  assert.equal(p.ranks.hull, 5);
  assert.deepEqual(p.unlocked, ['wisp']);
  assert.equal(p.ship, 'spark');
  assert.equal(p.weapon, 'arc');
});

test('ship, weapon and Workshop ranks shape the run', () => {
  const loadout = { ...defaultLoadout(), ship: 'bastion' as const, weapon: 'pulse' as const };
  loadout.ranks.hull = 5;
  loadout.ranks.reroll = 2;
  const w = createWorld('meta', [], loadout);
  assert.equal(w.player.maxHp, Math.round(100 * 1.25 * 1.5));
  assert.equal(w.weapons[0]!.id, 'pulse');
  assert.equal(w.rerolls, 3);
});

test('reroll deals new cards, banish removes an upgrade for good', () => {
  const loadout = defaultLoadout();
  const w = createWorld('cards', [], loadout);
  w.pendingLevels = 1;
  openLevelUp(w);
  const first = w.offers;
  rerollOffers(w);
  assert.notEqual(w.offers, first);
  assert.equal(w.rerolls, 0);
  const gone = w.offers[0]!.id;
  banishOffer(w, 0);
  assert.equal(w.offers.length, 3);
  assert.ok(w.offers.every((o) => o.id !== gone));
  for (let i = 0; i < 50; i++) {
    openLevelUp(w);
    assert.ok(w.offers.every((o) => o.id !== gone && o.id !== 'lance'));
  }
});

test('a finished run pays Charge and unlocks; a debugged one pays nothing', () => {
  const w = createWorld('pay', ['swarm']);
  w.time = 560;
  w.kills = 3500;
  w.status = 'won';
  const result = settleRun(emptyProfile(), w);
  assert.ok(result.earned > 0);
  assert.equal(result.profile.charge, result.earned);
  assert.deepEqual(result.unlocked, ['wisp', 'bastion', 'lance']);
  assert.equal(result.profile.records.fastestBoss, 20);
  assert.equal(loadoutFor(result.profile).lance, true);

  spawnStress(w, 1);
  assert.equal(settleRun(emptyProfile(), w).earned, 0);
});

test('the Lance pierces a whole line', () => {
  const w = createWorld('lance');
  w.weapons = [{ id: 'lance', level: 5, boost: 1, timer: 0 }];
  for (let i = 1; i <= 3; i++) {
    const e = w.enemies.acquire()!;
    Object.assign(e, { id: i, kind: 'drifter', x: i * 120, y: 0, px: 0, py: 0, radius: 13, hp: 10, speed: 0, damage: 0, xp: 1, dead: false });
  }
  step(w, { x: 0, y: 0 });
  assert.equal(w.kills, 3);
});

test('the Matriarch births a brood and sprays a spiral', () => {
  const w = createWorld('matriarch', [], { ...defaultLoadout(), boss: 'matriarch' });
  w.time = 540;
  spawnBoss(w);
  for (let i = 0; i < 60 * 12; i++) updateBoss(w);
  assert.ok(w.enemies.count > 1);
  assert.ok(w.shots.count > 0);
});

test('a locked card survives rerolls and picking another card', () => {
  const w = createWorld('lock');
  w.pendingLevels = 3;
  openLevelUp(w);
  const kept = w.offers[1]!;
  toggleLock(w, 1);
  assert.equal(w.locks, 0);
  toggleLock(w, 1);
  assert.equal(w.locks, 1, 'taking it back on the same screen is free');
  toggleLock(w, 1);
  toggleLock(w, 0);
  assert.equal(w.offers[0]!.locked, undefined, 'no charge left');
  rerollOffers(w);
  assert.equal(w.offers[1], kept);
  chooseUpgrade(w, 0);
  assert.ok(w.offers.includes(kept));
  assert.equal(new Set(w.offers.map((o) => o.id)).size, w.offers.length);
  toggleLock(w, w.offers.indexOf(kept));
  assert.equal(w.locks, 0, 'a held card gives nothing back');
});
