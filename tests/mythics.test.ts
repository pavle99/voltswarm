import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hurtPlayer } from '../src/sim/player.ts';
import { step } from '../src/sim/step.ts';
import type { MythicId, World } from '../src/sim/types.ts';
import { banishOffer, chooseUpgrade, openLevelUp } from '../src/sim/upgrades.ts';
import { createWorld } from '../src/sim/world.ts';

function take(w: World, id: MythicId): void {
  w.status = 'levelup';
  w.pendingLevels = 1;
  w.offers = [{ kind: 'mythic', id, rarity: 'mythic', name: '', description: '', level: 1, maxLevel: 1, isNew: true }];
  chooseUpgrade(w, 0);
}

test('banishing replaces only that card', () => {
  const w = createWorld('banish');
  w.pendingLevels = 1;
  openLevelUp(w);
  const [first, gone, third] = w.offers;
  banishOffer(w, 1);
  assert.equal(w.offers[0], first);
  assert.equal(w.offers[2], third);
  assert.notEqual(w.offers[1]!.id, gone!.id);
});

test('mythics come up from level 5, one at a time, and never twice', () => {
  const w = createWorld('mythic');
  const seen = (level: number): number => {
    w.player.level = level;
    let n = 0;
    for (let i = 0; i < 2000; i++) {
      w.offers = [];
      openLevelUp(w);
      const mythics = w.offers.filter((o) => o.kind === 'mythic');
      assert.ok(mythics.length <= 1);
      assert.ok(mythics.every((o) => !w.mythics.includes(o.id as MythicId)));
      n += mythics.length;
    }
    return n;
  };
  assert.equal(seen(4), 0);
  take(w, 'twin');
  const count = seen(5);
  assert.ok(count > 20 && count < 160, String(count));
  assert.equal(w.stats.extraProjectiles, 2);
});

test('Glass Reactor trades health for damage', () => {
  const w = createWorld('glass');
  take(w, 'reactor');
  assert.equal(w.stats.damageMul, 2.5);
  assert.equal(w.player.maxHp, 50);
  assert.equal(w.player.hp, 50);
});

test('Phoenix Core saves the player exactly once', () => {
  const w = createWorld('phoenix');
  take(w, 'phoenix');
  hurtPlayer(w, 9999);
  assert.equal(w.status, 'playing');
  assert.equal(w.player.hp, w.player.maxHp);
  step(w, { x: 0, y: 0 });
  assert.equal(w.blasts.length, 0);
  w.player.invuln = 0;
  hurtPlayer(w, 9999);
  assert.equal(w.status, 'lost');
});

test('Chain Reaction spreads from kill to kill', () => {
  const w = createWorld('chain');
  take(w, 'chain');
  w.weapons = [{ id: 'arc', level: 1, boost: 100, timer: 0 }];
  // A row just within each other's blasts, too far apart for one arc to reach them all.
  for (let i = 0; i < 12; i++) {
    const e = w.enemies.acquire()!;
    const x = 100 + i * 70;
    Object.assign(e, { id: 100 + i, kind: 'drifter', x, y: 0, px: x, py: 0, radius: 13, hp: 5, maxHp: 50, speed: 0, damage: 0, xp: 0, phase: 'chase', flash: 0, bladeCd: 0, dead: false });
  }
  step(w, { x: 0, y: 0 });
  assert.equal(w.kills, 12);
});
