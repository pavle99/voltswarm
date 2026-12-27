import { expect, test } from "vitest";

import { GEM_BRIGHT_PAST, GEM_FADE, GEM_FAR_ALPHA, gemFade, gemOpacity } from "../src/render/clarity.ts";

const RADIUS = 80;
const NEAR = RADIUS + GEM_BRIGHT_PAST;

test("gems in pickup range and a bit beyond stay as they are", () => {
  expect(gemFade(0, 0, RADIUS)).toBe(1);
  expect(gemFade(RADIUS, 0, RADIUS)).toBe(1);
  expect(gemFade(0, -NEAR, RADIUS)).toBe(1);
});

test("further gems dim smoothly down to a floor they can still be seen at", () => {
  const along = Array.from({ length: GEM_FADE + 1 }, (_, d) => gemFade(NEAR + d, 0, RADIUS));
  const steps = along.slice(1).map((alpha, i) => along[i] - alpha);
  expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
  expect(Math.max(...steps)).toBeLessThan(0.01);
  expect(along.at(-1)).toBeCloseTo(GEM_FAR_ALPHA);
  expect(gemFade(5000, 5000, RADIUS)).toBe(GEM_FAR_ALPHA);
});

test("a wider pickup radius keeps more gems bright", () => {
  expect(gemFade(NEAR + 100, 0, RADIUS)).toBeLessThan(1);
  expect(gemFade(NEAR + 100, 0, RADIUS * 3)).toBe(1);
});

test("big and pulled gems never dim", () => {
  expect(gemOpacity({ pulled: false, value: 1 }, 5000, 0, RADIUS)).toBe(GEM_FAR_ALPHA);
  expect(gemOpacity({ pulled: true, value: 1 }, 5000, 0, RADIUS)).toBe(1);
  expect(gemOpacity({ pulled: false, value: 5 }, 5000, 0, RADIUS)).toBe(1);
});
