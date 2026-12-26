import { expect, test } from "vitest";

import { createDailyWorld, dailyKey, dailyModifiers } from "../src/sim/meta/daily.ts";
import { defaultLoadout, emptyProfile, parseProfile, settleRun } from "../src/sim/meta/meta.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";

test("the day is UTC and decides the whole setup", () => {
  expect(dailyKey(new Date("2026-12-22T23:30:00-05:00"))).toBe("2026-12-23");
  const w = createDailyWorld("2026-12-22");
  expect(w.modifiers).toStrictEqual(dailyModifiers("2026-12-22"));
  expect(w.loadout).toStrictEqual(defaultLoadout());
  expect(serializeRun(w)).toBe(serializeRun(createDailyWorld("2026-12-22")));
});

test("dailies have zero to two different modifiers", () => {
  const counts = new Set<number>();
  for (let i = 1; i <= 28; i++) {
    const mods = dailyModifiers(`2027-01-${String(i).padStart(2, "0")}`);
    expect(new Set(mods).size).toBe(mods.length);
    counts.add(mods.length);
  }
  expect([...counts].toSorted((a, b) => a - b)).toStrictEqual([0, 1, 2]);
});

test("a saved daily is still a daily", () => {
  expect(restoreRun(serializeRun(createDailyWorld("2026-12-22")))!.daily).toBe("2026-12-22");
});

test("only the latest day's best daily score is kept", () => {
  const run = (day: string, kills: number) => {
    const w = createDailyWorld(day);
    w.kills = kills;
    w.status = "lost";
    return w;
  };
  const first = settleRun(emptyProfile(), run("2026-12-22", 100));
  expect(first.records.includes("dailyBest")).toBeTruthy();
  const worse = settleRun(first.profile, run("2026-12-22", 10));
  expect(worse.profile.daily).toStrictEqual(first.profile.daily);
  const next = settleRun(worse.profile, run("2026-12-23", 10));
  expect(next.profile.daily.day).toBe("2026-12-23");
  // Yesterday's run, continued and finished late.
  expect(settleRun(next.profile, run("2026-12-22", 999)).profile.daily).toStrictEqual(next.profile.daily);
  expect(parseProfile(JSON.parse(JSON.stringify(next.profile)))).toStrictEqual(next.profile);
});
