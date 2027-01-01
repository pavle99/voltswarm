import { describe, expect, test } from "vitest";

import { enterFight } from "../src/sim/bosses/fight.ts";
import { ARENA_HALF } from "../src/sim/constants.ts";
import { DASHES } from "../src/sim/dash.ts";
import { addEnemy } from "../src/sim/enemies/enemy-core.ts";
import { dropChest } from "../src/sim/loot/chests.ts";
import { addPickup } from "../src/sim/loot/drops.ts";
import { dropGem } from "../src/sim/loot/gems.ts";
import { defaultLoadout, type ShipId } from "../src/sim/meta/meta.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { addSite } from "../src/sim/sites.ts";
import { step } from "../src/sim/step.ts";
import { coverAt, openWay } from "../src/sim/terrain/cover.ts";
import { BLAST_RADIUS, FUSE_SECONDS } from "../src/sim/terrain/fuse.ts";
import { COVER_GAP, createTerrain, REACTOR_COUNT, START_CLEAR, WALL_CLEAR } from "../src/sim/terrain/layout.ts";
import { RECOVER_SECONDS, WAKE_SECONDS } from "../src/sim/terrain/reactors.ts";
import type { Cover, Reactor } from "../src/sim/terrain/terrain-state.ts";
import type { StageId, World } from "../src/sim/types.ts";
import { createWorld } from "../src/sim/world.ts";

const STAGES: StageId[] = ["grid", "rift", "foundry"];
const still = { x: 0, y: 0 };

/** A quiet world with exactly the cover and reactors given. */
function arena(cover: Cover[] = [], reactors: Reactor[] = [], ship: ShipId = "spark"): World {
  const w = createWorld("terrain", [], { ...defaultLoadout(), ship });
  w.weapons = [];
  w.terrain = { cover, reactors };
  return w;
}

const block = (x: number, y: number): Cover => ({ x, y, radius: 60 });
const reactor = (phase: Reactor["phase"], x = 0, y = 0): Reactor => ({ x, y, phase, charge: 0, timer: 0 });

/** A dead enemy beside (x, y), for a reactor to count on the next tick. */
function killAt(w: World, x: number, y: number): void {
  const e = addEnemy(w, "drifter", x, y)!;
  e.hp = 0;
  e.dead = true;
  step(w, still);
}

function wait(w: World, seconds: number): void {
  for (let i = 0; i < Math.ceil(seconds * 60); i++) step(w, still);
}

describe("the layout", () => {
  test("is the same for the same seed and stage", () => {
    for (const stage of STAGES) expect(createTerrain("abc", stage)).toEqual(createTerrain("abc", stage));
    expect(createTerrain("abc", "rift")).not.toEqual(createTerrain("abd", "rift"));
  });

  test("leaves the start, the wall and wide ways between clear, on any seed", () => {
    for (const stage of STAGES)
      for (let i = 0; i < 200; i++) {
        const { cover, reactors } = createTerrain(`seed${i}`, stage);
        expect(reactors).toHaveLength(REACTOR_COUNT);
        expect(cover.length).toBeGreaterThanOrEqual(5);
        for (const [n, c] of cover.entries()) {
          expect(Math.hypot(c.x, c.y) - c.radius).toBeGreaterThanOrEqual(START_CLEAR);
          expect(ARENA_HALF - Math.max(Math.abs(c.x), Math.abs(c.y)) - c.radius).toBeGreaterThanOrEqual(WALL_CLEAR);
          for (const o of cover.slice(n + 1))
            expect(Math.hypot(c.x - o.x, c.y - o.y) - c.radius - o.radius).toBeGreaterThanOrEqual(COVER_GAP);
          for (const r of reactors) expect(Math.hypot(c.x - r.x, c.y - r.y)).toBeGreaterThan(c.radius + 100);
        }
      }
  });
});

describe("cover", () => {
  test("nothing is put inside it", () => {
    const w = arena([block(500, 0)]);
    const out = (at: { x: number; y: number }, radius: number): boolean => !coverAt(w.terrain, at.x, at.y, radius);
    const e = addEnemy(w, "drifter", 505, 5)!;
    expect(out(e, e.radius - 0.1)).toBe(true);
    dropGem(w, 500, 0, 1);
    expect(out(w.gems.items[0], 7)).toBe(true);
    addPickup(w, "heal", 500, 10);
    expect(out(w.pickups.items[0], 19)).toBe(true);
    dropChest(w, 490, 0);
    expect(out(w.chests.items[0], 23)).toBe(true);
    addSite(w, "zone", 500, 0);
    expect(out(w.sites.items[0], 60)).toBe(true);
  });

  test("stops an enemy shot before it reaches the ship", () => {
    const w = arena([block(400, 0)]);
    const s = w.shots.acquire()!;
    Object.assign(s, { x: 600, y: 0, px: 600, py: 0, vx: -260, vy: 0, life: 3, radius: 7, damage: 50 });
    wait(w, 3);
    expect(w.shots.count).toBe(0);
    expect(w.player.hp).toBe(w.player.maxHp);
  });

  test("the ship slides round it and is never inside", () => {
    const w = arena([block(200, 10)]);
    for (let i = 0; i < 240; i++) {
      step(w, { x: 1, y: 0 });
      expect(coverAt(w.terrain, w.player.x, w.player.y, w.player.radius - 0.1)).toBeNull();
    }
    expect(w.player.x).toBeGreaterThan(400);
  });

  test("an enemy coming dead on gets round it", () => {
    const w = arena([block(300, 0)]);
    w.godMode = true;
    const e = addEnemy(w, "drifter", 500, 0)!;
    for (let i = 0; i < 600 && e.x > 100; i++) {
      step(w, still);
      expect(coverAt(w.terrain, e.x, e.y, e.radius - 0.1)).toBeNull();
    }
    expect(e.x).toBeLessThanOrEqual(100);
  });

  test("an enemy far faster than its kind is still kept out", () => {
    const w = arena([block(150, 0)]);
    w.godMode = true;
    const e = addEnemy(w, "drifter", 400, 0)!;
    e.speed = 900;
    for (let i = 0; i < 60; i++) {
      step(w, still);
      expect(coverAt(w.terrain, e.x, e.y, e.radius - 1)).toBeFalsy();
    }
    expect(e.x).toBeLessThan(90);
  });

  test.each(["spark", "wisp", "bastion"] as ShipId[])("%s's ability passes over it and lands outside", (ship) => {
    const inTheWay = arena([block(100, 0)], [], ship);
    step(inTheWay, { x: 0, y: 0, dash: true });
    wait(inTheWay, 1);
    expect(inTheWay.player.x).toBeGreaterThan(160);

    const onTheSpot = arena([block(DASHES[ship].distance, 0)], [], ship);
    step(onTheSpot, { x: 0, y: 0, dash: true });
    wait(onTheSpot, 1);
    const { x, y, radius } = onTheSpot.player;
    expect(coverAt(onTheSpot.terrain, x, y, radius - 0.1)).toBeNull();
  });

  test("a ring's gap turns away from it", () => {
    const w = arena([block(250, 0)]);
    expect(openWay(w, 0, 0, 0, 450)).not.toBe(0);
    expect(openWay(w, 0, 0, Math.PI, 450)).toBe(Math.PI);
  });
});

describe("a reactor", () => {
  test("charges from kills nearby and no others", () => {
    const w = arena([], [reactor("idle", 600, 0)]);
    w.tick = WAKE_SECONDS * 60;
    killAt(w, -1200, 900);
    expect(w.terrain.reactors[0].charge).toBe(0);
    for (let i = 0; i < 40 && w.terrain.reactors[0].phase === "idle"; i++) killAt(w, 650, 0);
    expect(w.terrain.reactors[0].phase).toBe("ready");
  });

  test("sleeps through the start of the run, however much dies beside it", () => {
    const w = arena([], [reactor("idle", 600, 0)]);
    w.tick = (WAKE_SECONDS - 2) * 60;
    for (let i = 0; i < 60; i++) killAt(w, 650, 0);
    expect(w.terrain.reactors[0].charge).toBe(0);
    w.tick = WAKE_SECONDS * 60;
    killAt(w, 650, 0);
    expect(w.terrain.reactors[0].charge).toBeGreaterThan(0);
  });

  test.each(["spark", "wisp", "bastion"] as ShipId[])(
    "lets a %s without Drive fly straight on and get clear",
    (ship) => {
      const w = arena([], [reactor("ready", 300, 0)], ship);
      const r = w.terrain.reactors[0];
      let lit = false;
      for (let i = 0; i < 600 && r.phase !== "spent"; i++) {
        step(w, { x: 1, y: 0 });
        lit ||= r.phase === "fuse";
      }
      expect(lit).toBe(true);
      expect(r.phase).toBe("spent");
      // With a little to spare, for a turn or a late start.
      expect(Math.hypot(w.player.x - r.x, w.player.y - r.y)).toBeGreaterThan(BLAST_RADIUS + 10);
    },
  );

  test("is set off by touch, blows after the fuse, and recovers", () => {
    const w = arena([], [reactor("ready")]);
    step(w, still);
    const r = w.terrain.reactors[0];
    expect(r.phase).toBe("fuse");
    const near = addEnemy(w, "bulwark", 300, 0)!;
    const elite = addEnemy(w, "bulwark", -300, 0)!;
    elite.elite = true;
    const far = addEnemy(w, "bulwark", 0, BLAST_RADIUS + 500)!;
    near.speed = elite.speed = far.speed = 0;
    w.godMode = true;
    wait(w, FUSE_SECONDS + 0.1);
    expect(r.phase).toBe("spent");
    expect(near.hp).toBeLessThan(near.maxHp * 0.2);
    expect(elite.hp).toBeGreaterThan(elite.maxHp * 0.8);
    expect(far.hp).toBe(far.maxHp);
    expect(w.damageBy.reactor).toBeGreaterThan(0);
    wait(w, RECOVER_SECONDS);
    expect(r.phase).toBe("idle");
  });

  test("draws the swarm in while the fuse burns", () => {
    const w = arena([], [reactor("ready")]);
    w.godMode = true;
    step(w, still);
    const e = addEnemy(w, "drifter", 600, 0)!;
    e.speed = 0;
    wait(w, 1);
    expect(e.x).toBeLessThan(520);
  });

  test("hurts the ship that stays, not the one that left", () => {
    const stays = arena([], [reactor("ready")]);
    step(stays, still);
    wait(stays, FUSE_SECONDS + 0.1);
    expect(stays.player.hp).toBeLessThan(stays.player.maxHp);

    const left = arena([], [reactor("ready")]);
    step(left, still);
    left.player.x = left.player.px = BLAST_RADIUS + 100;
    wait(left, FUSE_SECONDS + 0.1);
    expect(left.player.hp).toBe(left.player.maxHp);
  });

  test("sends the gems inside the blast to the ship, and no others", () => {
    const w = arena([], [reactor("ready")]);
    w.godMode = true;
    step(w, still);
    w.player.x = w.player.px = 250;
    dropGem(w, -200, 0, 1);
    dropGem(w, 0, BLAST_RADIUS + 100, 1);
    wait(w, FUSE_SECONDS + 1);
    expect(w.gems.count).toBe(1);
    expect(w.gems.items[0].y).toBeGreaterThan(BLAST_RADIUS);
  });

  test("is set off by dashing through it", () => {
    const w = arena([], [reactor("ready", 100, 0)]);
    step(w, { x: 0, y: 0, dash: true });
    expect(w.terrain.reactors[0].phase).toBe("fuse");
  });

  test("takes only its share of a boss", () => {
    const w = arena([], [reactor("ready")]);
    w.godMode = true;
    step(w, still);
    const boss = addEnemy(w, "boss", 200, 0)!;
    enterFight(w, boss, "core");
    boss.speed = 0;
    wait(w, FUSE_SECONDS + 0.1);
    expect(boss.hp).toBeLessThan(boss.maxHp);
    expect(boss.hp).toBeGreaterThanOrEqual(boss.maxHp * 0.95);
  });
});

test("a saved run keeps its map and reactors, and an older one gets none", () => {
  const w = createWorld("keep");
  w.terrain.reactors[0].phase = "spent";
  w.terrain.reactors[0].timer = 7;
  expect(restoreRun(serializeRun(w))!.terrain).toEqual(w.terrain);
  const old = JSON.parse(serializeRun(w)) as { plain: { terrain?: unknown } };
  delete old.plain.terrain;
  expect(restoreRun(JSON.stringify(old))!.terrain).toEqual({ cover: [], reactors: [] });
});
