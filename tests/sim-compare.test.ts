import { describe, expect, it } from "vitest";

import { compare, type Played, type Saved } from "../scripts/sim/compare.ts";

const saved = (runs: Partial<Played>[], options: Saved["options"] = { ship: "spark" }): Saved => ({
  options,
  runs: runs.map((run, i) => ({
    seed: `sim-${i}`,
    outcome: "won",
    time: 570,
    kills: 1000,
    level: 60,
    health: 0.8,
    damage: { arc: 100 },
    ...run,
  })),
});

const lineOf = (text: string, name: string): string => text.split("\n").find((l) => l.startsWith(`  ${name}`)) ?? "";

const twelve = (run: (i: number) => Partial<Played>): Partial<Played>[] => Array.from({ length: 12 }, (_, i) => run(i));

describe("comparing two versions seed by seed", () => {
  const before = saved(twelve((i) => ({ health: 0.5 + i / 50 })));

  it("says so when every run came out the same", () => {
    const text = compare(before, structuredClone(before), "base.json");
    expect(text).toBe("Against base.json: identical in all 12 runs (same options)");
  });

  it("notices one run that differs in nothing but its damage", () => {
    const after = structuredClone(before);
    after.runs[3].damage = { arc: 101 };
    const text = compare(before, after, "base.json");
    expect(text).toContain("1 of 12 runs came out differently");
    expect(lineOf(text, "average health")).toContain("no clear difference");
  });

  it("calls a drop that every seed shows clearly harder, and names the options that differ", () => {
    // Averages far apart in spread, but each seed a little lower than itself.
    const after = saved(
      twelve((i) => ({ health: 0.47 + i / 50 + (i % 2) / 100 })),
      { ship: "wisp" },
    );
    const text = compare(before, after, "base.json");
    expect(text).toContain("options that differ: ship spark -> wisp");
    expect(lineOf(text, "average health")).toMatch(/-2\.5 points ± 0\.3 {2}clearly harder/);
    expect(lineOf(text, "wins")).toContain("no clear difference");
  });

  it("is not sure of a difference that goes both ways", () => {
    const after = saved(
      twelve((i) => ({ health: 0.5 + i / 50 + (i % 2 ? 0.1 : -0.09), outcome: i === 0 ? "boss" : "won" })),
    );
    const text = compare(before, after, "base.json");
    expect(lineOf(text, "average health")).toContain("no clear difference");
    expect(lineOf(text, "wins")).toContain("no clear difference");
  });

  it("compares endless time where both sides got there", () => {
    const first = saved(twelve(() => ({ endless: { seconds: 300, levels: 10 } })));
    const after = saved(twelve((i) => (i === 0 ? { outcome: "boss" } : { endless: { seconds: 330, levels: 10 } })));
    const text = compare(first, after, "base.json");
    expect(lineOf(text, "endless time")).toContain("clearly easier");
    expect(text).toContain("over the 11 seeds");
  });

  it("refuses other seeds or another number of runs", () => {
    const fewer = saved(twelve(() => ({})).slice(1));
    expect(() => compare(before, fewer, "base.json")).toThrow("has 12 runs, this asks for 11");
    const other = structuredClone(before);
    other.runs[0].seed = "other-0";
    expect(() => compare(before, other, "base.json")).toThrow('seed "sim-0", this has "other-0"');
  });
});
