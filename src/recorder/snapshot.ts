/** The parts of a run that go into its record, as plain data. Reads only. */
import type { Offer, World } from "../sim/types.ts";

const tenth = (n: number): number => Math.round(n * 10) / 10;

/** Damage dealt so far by each of the player's sources. */
const damageBy = (world: World): Record<string, number> =>
  Object.fromEntries(Object.entries(world.damageBy).map(([source, value]) => [source, Math.round(value ?? 0)]));

export const build = (world: World) => ({
  weapons: world.weapons.map((w) => ({ id: w.id, level: w.level, evolved: w.evolved, mods: w.mods })),
  passives: { ...world.passives },
  mythics: [...world.mythics],
  boons: { ...world.boons.taken },
});

export const offerList = (offers: readonly Offer[]) =>
  offers.map((o) => ({ kind: o.kind, id: o.id, rarity: o.rarity, level: o.level, locked: o.locked, times: o.times }));

/** The mini-boss or boss on the field, if any. */
function bigOnes(world: World): { boss?: number; reaver?: number } {
  const found: { boss?: number; reaver?: number } = {};
  if (world.boss && !world.boss.dead) found.boss = Math.ceil(world.boss.hp);
  if (world.miniBoss.status !== "here") return found;
  for (let i = 0; i < world.enemies.count; i++) {
    const e = world.enemies.items[i];
    if (e.kind === "reaver" && !e.dead) found.reaver = Math.ceil(e.hp);
  }
  return found;
}

export const sample = (world: World, speed: number) => ({
  hp: tenth(world.player.hp),
  maxHp: world.player.maxHp,
  shield: tenth(world.player.shield),
  level: world.player.level,
  xp: Math.round(world.player.xp),
  kills: world.kills,
  enemies: world.enemies.count,
  x: Math.round(world.player.x),
  y: Math.round(world.player.y),
  speed,
  ...bigOnes(world),
  damageBy: damageBy(world),
});

/** Everything about how a run started. */
export const header = (world: World) => ({
  seed: world.seed,
  daily: world.daily,
  ship: world.loadout.ship,
  weapon: world.loadout.weapon,
  stage: world.loadout.stage,
  threat: world.loadout.threat,
  modifiers: [...world.modifiers],
  loadout: world.loadout,
});

export const summary = (world: World) => ({
  level: world.player.level,
  kills: world.kills,
  hp: tenth(world.player.hp),
  shield: tenth(world.player.shield),
  ...build(world),
  damageBy: damageBy(world),
});

/** Two worlds with the same key can be the same run, saved and loaded again. */
export const runKey = (world: World): string =>
  JSON.stringify([world.seed, world.daily, world.modifiers, world.loadout]);
