import { expect, test } from "vitest";

import { damageEnemy } from "../src/sim/combat.ts";
import { DT } from "../src/sim/constants.ts";
import { drawMods, modPairs } from "../src/sim/mods/choice.ts";
import { SALVAGE } from "../src/sim/mods/tuning.ts";
import type { Enemy, WeaponId, World } from "../src/sim/types.ts";
import { dummy, emptyWorld } from "./mythic-world.ts";

/** A hurt player whose named weapons carry Salvage, and one elite. */
function hunt(...ids: WeaponId[]): [World, Enemy] {
  const w = emptyWorld();
  w.weapons = ids.map((id) => ({ id, level: 1, boost: 1, timer: 0, mods: ["salvage"] }));
  w.player.maxHp = 200;
  w.player.hp = 100;
  dummy(w, 100, 0, 1000, "drifter");
  const e = w.enemies.items[0];
  e.elite = true;
  return [w, e];
}

const hit = (w: World, e: Enemy, source: WeaponId, damage = 10): void => damageEnemy(w, e, damage, source, 0, 0, false);

test("an elite its weapon hit repairs 10% of max HP when destroyed", () => {
  const [w, e] = hunt("arc");
  hit(w, e, "arc", 5000);
  expect(w.player.hp).toBe(100 + 200 * SALVAGE.share);
});

test("the hit counts for a few seconds, whatever finishes the elite off", () => {
  const [w, e] = hunt("arc");
  hit(w, e, "arc");
  w.tick += Math.round(SALVAGE.seconds / DT) - 1;
  hit(w, e, "orbit", 5000);
  expect(w.player.hp).toBe(120);

  const [late, old] = hunt("arc");
  hit(late, old, "arc");
  late.tick += Math.round(SALVAGE.seconds / DT);
  hit(late, old, "orbit", 5000);
  expect(late.player.hp).toBe(100);
});

test("two weapons with it repair once for one elite", () => {
  const [w, e] = hunt("arc", "orbit");
  hit(w, e, "arc");
  hit(w, e, "orbit", 5000);
  expect(w.player.hp).toBe(120);
});

test("an ordinary enemy repairs nothing", () => {
  const [w, e] = hunt("arc");
  e.elite = false;
  hit(w, e, "arc", 5000);
  expect(w.player.hp).toBe(100);
});

test("with no repair it does nothing and is never offered, and neither is Leech", () => {
  const [w, e] = hunt("arc");
  w.rules.healDrops = false;
  hit(w, e, "arc", 5000);
  expect(w.player.hp).toBe(100);

  w.weapons = [{ id: "arc", level: 1, boost: 1, timer: 0 }];
  const offered = modPairs(w).map((p) => p.mod);
  expect(offered).not.toContain("salvage");
  expect(offered).not.toContain("leech");
  expect(drawMods(w, 20).map((o) => o.id)).not.toContain("salvage");
  w.rules.healDrops = true;
  expect(modPairs(w).map((p) => p.mod)).toEqual(expect.arrayContaining(["salvage", "leech"]));
});
