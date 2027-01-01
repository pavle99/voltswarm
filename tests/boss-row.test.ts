/** The boss row of the run setup: a choice below Threat 10, a line once both come anyway. */
import { afterAll, beforeAll, expect, test, vi } from "vitest";

import { emptyProfile, type Profile } from "../src/sim/meta/meta.ts";
import type { StageId } from "../src/sim/types.ts";
import { loadoutPicker } from "../src/ui/meta.ts";
import { fakeDocument, type FakeNode } from "./fake-dom.ts";

beforeAll(() => vi.stubGlobal("document", fakeDocument));
afterAll(() => vi.unstubAllGlobals());

const profileAt = (threat: number, stage: StageId): Profile => ({
  ...emptyProfile(),
  unlocked: ["matriarch", "rift", "foundry"],
  threats: { grid: 10, rift: 10, foundry: 10 },
  boss: "matriarch",
  stage,
  threat,
});

function bossRow(threat: number, stage: StageId = "grid") {
  const row = (loadoutPicker(profileAt(threat, stage), () => {}) as unknown as FakeNode)
    .querySelectorAll(".vs-choices")
    .at(-1)!;
  return { text: row.textContent, buttons: row.querySelectorAll(".vs-choice") };
}

test("The Grid offers the choice below Threat 10, with the pick kept", () => {
  const { buttons } = bossRow(9);
  expect(buttons.map((b) => b.getAttribute("aria-pressed"))).toEqual(["false", "true"]);
});

test.each([
  ["grid", "Matriarch and The Core arrive together."],
  ["rift", "The Sunderer and Matriarch arrive together."],
  ["foundry", "The Turbine and The Core arrive together."],
] as const)("at Threat 10 on %s it names both", (stage, line) => {
  const { text, buttons } = bossRow(10, stage);
  expect(text).toContain(line);
  expect(buttons).toHaveLength(0);
});
