import { expect, test } from "vitest";

import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import type { World } from "../src/sim/types.ts";
import { createWorld } from "../src/sim/world.ts";
import { damageRows, damageTotal, sourceName } from "../src/ui/damage-sources.ts";
import { DamageWindow } from "../src/ui/damage-window.ts";
import { formatShort } from "../src/ui/dom.ts";

/** Plays `seconds` of game time with Lance doing `lance` a second, and the window looking once a frame. */
function play(world: World, rates: DamageWindow, seconds: number, lance: number, speed = 1): void {
  const frame = speed / 60;
  for (let t = 0; t < seconds - 1e-9; t += frame) {
    world.time += frame;
    world.damageBy.lance = (world.damageBy.lance ?? 0) + lance * frame;
    rates.track(world);
  }
}

function start(world = createWorld("dps")): [World, DamageWindow] {
  const rates = new DamageWindow();
  rates.track(world);
  return [world, rates];
}

test("steady damage reads as what it is, from the first seconds on", () => {
  const [world, rates] = start();
  for (const seconds of [2, 1, 10, 60]) {
    play(world, rates, seconds, 400);
    expect(rates.dps("lance")).toBeCloseTo(400, 5);
  }
});

test("each source is measured apart, and together they make the whole", () => {
  const [world, rates] = start();
  world.damageBy.bomb = 1000;
  play(world, rates, 4, 100);
  expect(rates.dps("bomb")).toBeCloseTo(250, 5);
  expect(rates.dps("halo")).toBe(0);
  expect(rates.dps()).toBeCloseTo(350, 5);
});

test("a pause in damage brings it down to nothing within the window", () => {
  const [world, rates] = start();
  play(world, rates, 20, 400);
  play(world, rates, 2.5, 0);
  expect(rates.dps()).toBeGreaterThan(150);
  expect(rates.dps()).toBeLessThan(250);
  play(world, rates, 3, 0);
  expect(rates.dps()).toBe(0);
  play(world, rates, 6, 50);
  expect(rates.dps()).toBeCloseTo(50, 5);
});

test("the game speed doesn't change it", () => {
  const at = (speed: number): number => {
    const [world, rates] = start();
    play(world, rates, 12, 400, speed);
    return rates.dps();
  };
  for (const speed of [1, 2, 3, 5]) expect(at(speed)).toBeCloseTo(400, 5);
});

test("standing still leaves it as it was", () => {
  const [world, rates] = start();
  play(world, rates, 8, 400);
  for (let i = 0; i < 1000; i++) rates.track(world);
  expect(rates.dps()).toBeCloseTo(400, 5);
});

test("a saved run that goes on starts at nothing, not at all it ever did", () => {
  const [world, before] = start();
  play(world, before, 30, 1e6);
  const loaded = restoreRun(serializeRun(world))!;
  expect(loaded.damageBy.lance).toBeCloseTo(3e7, 0);
  // The same window as before, as in the game: another run is enough to empty it.
  before.track(loaded);
  expect(before.dps()).toBe(0);
  play(loaded, before, 0.1, 1e6);
  expect(before.dps()).toBeLessThan(1e6);
  play(loaded, before, 3, 1e6);
  expect(before.dps("lance")).toBeCloseTo(1e6, 0);
});

test("sources come biggest first, under the names of what they have become", () => {
  const world = createWorld("names");
  world.weapons = [{ id: "lance", level: 5, boost: 1, timer: 0, evolved: "daybreak" }];
  world.damageBy = { bomb: 20, lance: 70, trait: 10, dash: 0 };
  expect(damageRows(world).map(([id]) => sourceName(world, id))).toEqual(["Daybreak", "Overload", "Jumpstart"]);
  expect(damageTotal(world.damageBy)).toBe(100);
});

test("short numbers have three digits at most", () => {
  const cases: [number, string][] = [
    [0, "0"],
    [0.4, "0"],
    [-3, "0"],
    [72, "72"],
    [950, "950"],
    [999.4, "999"],
    [999.6, "1.00k"],
    [1234, "1.23k"],
    [9996, "10.0k"],
    [12_400, "12.4k"],
    [99_960, "100k"],
    [999_499, "999k"],
    [999_500, "1.00M"],
    [26_200_000, "26.2M"],
    [5_880_000_000, "5.88B"],
    [3.2e12, "3.20T"],
    [4e15, "4.00Qa"],
    [5e18, "5.00Qi"],
    [6e21, "6.00e21"],
  ];
  for (const [value, text] of cases) expect(formatShort(value), String(value)).toBe(text);
});
