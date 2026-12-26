import { expect, test } from "vitest";

import { BOSS_SECONDS, DT } from "../src/sim/constants.ts";
import { addEnemy } from "../src/sim/enemies/enemy-core.ts";
import { atCap, FIRST_SURGE, pickKind, SURGE_EVERY } from "../src/sim/enemies/spawner.ts";
import { damageScale, hpScale, LATE_FROM, lateShare, speedScale } from "../src/sim/scaling.ts";
import { step } from "../src/sim/step.ts";
import type { EnemyKind } from "../src/sim/types.ts";
import { createWorld } from "../src/sim/world.ts";

const SCALES = [hpScale, speedScale, damageScale];

/** Share of each kind among a thousand evenly spread rolls. */
function mix(time: number): Map<EnemyKind, number> {
  const shares = new Map<EnemyKind, number>();
  for (let i = 0; i < 1000; i++) {
    const kind = pickKind(time, i / 1000);
    shares.set(kind, (shares.get(kind) ?? 0) + 1 / 1000);
  }
  return shares;
}

test("the late run starts at 4:00 and peaks when the boss arrives", () => {
  expect(lateShare(0)).toBe(0);
  expect(lateShare(LATE_FROM)).toBe(0);
  expect(lateShare((LATE_FROM + BOSS_SECONDS) / 2)).toBeCloseTo(0.5);
  expect(lateShare(BOSS_SECONDS)).toBe(1);
  expect(lateShare(BOSS_SECONDS + 60)).toBe(1);
});

test("enemies never stop growing before the boss, and grow faster in the late run", () => {
  for (const scale of SCALES) {
    expect(scale(0)).toBe(1);
    for (let t = 10; t <= BOSS_SECONDS; t += 10) expect(scale(t)).toBeGreaterThan(scale(t - 10));
    const before = scale(LATE_FROM) - scale(LATE_FROM - 60);
    const after = scale(LATE_FROM + 60) - scale(LATE_FROM);
    expect(after).toBeGreaterThan(before * 1.2);
  }
});

test("late drifters stay slower than an unupgraded ship", () => {
  const w = createWorld("pace");
  w.time = BOSS_SECONDS;
  expect(addEnemy(w, "drifter", 500, 0)!.speed).toBeLessThan(w.stats.moveSpeed);
});

test("drifters give way to tougher kinds in the late run", () => {
  const early = mix(LATE_FROM);
  const late = mix(BOSS_SECONDS);
  expect(early.get("drifter")).toBeGreaterThan(0.5);
  expect(late.get("drifter")).toBeLessThan(0.35);
  // What their steady growth stops at.
  const before = { dart: 0.301, bulwark: 0.121, spitter: 0.019, cluster: 0.031 };
  for (const kind of ["dart", "bulwark", "spitter", "cluster"] as const)
    expect(late.get(kind), kind).toBeGreaterThan(before[kind]);
  expect(early.get("dart")).toBeLessThan(late.get("dart")!);
});

test("more spitters may be alive at once late in the run", () => {
  const w = createWorld("caps");
  for (let i = 0; i < 6; i++) addEnemy(w, "spitter", 100 * i, 0);
  expect(atCap(w, "spitter")).toBe(true);
  w.time = BOSS_SECONDS;
  expect(atCap(w, "spitter")).toBe(false);
  expect(atCap(w, "drifter")).toBe(false);
});

/** The kinds in the closing ring of the given surge, with nothing else around. */
function ring(index: number): EnemyKind[] {
  const w = createWorld("ring");
  w.weapons.length = 0;
  w.godMode = true;
  w.nextElite = Infinity;
  w.tick = Math.round((FIRST_SURGE + index * SURGE_EVERY) / DT) - 1;
  step(w, { x: 0, y: 0 });
  const { items, count } = w.enemies;
  // The ring stands at 1,000, ordinary spawns further out.
  return items
    .slice(0, count)
    .filter((e) => Math.hypot(e.x, e.y) < 1010)
    .map((e) => e.kind);
}

test("the closing ring is all drifters at first, then denser and mixed", () => {
  const first = ring(0);
  expect(new Set(first)).toStrictEqual(new Set(["drifter"]));
  const last = ring(9);
  // Steady growth alone would bring 128.
  expect(last.length).toBeGreaterThan(170);
  expect(new Set(last)).toStrictEqual(new Set(["drifter", "dart", "bulwark"]));
  expect(last.filter((k) => k === "drifter").length).toBeGreaterThan(last.length / 2);
});
