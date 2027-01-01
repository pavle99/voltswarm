import { expect, test } from "vitest";

import { damageEnemy, removeDeadEnemies } from "../src/sim/combat.ts";
import { BOSS_SECONDS, DT, VIEW_HEIGHT } from "../src/sim/constants.ts";
import { addEnemy } from "../src/sim/enemies/enemy-core.ts";
import { CLUSTER_SHARDS, FIRE_RANGE, SIGHT_Y } from "../src/sim/enemies/foes.ts";
import { pickKind } from "../src/sim/enemies/spawner.ts";
import { SWARM_TIMES } from "../src/sim/enemies/swarms.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { step } from "../src/sim/step.ts";
import type { World } from "../src/sim/types.ts";
import { createWorld } from "../src/sim/world.ts";

const still = { x: 0, y: 0 };

/** No weapons, no damage taken: only the enemies act. */
function quiet(seed: string): World {
  const w = createWorld(seed);
  w.weapons.length = 0;
  w.godMode = true;
  return w;
}

/** Runs through to the boss and reports each announced swarm. */
function swarms(seed: string): { tick: number; kind: string; side: string }[] {
  const w = quiet(seed);
  const seen: { tick: number; kind: string; side: string }[] = [];
  while (w.time < BOSS_SECONDS + 5) {
    step(w, still);
    for (let i = 0; i < w.events.count; i++) {
      const e = w.events.items[i];
      if (e.type === "swarm") seen.push({ tick: w.tick, kind: e.kind, side: `${w.swarm.dirX},${w.swarm.dirY}` });
    }
    w.events.clear();
    // Cleared so the run stays quick.
    w.enemies.clear();
    w.bosses = [];
    w.shots.clear();
    w.gems.clear();
  }
  return seen;
}

test("swarm events follow the seed and stop before the boss", () => {
  const first = swarms("events");
  expect(first.length).toBe(SWARM_TIMES.length);
  expect(new Set(first.map((s) => s.kind)).size).toBe(3);
  expect(first.every((s) => s.tick * DT < BOSS_SECONDS - 60)).toBeTruthy();
  expect(swarms("events")).toStrictEqual(first);
});

test("a swarm arrives after its warning and marches before it chases", () => {
  const w = quiet("march");
  w.tick = w.swarm.next - 1;
  step(w, still);
  expect(w.swarm.strikeAt).toBeGreaterThan(w.tick);
  w.enemies.clear();
  w.tick = w.swarm.strikeAt - 1;
  step(w, still);
  const marching = w.enemies.items.slice(0, w.enemies.count).filter((e) => e.phase === "march");
  expect(marching.length).toBeGreaterThanOrEqual(15);
  for (const e of marching) expect(Math.hypot(e.x, e.y), "spawns out of the way").toBeGreaterThan(500);
  const e = marching[0];
  for (let i = 0; i < 660; i++) step(w, still);
  expect(e.phase).toBe("chase");
  expect(e.speed).toBeLessThan(130);
});

test("a resumed run keeps a pending swarm", () => {
  const w = quiet("pending");
  w.tick = w.swarm.next - 1;
  step(w, still);
  const copy = restoreRun(serializeRun(w))!;
  for (let i = 0; i < 300; i++) {
    step(w, still);
    step(copy, still);
    w.events.clear();
    copy.events.clear();
  }
  expect(serializeRun(copy)).toBe(serializeRun(w));
});

test("a spitter holds its distance and telegraphs before firing", () => {
  const w = quiet("spit");
  const e = addEnemy(w, "spitter", 120, 0)!;
  let aimedAt = 0;
  let firedAt = 0;
  for (let i = 0; i < 400 && !firedAt; i++) {
    step(w, still);
    if (e.phase === "aim") aimedAt ||= w.tick;
    if (w.shots.count > 0) firedAt = w.tick;
  }
  expect(aimedAt > 0 && (firedAt - aimedAt) * DT > 0.55).toBeTruthy();
  expect(Math.hypot(e.x, e.y), "backed away").toBeGreaterThan(180);
});

test("a spitter hits a ship that stays put from its usual distance", () => {
  const w = quiet("spit range");
  w.godMode = false;
  const e = addEnemy(w, "spitter", FIRE_RANGE - 5, 0)!;
  let aimedFrom = 0;
  for (let i = 0; i < 300 && w.player.hp === w.player.maxHp; i++) {
    step(w, still);
    if (e.phase === "aim") aimedFrom ||= Math.hypot(e.x, e.y);
  }
  expect(aimedFrom).toBeGreaterThan(480);
  expect(w.player.hp).toBeLessThan(w.player.maxHp);
});

test("a spitter above or below the ship fires only once it is on screen", () => {
  const w = quiet("spit sight");
  const e = addEnemy(w, "spitter", 0, FIRE_RANGE - 5)!;
  let shotFrom = 0;
  let aimedFrom = 0;
  for (let i = 0; i < 600 && !shotFrom; i++) {
    step(w, still);
    if (e.phase === "aim") aimedFrom ||= Math.abs(e.y);
    if (w.shots.count > 0) shotFrom = Math.abs(e.y);
  }
  expect(aimedFrom).toBeLessThan(VIEW_HEIGHT / 2 - e.radius);
  expect(shotFrom).toBeGreaterThan(0);
  expect(shotFrom).toBeLessThan(VIEW_HEIGHT / 2);
});

test("leaving a spitter's sight while it aims spoils the shot", () => {
  const w = quiet("spit flee");
  const e = addEnemy(w, "spitter", 0, SIGHT_Y - 5)!;
  for (let i = 0; i < 200 && e.phase !== "aim"; i++) step(w, still);
  expect(e.phase).toBe("aim");
  w.player.y = w.player.py = -100;
  for (let i = 0; i < 40; i++) step(w, still);
  expect(w.shots.count).toBe(0);
});

test("a cluster breaks into shards when destroyed", () => {
  const w = quiet("split");
  const e = addEnemy(w, "cluster", 100, 0)!;
  damageEnemy(w, e, 1e9, "arc");
  removeDeadEnemies(w);
  expect(w.enemies.count).toBe(CLUSTER_SHARDS);
  expect(
    w.enemies.items.slice(0, w.enemies.count).every((s) => s.kind === "shard" && !s.dead && s.hp > 0),
  ).toBeTruthy();
});

test("a herald speeds up its neighbours", () => {
  const w = quiet("haste");
  addEnemy(w, "herald", 400, 0);
  const near = addEnemy(w, "drifter", 420, 60)!;
  const far = addEnemy(w, "drifter", -420, 60)!;
  step(w, still);
  const nearX = near.x;
  const farX = far.x;
  step(w, still);
  expect(Math.hypot(near.x - near.px, near.y - near.py)).toBeGreaterThan(
    Math.hypot(far.x - far.px, far.y - far.py) * 1.3,
  );
  expect(near.x < nearX && far.x > farX).toBeTruthy();
});

test("the new kinds join over the run", () => {
  const kinds = (time: number) => new Set(Array.from({ length: 1000 }, (_, i) => pickKind(time, i / 1000)));
  expect(!kinds(170).has("spitter")).toBeTruthy();
  expect(kinds(200).has("spitter") && !kinds(200).has("cluster")).toBeTruthy();
  expect(kinds(250).has("cluster") && !kinds(250).has("herald")).toBeTruthy();
  expect(kinds(320).has("herald")).toBeTruthy();
});
