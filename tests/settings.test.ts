import { expect, test } from "vitest";

import { DEFAULT_SETTINGS, parseSettings } from "../src/settings.ts";

test("stored settings survive a round trip", () => {
  const stored = {
    shake: false,
    flash: false,
    numbers: false,
    bars: false,
    damage: false,
    buildIcons: false,
    muted: true,
    slowOnLow: false,
    stats: true,
    speed: 3,
    music: 0.35,
    sfx: 0,
    holdLevels: true,
    pickLevels: true,
  };
  expect(parseSettings(JSON.parse(JSON.stringify(stored)))).toStrictEqual(stored);
});

test("nothing or nonsense stored gives the defaults", () => {
  for (const data of [null, undefined, 7, "on", true, [], {}])
    expect(parseSettings(data)).toStrictEqual(DEFAULT_SETTINGS);
});

test("settings from before the damage panel keep what they had, with the panel on", () => {
  const { damage: _, ...old } = { ...DEFAULT_SETTINGS, numbers: false, stats: true, speed: 3 };
  expect(parseSettings(old)).toStrictEqual({ ...old, damage: true });
});

test("settings from before the low health switch load with the slow-down on", () => {
  const { slowOnLow: _, ...old } = { ...DEFAULT_SETTINGS, damage: false, speed: 3 };
  expect(parseSettings(old)).toStrictEqual({ ...old, slowOnLow: true });
});

test("settings from before the build icons switch load with the icons shown", () => {
  const { buildIcons: _, ...old } = { ...DEFAULT_SETTINGS, slowOnLow: false, speed: 3 };
  expect(parseSettings(old)).toStrictEqual({ ...old, buildIcons: true });
});

test("a junk field falls back alone", () => {
  const parsed = parseSettings({ shake: "no", muted: 1, bars: false, speed: 4, music: "0.5", sfx: 0.5 });
  expect(parsed).toStrictEqual({ ...DEFAULT_SETTINGS, bars: false, sfx: 0.5 });
});

test("volumes are kept within range", () => {
  const parsed = parseSettings({ music: 3, sfx: -1 });
  expect(parsed.music).toBe(1);
  expect(parsed.sfx).toBe(0);
  expect(parseSettings({ music: NaN }).music).toBe(1);
});
