// The ranks, the five later modifiers, the places where they meet, and saves from before them.
import { expect, test } from "vitest";

import { sightFade } from "../src/render/clarity.ts";
import { damageEnemy, modDamage } from "../src/sim/combat.ts";
import { BOSS_SECONDS, DT, SCAR_MOST, SCAR_STEP } from "../src/sim/constants.ts";
import { bossDue, overloadAt } from "../src/sim/endless.ts";
import { addEnemy, makeElite } from "../src/sim/enemies/enemy-core.ts";
import { crowded } from "../src/sim/enemies/spawner.ts";
import { dailyModifiers } from "../src/sim/meta/daily.ts";
import {
  isModifierPick,
  MODIFIER_IDS,
  MODIFIER_PICKS,
  modifierInfo,
  ORIGINAL_IDS,
  pickOf,
  rulesFor,
  scoreMultiplier,
} from "../src/sim/meta/modifiers.ts";
import type { ModifierId, ModifierPick } from "../src/sim/meta/rules.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { hurtPlayer } from "../src/sim/player.ts";
import { damageScale, hpScale, speedScale } from "../src/sim/scaling.ts";
import { computeStats, scarShare } from "../src/sim/stats.ts";
import { step } from "../src/sim/step.ts";
import type { Offer, World } from "../src/sim/types.ts";
import { isBoon } from "../src/sim/upgrades/boon-info.ts";
import { MYTHIC_LEVELS } from "../src/sim/upgrades/mythic-offer.ts";
import { banishOffer, openPending, rerollOffers, toggleLock } from "../src/sim/upgrades/upgrades.ts";
import { WEAPON_INFO } from "../src/sim/upgrades/weapon-info.ts";
import { createWorld } from "../src/sim/world.ts";
import { finished } from "./build-world.ts";

const RANKED: readonly ModifierId[] = ["hardened", "swarm", "frenzy"];

test("the ranks are rank 1 as before, and each one above is harder and pays more", () => {
  expect(rulesFor(["hardened"]).enemyHp).toBe(1.5);
  expect(rulesFor(["swarm"]).spawnRate).toBe(1.5);
  expect(rulesFor(["frenzy"])).toMatchObject({ enemySpeed: 1.25, enemyDamage: 1.25 });
  for (const id of RANKED) {
    const picks = MODIFIER_PICKS.filter((pick) => modifierInfo(pick).id === id);
    expect(picks.length).toBeGreaterThan(1);
    for (let i = 1; i < picks.length; i++) {
      const [lower, higher] = [modifierInfo(picks[i - 1]), modifierInfo(picks[i])];
      expect(higher.factor).toBeGreaterThan(lower.factor);
      const [a, b] = [rulesFor([lower.id === id ? picks[i - 1] : picks[i]]), rulesFor([picks[i]])];
      expect(b.enemyHp + b.spawnRate + b.enemySpeed + b.enemyDamage).toBeGreaterThan(
        a.enemyHp + a.spawnRate + a.enemySpeed + a.enemyDamage,
      );
    }
  }
});

test.each(MODIFIER_PICKS)("%s changes the rules, pays, and runs and saves", (pick) => {
  expect(rulesFor([pick])).not.toStrictEqual(rulesFor([]));
  expect(scoreMultiplier([pick])).toBeGreaterThan(1);
  const w = createWorld("every", [pick]);
  w.godMode = true;
  for (let i = 0; i < 600; i++) step(w, { x: 1, y: 0 });
  const copy = restoreRun(serializeRun(w))!;
  expect(copy.modifiers).toStrictEqual([pick]);
  expect(copy.rules).toStrictEqual(w.rules);
});

test("only real ids and ranks count as picks", () => {
  expect(MODIFIER_PICKS).toHaveLength(16);
  for (const bad of ["fragile:2", "swarm:3", "hardened:1", "nothing", 3]) expect(isModifierPick(bad)).toBe(false);
  expect(pickOf("frenzy", 3)).toBe("frenzy:3");
});

test("the daily run keeps to the first six at rank 1", () => {
  for (let day = 1; day <= 60; day++)
    for (const id of dailyModifiers(`2027-03-${day}`)) expect(ORIGINAL_IDS).toContain(id);
});

const withModifiers = (...picks: ModifierPick[]): World => createWorld("mods", picks);

test("Scarred takes max HP with each hit that costs health, down to a floor", () => {
  const w = withModifiers("scarred");
  const full = w.player.maxHp;
  w.player.shield = 5;
  w.player.invuln = 0;
  hurtPlayer(w, 5, "drifter");
  expect(w.scars).toBe(0);
  w.player.invuln = 0;
  hurtPlayer(w, 1, "drifter");
  expect(w.player.maxHp).toBeCloseTo(full * (1 - SCAR_STEP));
  for (let i = 0; i < 80; i++) {
    w.player.invuln = 0;
    w.player.hp = w.player.maxHp;
    hurtPlayer(w, 1, "drifter");
  }
  expect(w.player.maxHp).toBeCloseTo(full * (1 - SCAR_MOST));
  expect(scarShare(w.scars)).toBe(1 - SCAR_MOST);
});

test("the loss survives Fragile, Plating, the Reactor and a save", () => {
  const w = withModifiers("scarred", "fragile");
  w.scars = 10;
  w.stats = computeStats(w);
  const scarred = w.stats.maxHp;
  expect(scarred).toBeCloseTo(50 * 0.8);
  w.passives.plating = 2;
  w.stats = computeStats(w);
  const plated = w.stats.maxHp;
  w.scars = 0;
  w.stats = computeStats(w);
  expect(plated).toBeCloseTo(w.stats.maxHp * 0.8);
  w.scars = 10;
  w.mythics = ["reactor"];
  w.stats = computeStats(w);
  const fed = w.stats.maxHp;
  w.scars = 0;
  w.stats = computeStats(w);
  expect(fed).toBeCloseTo(w.stats.maxHp * 0.8);
  w.scars = 10;
  w.stats = computeStats(w);
  expect(restoreRun(serializeRun(w))!.stats.maxHp).toBeCloseTo(w.stats.maxHp);
});

test("Shielded takes the first hit from any source, and neither boss nor Reaver has it", () => {
  const w = withModifiers("shielded");
  for (const hit of [
    (e: Parameters<typeof damageEnemy>[1]) => damageEnemy(w, e, 1e9, "arc"),
    (e: Parameters<typeof damageEnemy>[1]) => modDamage(w, e, 1e9, "arc"),
    (e: Parameters<typeof damageEnemy>[1]) => damageEnemy(w, e, 1e9, "bomb"),
  ]) {
    const e = addEnemy(w, "drifter", 300, 0)!;
    expect(e.coat).toBe(true);
    hit(e);
    expect(e.dead).toBe(false);
    expect(e.hp).toBe(e.maxHp);
    hit(e);
    expect(e.dead).toBe(true);
  }
  expect(addEnemy(w, "boss", 500, 0)!.coat).toBe(false);
  expect(addEnemy(w, "reaver", 500, 0)!.coat).toBe(false);
  expect(addEnemy(createWorld("bare"), "drifter", 300, 0)!.coat).toBe(false);
});

test("a twin elite has a coat too, and loses it before its own defences", () => {
  const w = createWorld("twin", ["shielded"], { ...createWorld("x").loadout, threat: 9 });
  const e = addEnemy(w, "drifter", 300, 0)!;
  makeElite(e);
  const hp = e.hp;
  damageEnemy(w, e, 1e9, "arc");
  expect(e.hp).toBe(hp);
  expect(e.coat).toBe(false);
});

const isWeapon = (o: Offer): boolean => o.id in WEAPON_INFO;

test("Short Draft deals two at a level, a Mythic and with locks and rerolls", () => {
  const w = withModifiers("draft");
  Object.assign(w, { locks: 5, rerolls: 5, banishes: 5, pendingLevels: 4 });
  w.player.level = 2;
  openPending(w);
  expect(w.offers).toHaveLength(2);
  toggleLock(w, 0);
  const kept = w.offers[0].id;
  rerollOffers(w);
  expect(w.offers).toHaveLength(2);
  expect(w.offers[0].id).toBe(kept);
  banishOffer(w, 1);
  expect(w.offers).toHaveLength(2);
  const mythic = withModifiers("draft");
  mythic.player.level = MYTHIC_LEVELS[0];
  mythic.pendingLevels = 1;
  openPending(mythic);
  expect(mythic.offers.every((o) => o.kind === "mythic")).toBe(true);
  expect(mythic.offers.length).toBeLessThanOrEqual(3);
});

test("Short Draft's Overdrive holds one weapon card and one other", () => {
  for (let seed = 0; seed < 20; seed++) {
    const w = finished(`draft-${seed}`);
    w.rules = rulesFor(["draft"]);
    for (const weapon of w.weapons) weapon.mods = ["echo", "chill"];
    w.mythics = ["chain", "conductor", "halo"];
    w.endless = { from: 0, points: 0, bosses: 0, nextBoss: 1e9 };
    w.player.level = 60;
    openPending(w);
    if (!w.offers.some(isBoon)) continue;
    expect(w.offers).toHaveLength(2);
    expect(w.offers.filter(isWeapon)).toHaveLength(1);
  }
});

test("Early Boss moves the boss, the overload and what comes before them", () => {
  const w = withModifiers("early");
  const plain = createWorld("mods");
  expect(bossDue(w)).toBe(BOSS_SECONDS - 120);
  expect(overloadAt(w)).toBe(overloadAt(plain) - 120);
  expect(w.siteSchedule.next).toBeLessThan(plain.siteSchedule.next);
  expect(w.swarm.next).toBeLessThan(plain.swarm.next);
});

test("Early Boss at Threat 10 brings both bosses at 7:00 and nothing scheduled after them", () => {
  const w = createWorld("early-10", ["early"], { ...createWorld("x").loadout, threat: 10 });
  w.godMode = true;
  w.weapons.length = 0;
  const due = bossDue(w);
  w.time = due - 1;
  w.tick = Math.round(w.time / DT);
  for (let i = 0; i < 180; i++) step(w, { x: 0, y: 0 });
  expect(w.bosses.length).toBe(2);
  expect(w.siteSchedule.next).toBeGreaterThanOrEqual(due);
});

test("saves from before scars and coats load", () => {
  const w = createWorld("old", ["fragile", "swarm"]);
  w.godMode = true;
  for (let i = 0; i < 600; i++) step(w, { x: 1, y: 0 });
  const data = JSON.parse(serializeRun(w)) as { plain: Partial<World>; pools: { coat?: boolean }[][] };
  delete data.plain.scars;
  for (const pool of data.pools) for (const item of pool) delete item.coat;
  const back = restoreRun(JSON.stringify(data))!;
  expect(back.scars).toBe(0);
  expect(back.modifiers).toStrictEqual(["fragile", "swarm"]);
  expect(back.stats.maxHp).toBe(w.stats.maxHp);
  expect(back.enemies.items.slice(0, back.enemies.count).some((e) => e.coat)).toBe(false);
});

test("eleven modifiers, and Full Load's six are the first", () => {
  expect(MODIFIER_IDS).toHaveLength(11);
  expect(MODIFIER_IDS.slice(0, 6)).toStrictEqual(ORIGINAL_IDS);
});

test("Blackout lights enemies near the ship, fades them further out and shows none beyond its sight", () => {
  const { sight } = rulesFor(["blackout"]);
  expect(sightFade(100, 0, sight)).toBe(1);
  expect(sightFade(sight * 0.85, 0, sight)).toBeGreaterThan(0);
  expect(sightFade(sight * 0.85, 0, sight)).toBeLessThan(1);
  expect(sightFade(0, sight, sight)).toBe(0);
  expect(sightFade(5000, 0, Infinity)).toBe(1);
});

test("an earlier boss meets enemies grown as far as the usual one does", () => {
  const early = BOSS_SECONDS - 120;
  expect(hpScale(early, early)).toBeCloseTo(hpScale(BOSS_SECONDS));
  expect(speedScale(early, early)).toBeCloseTo(speedScale(BOSS_SECONDS));
  expect(damageScale(early, early)).toBeCloseTo(damageScale(BOSS_SECONDS));
});

test("the higher Swarm rank stops adding enemies short of the limit", () => {
  const world = createWorld("cap", ["swarm:2"]);
  let n = 0;
  while (!crowded(world)) addEnemy(world, "drifter", n++ % 900, 0);
  expect(world.enemies.count).toBe(1750);
});
