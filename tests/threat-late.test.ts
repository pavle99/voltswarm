/** Everything that reads a threat level's growing rules has to read them as they stand now, not as they started. */
import { expect, test } from "vitest";

import { radialShot } from "../src/sim/bosses/boss-shots.ts";
import { enterFight } from "../src/sim/bosses/fight.ts";
import { updateSunderer } from "../src/sim/bosses/sunderer.ts";
import { DT } from "../src/sim/constants.ts";
import { updateDash } from "../src/sim/dash.ts";
import { updateEnemies } from "../src/sim/enemies/enemies.ts";
import { addEnemy, setPhase } from "../src/sim/enemies/enemy-core.ts";
import { FIRST_SURGE, SURGE_EVERY, updateSpawner } from "../src/sim/enemies/spawner.ts";
import { updateSwarms } from "../src/sim/enemies/swarms.ts";
import { applyPickup } from "../src/sim/loot/pickups.ts";
import { defaultLoadout } from "../src/sim/meta/meta.ts";
import { MAX_THREAT, ruleNow } from "../src/sim/meta/threat.ts";
import { addSite, updateSites } from "../src/sim/sites.ts";
import type { World } from "../src/sim/types.ts";
import { createWorld } from "../src/sim/world.ts";

const LATE = 500;

function at(threat: number, seconds = LATE): World {
  const w = createWorld("threat-late", [], { ...defaultLoadout(), threat });
  w.weapons.length = 0;
  w.tick = Math.round(seconds / DT);
  w.time = w.tick * DT;
  return w;
}

type Rule = Parameters<typeof ruleNow>[1];

/** How much bigger `measure` comes out at the top level than at level 0. */
function growth(measure: (w: World) => number, seconds = LATE): number {
  return measure(at(MAX_THREAT, seconds)) / measure(at(0, seconds));
}

const now = (rule: Rule, seconds = LATE) => ruleNow(at(MAX_THREAT, seconds), rule);

test("shots and boss attacks hit as hard as the level does by now", () => {
  const spit = (w: World) => {
    const e = addEnemy(w, "spitter", 300, 0)!;
    setPhase(e, "aim", DT / 2);
    updateEnemies(w);
    return w.shots.items[0].damage;
  };
  const bossShot = (w: World) => {
    radialShot(w, 0, 0, 0, 0, 1, 14, 1, "boss shot");
    return w.shots.items[0].damage;
  };
  expect(growth(spit)).toBeCloseTo(now("enemyDamage"));
  expect(growth(bossShot)).toBeCloseTo(now("enemyDamage"));
});

test("both Sunderer attacks hit as hard as the level does by now", () => {
  const hurtBy = (attack: "cleaveWindup" | "collapse") => (w: World) => {
    const boss = enterFight(w, addEnemy(w, "boss", 200, 0)!, "sunderer");
    w.player.hp = w.player.maxHp = 1e6;
    for (let i = 0; i < 1800; i++) {
      const { hp } = w.player;
      const { phase } = boss;
      w.player.invuln = 0;
      updateSunderer(w, boss);
      if (phase === attack && w.player.hp < hp) return hp - w.player.hp;
    }
    return 0;
  };
  // Damage is rounded to whole numbers.
  expect(growth(hurtBy("cleaveWindup"))).toBeCloseTo(now("enemyDamage"), 0);
  expect(growth(hurtBy("collapse"))).toBeCloseTo(now("enemyDamage"), 0);
  expect(growth(hurtBy("collapse"))).toBeGreaterThan(at(MAX_THREAT).rules.enemyDamage * 1.5);
});

test("the Overload pickup and the leap's landing keep up with enemy health", () => {
  const lost = (blast: (w: World) => void) => (w: World) => {
    const e = addEnemy(w, "bulwark", 50, 0)!;
    e.hp = e.maxHp = 1e9;
    updateEnemies(w);
    blast(w);
    return e.maxHp - e.hp;
  };
  const bomb = lost((w) => applyPickup(w, "bomb"));
  const slam = lost((w) => {
    w.stats.critChance = 0;
    w.dash.landed = true;
    updateDash(w);
  });
  expect(growth(bomb)).toBeCloseTo(now("enemyHp"));
  expect(growth(slam)).toBeCloseTo(now("enemyHp"));
});

test("an enemy done marching chases at the level's speed", () => {
  const chase = (w: World) => {
    const e = addEnemy(w, "drifter", 400, 0)!;
    e.speed = 1;
    setPhase(e, "march", DT / 2);
    updateEnemies(w);
    return e.speed;
  };
  expect(growth(chase)).toBeCloseTo(now("enemySpeed"));
});

test("ordinary spawns, closing rings, swarm events and hold zones bring the level's numbers", () => {
  const spawned = (w: World) => {
    for (let i = 0; i < 300; i++) updateSpawner(w);
    return w.enemies.count;
  };
  // A little after a ring, so none falls into the five seconds.
  expect(growth(spawned)).toBeCloseTo(now("spawnRate"), 1);

  const ringAt = FIRST_SURGE + 8 * SURGE_EVERY;
  const ring = (w: World) => {
    updateSpawner(w);
    return w.enemies.items.slice(0, w.enemies.count).filter((e) => Math.hypot(e.x, e.y) < 1010).length;
  };
  expect(growth(ring, ringAt)).toBeCloseTo(now("spawnRate", ringAt), 1);

  const swarm = (w: World) => {
    Object.assign(w.swarm, { strikeAt: w.tick, kind: "ring", dirX: 1, dirY: 0 });
    updateSwarms(w);
    return w.enemies.count;
  };
  expect(growth(swarm)).toBeCloseTo(now("spawnRate"), 1);
  expect(growth((w) => (swarm(w), w.enemies.items[0].speed))).toBeCloseTo(now("enemySpeed"));

  const zone = (w: World) => {
    addSite(w, "zone", 0, 0);
    for (let i = 0; i < 300; i++) updateSites(w);
    return w.enemies.count;
  };
  expect(growth(zone) / now("spawnRate")).toBeCloseTo(1, 1);
});
