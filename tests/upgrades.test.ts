import { expect, test } from "vitest";

import { damageEnemy } from "../src/sim/combat.ts";
import { gainXp } from "../src/sim/loot/gems.ts";
import { computeStats, MAX_CRIT_CHANCE } from "../src/sim/stats.ts";
import { step } from "../src/sim/step.ts";
import { RARITIES, rarityFor } from "../src/sim/upgrades/rarity.ts";
import { chooseUpgrade, PASSIVE_INFO } from "../src/sim/upgrades/upgrades.ts";
import { WEAPON_INFO } from "../src/sim/upgrades/weapon-info.ts";
import { createWorld } from "../src/sim/world.ts";

const still = { x: 0, y: 0 };

test("level up pauses the game with three distinct offers", () => {
  const w = createWorld("lv");
  gainXp(w, w.player.xpToNext);
  step(w, still);
  expect(w.status).toBe("levelup");
  expect(new Set(w.offers.map((o) => o.id)).size).toBe(3);
  const tick = w.tick;
  step(w, still);
  expect(w.tick).toBe(tick);
  chooseUpgrade(w, 0);
  expect(w.status).toBe("playing");
});

test("the same seed and picks give the same offers", () => {
  const run = () => {
    const w = createWorld("offers");
    const seen: string[] = [];
    for (let i = 0; i < 10; i++) {
      gainXp(w, w.player.xpToNext);
      step(w, still);
      seen.push(w.offers.map((o) => o.id).join());
      chooseUpgrade(w, i % w.offers.length);
    }
    return seen;
  };
  expect(run()).toStrictEqual(run());
});

test("everything can be maxed, after which only a repair is offered", () => {
  const w = createWorld("max");
  gainXp(w, 1e6);
  step(w, still);
  const { lance: _, ...unlocked } = WEAPON_INFO;
  const total = [...Object.values(unlocked), ...Object.values(PASSIVE_INFO)].reduce((n, i) => n + i.maxLevel, 0);
  // Arc, Orbit and Pulse also get an evolution pick each.
  for (let i = 1; i < total + 3; i++) chooseUpgrade(w, 0);
  expect(w.weapons.every((weapon) => weapon.evolved)).toBeTruthy();
  expect(w.offers.map((o) => o.id)).toStrictEqual(["heal"]);
  expect(w.stats.extraProjectiles).toBe(3);
  const { plating } = w.power;
  expect(plating!).toBeGreaterThanOrEqual(5);
  expect(w.player.maxHp).toBe(100 + 20 * plating!);
});

test("a rarer pick is worth more of the same upgrade", () => {
  const w = createWorld("rarity");
  const take = (id: "overcharge" | "arc", rarity: "common" | "legendary") => {
    w.status = "levelup";
    w.pendingLevels = 1;
    const kind = id === "arc" ? "weapon" : "passive";
    w.offers = [{ kind, id, rarity, name: "", description: "", level: 2, maxLevel: 5, isNew: false }];
    chooseUpgrade(w, 0);
  };
  take("overcharge", "legendary");
  expect(w.passives.overcharge).toBe(2);
  expect(Math.abs(w.stats.damageMul - 1.36)).toBeLessThan(1e-9);
  take("arc", "legendary");
  expect(Math.abs(w.weapons[0].boost - 1.6)).toBeLessThan(1e-9);
});

test("critical hits multiply damage and stay under the cap", () => {
  const w = createWorld("crit");
  const e = w.enemies.acquire()!;
  Object.assign(e, { kind: "drifter", hp: 100, dead: false });
  w.stats.critChance = 1;
  w.stats.critMul = 3;
  damageEnemy(w, e, 10, "arc");
  expect(e.hp).toBe(70);
  damageEnemy(w, e, 10, "arc", 0, 0, false);
  expect(w.damageBy.arc).toBe(40);
  expect(e.hp).toBe(60);
  w.power = { targeting: 99 };
  expect(computeStats(w).critChance).toBe(MAX_CRIT_CHANCE);
});

test("rarity odds cover the whole roll", () => {
  expect(rarityFor(0)).toBe("legendary");
  expect(rarityFor(0.999999)).toBe("common");
  expect(Math.abs(Object.values(RARITIES).reduce((n, r) => n + r.chance, 0) - 1)).toBeLessThan(1e-9);
});

test("each level remembers the rarity it was taken at", () => {
  const w = createWorld("history");
  gainXp(w, w.player.xpToNext);
  step(w, still);
  const offer = w.offers[0];
  chooseUpgrade(w, 0);
  const id = offer.id as keyof typeof w.history;
  expect(w.history[id]?.[offer.level - 1]).toBe(offer.rarity);
});
