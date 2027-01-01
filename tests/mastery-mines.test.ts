import { expect, test } from "vitest";

import { enterFight } from "../src/sim/bosses/fight.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import type { ModId } from "../src/sim/mods/info.ts";
import type { Enemy, EvolutionId, World } from "../src/sim/types.ts";
import { LODESTONE } from "../src/sim/weapons/lodestone.ts";
import { enterPhase, type Mine } from "../src/sim/weapons/mine-state.ts";
import { TRIPWIRE, wiresOf } from "../src/sim/weapons/tripwire.ts";
import { dummy, emptyWorld, lost, run, seen } from "./mythic-world.ts";

function armed(evolved?: EvolutionId, mods: ModId[] = []): World {
  const w = emptyWorld();
  w.weapons = [{ id: "mines", level: 5, boost: 1, timer: 0, evolved, mods }];
  return w;
}

const mines = (w: World): Mine[] => w.mines.items.slice(0, w.mines.count);

/** One drop, then none, with the mines laid where asked and armed. Any beyond those are taken away. */
function lay(w: World, ...spots: [number, number][]): Mine[] {
  run(w, 1);
  w.weapons[0].timer = 1e9;
  while (w.mines.count < spots.length) Object.assign(w.mines.acquire()!, w.mines.items[0]);
  w.mines.count = spots.length;
  return mines(w).map((m, i) => {
    [m.x, m.y] = spots[i];
    m.px = m.x;
    m.py = m.y;
    enterPhase(m, "live", 1e6);
    return m;
  });
}

test("a drop strings three mines, and Splitter adds one", () => {
  const w = armed("tripwire");
  run(w, 1);
  expect(w.mines.count).toBe(TRIPWIRE.mines);
  const more = armed("tripwire");
  more.stats.extraProjectiles = 1;
  run(more, 1);
  expect(more.mines.count).toBe(TRIPWIRE.mines + 1);
});

test("a wire hurts what crosses it, once each interval, and nothing beside it", () => {
  const w = armed("tripwire");
  lay(w, [300, 0], [300, 200]);
  expect(wiresOf(w).length).toBe(1);
  const on = dummy(w, 300, 100);
  const beside = dummy(w, 400, 100);
  run(w, 120);
  expect(lost(on) / TRIPWIRE.wire).toBeCloseTo(2 / TRIPWIRE.rehit, 0);
  expect(lost(beside)).toBe(0);
  expect(w.damageBy.mines).toBe(lost(on));
});

test("mines too far apart are not wired, and lie where they are", () => {
  const w = armed("tripwire");
  const [a] = lay(w, [300, 0], [300, TRIPWIRE.link + 40]);
  dummy(w, 450, 0);
  run(w, 60);
  expect(wiresOf(w).length).toBe(0);
  expect([a.x, a.y, a.phase]).toEqual([300, 0, "live"]);
});

test("a boss across several wires takes each, up to a limit", () => {
  const taken = (...spots: [number, number][]) => {
    const w = armed("tripwire");
    lay(w, ...spots);
    const boss = dummy(w, 300, 100, 1e6, "boss");
    enterFight(w, boss, "core");
    w.bossSpawned = true;
    boss.phaseT = 1e9;
    w.bosses[0].fight.guard.room = 1e9;
    boss.radius = 70;
    run(w, 24);
    return lost(boss);
  };
  const one = taken([300, 0], [300, 200]);
  expect(one).toBeGreaterThan(0);
  expect(taken([220, 100], [380, 100], [300, 190])).toBeCloseTo(one * TRIPWIRE.most);
});

test("a mine that is stepped on blows", () => {
  const w = armed("tripwire");
  lay(w, [300, 0]);
  const e = dummy(w, 310, 0);
  run(w, 8);
  expect(lost(e)).toBe(TRIPWIRE.damage);
});

test("Overload slows the wires as much as it strengthens them", () => {
  const hits = (mods: ModId[]) => {
    const w = armed("tripwire", mods);
    lay(w, [300, 0], [300, 200]);
    dummy(w, 300, 100);
    let count = 0;
    for (let i = 0; i < 600; i++) {
      run(w, 1);
      count += seen(w, "hit");
    }
    return count;
  };
  expect(hits(["overload"])).toBeLessThan(hits([]));
});

test.each(["echo", "cinders", "repulsor", "fracture", "chill", "splinter", "cull", "leech", "opener"])(
  "the wires work with %s",
  (mod) => {
    const w = armed("tripwire", [mod as ModId]);
    lay(w, [300, 0], [300, 200]);
    const e = dummy(w, 300, 100);
    run(w, 120);
    expect(lost(e)).toBeGreaterThan(0);
  },
);

/** How much closer a bystander ends up, and what happens to a boss, when a mine blows with Lodestone. */
function drag(evolved: EvolutionId | undefined, mods: ModId[]): { pulled: number; boss: Enemy } {
  const w = armed(evolved, mods);
  lay(w, [300, 0]);
  const stepper = dummy(w, 305, 0);
  const bystander = dummy(w, 300 + 100, 0);
  const boss = dummy(w, 300, 130, 1e6, "reaver");
  run(w, 45);
  expect(lost(stepper)).toBeGreaterThan(0);
  return { pulled: 400 - bystander.x, boss };
}

test.each([undefined, "minefield", "tripwire"] as const)(
  "Lodestone drags enemies in before a %s mine blows",
  (form) => {
    const without = drag(form, []);
    const dragged = drag(form, ["lodestone"]);
    expect(dragged.pulled - without.pulled).toBeGreaterThan(50);
    expect([dragged.boss.x, dragged.boss.y]).toEqual([without.boss.x, without.boss.y]);
  },
);

test("Lodestone delays the blast by its pull", () => {
  const w = armed(undefined, ["lodestone"]);
  lay(w, [300, 0]);
  const e = dummy(w, 305, 0);
  run(w, Math.floor(LODESTONE.seconds * 60) - 2);
  expect(lost(e)).toBe(0);
  run(w, 12);
  expect(lost(e)).toBeGreaterThan(0);
});

test("Lodestone on a Limpet charge drags others to its host", () => {
  const pulled = (mods: ModId[]) => {
    const w = armed("limpet", mods);
    dummy(w, 200, 0, 1e7);
    const other = dummy(w, 320, 0);
    run(w, 1);
    w.weapons[0].timer = 1e9;
    run(w, 100);
    return 320 - other.x;
  };
  expect(pulled(["lodestone"]) - pulled([])).toBeGreaterThan(40);
});

test.each(["tripwire", undefined] as const)("a run saved mid-pull carries on the same (%s)", (form) => {
  const w = armed(form, ["lodestone"]);
  lay(w, [300, 0], [300, 200]);
  dummy(w, 305, 0);
  dummy(w, 300, 100);
  run(w, 8);
  expect(mines(w).some((m) => m.phase === "lit")).toBe(true);
  const copy = restoreRun(serializeRun(w))!;
  // Stats are worked out anew on restore, which would bring back the crits these tests turn off.
  copy.stats.critChance = 0;
  run(w, 60);
  run(copy, 60);
  expect(serializeRun(copy)).toBe(serializeRun(w));
});
