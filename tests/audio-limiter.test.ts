import { expect, test } from "vitest";

import { Combo, streakNote, VoiceLimiter, type SoundRule } from "../src/audio/limiter.ts";
import { SFX, SFX_RULES } from "../src/audio/sfx-rules.ts";

const rule = (priority: 0 | 1 | 2, interval = 0, duration = 1): SoundRule => ({
  priority,
  interval,
  duration,
});

test("enforces the minimum interval per sound", () => {
  const l = new VoiceLimiter([rule(0, 0.1), rule(0, 0.1)], 8, 0, 0);
  expect(l.tryPlay(0, 0)).toBe(true);
  expect(l.tryPlay(0, 0.05)).toBe(false);
  expect(l.tryPlay(1, 0.05)).toBe(true);
  expect(l.tryPlay(0, 0.1)).toBe(true);
});

test("caps voices and frees them when they end", () => {
  const l = new VoiceLimiter([rule(2, 0, 0.5)], 3, 0, 0);
  for (let i = 0; i < 3; i++) expect(l.tryPlay(0, 0)).toBe(true);
  expect(l.tryPlay(0, 0.4)).toBe(false);
  expect(l.activeCount(0.4)).toBe(3);
  expect(l.tryPlay(0, 0.5)).toBe(true);
  expect(l.activeCount(0.5)).toBe(1);
});

test("spam cannot starve important or critical sounds", () => {
  const l = new VoiceLimiter([rule(0), rule(1), rule(2)], 10, 4, 2);
  let played = 0;
  for (let i = 0; i < 500; i++) if (l.tryPlay(0, 0)) played++;
  expect(played).toBe(6);
  expect(l.tryPlay(1, 0)).toBe(true);
  expect(l.tryPlay(1, 0)).toBe(true);
  expect(l.tryPlay(1, 0)).toBe(false);
  expect(l.tryPlay(2, 0)).toBe(true);
  expect(l.tryPlay(2, 0)).toBe(true);
  expect(l.tryPlay(2, 0)).toBe(false);
});

test("a rejected play does not restart the interval", () => {
  const l = new VoiceLimiter([rule(0, 1, 5), rule(0, 0, 0.5)], 1, 0, 0);
  expect(l.tryPlay(1, 0)).toBe(true);
  expect(l.tryPlay(0, 0.2)).toBe(false);
  expect(l.tryPlay(0, 0.6)).toBe(true);
});

test("reset and unknown ids", () => {
  const l = new VoiceLimiter([rule(0, 10, 10)], 1, 0, 0);
  expect(l.tryPlay(7, 0)).toBe(false);
  expect(l.tryPlay(0, 0)).toBe(true);
  l.reset();
  expect(l.tryPlay(0, 0)).toBe(true);
});

test("combo climbs while quick, clamps, then resets", () => {
  const c = new Combo(0.3, 2);
  expect(c.next(0)).toBe(0);
  expect(c.next(0.1)).toBe(1);
  expect(c.next(0.2)).toBe(2);
  expect(c.next(0.3)).toBe(2);
  expect(c.next(1)).toBe(0);
});

test("hits and kills cannot starve drop and collect sounds", () => {
  const l = new VoiceLimiter(SFX_RULES, 24, 8, 3);
  // Spam every priority 0 sound, far past the voice cap.
  for (let now = 0; now <= 2; now += 0.01) {
    for (let id = 0; id < SFX_RULES.length; id++) {
      if (SFX_RULES[id].priority === 0) l.tryPlay(id, now);
    }
  }
  const important = [
    SFX.drop,
    SFX.collectHeal,
    SFX.collectMagnet,
    SFX.collectSurge,
    SFX.collectBomb,
    SFX.collectStasis,
  ];
  for (const id of important) expect(l.tryPlay(id, 2), `sound ${id}`).toBe(true);
});

test("a long pickup streak ripples below the top note", () => {
  expect(streakNote(0, 10)).toBe(0);
  expect(streakNote(10, 10)).toBe(10);
  const long = Array.from({ length: 60 }, (_, i) => streakNote(11 + i, 10));
  expect(long.every((n) => n >= 0 && n < 10)).toBeTruthy();
  expect(new Set(long).size).toBeGreaterThan(2);
});

test("a tick of plate discharges is heard once", () => {
  const l = new VoiceLimiter(SFX_RULES, 24, 8, 3);
  let played = 0;
  for (let i = 0; i < 50; i++) if (l.tryPlay(SFX.discharge, 1)) played++;
  expect(played).toBe(1);
  expect(l.tryPlay(SFX.discharge, 2)).toBe(true);
});

test("every sound has a rule", () => {
  expect(SFX_RULES).toHaveLength(Object.keys(SFX).length);
});
