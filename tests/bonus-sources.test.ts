import { describe, expect, it } from "vitest";

import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { amplifyBonus, amplifyOffer } from "../src/sim/upgrades/amplify.ts";
import { applyOffer } from "../src/sim/upgrades/apply.ts";
import { quietAmplify } from "../src/sim/upgrades/quiet.ts";
import { createWorld } from "../src/sim/world.ts";
import { bonusSources } from "../src/ui/bonus-sources.ts";

describe("bonusSources", () => {
  it("tells cards, caches and automatic Amplifies apart", () => {
    const world = createWorld("s");
    const [weapon] = world.weapons;
    applyOffer(world, amplifyOffer(weapon, "common"));
    applyOffer(world, amplifyOffer(weapon, "epic"), "cached");
    quietAmplify(world, "common");
    const percent = (n: number) => Math.round(n * 100);
    expect(bonusSources(world, weapon)).toBe(
      `Bonus from: level-up cards +${percent(amplifyBonus("common"))}% · caches +${percent(amplifyBonus("epic"))}%` +
        ` · automatic Amplifies +${percent(amplifyBonus("common"))}%`,
    );
  });

  it("calls what an older save can't tell apart earlier", () => {
    const world = createWorld("s");
    world.weapons[0].boost = 1.5;
    const data = JSON.parse(serializeRun(world)) as { plain: Record<string, unknown> };
    delete data.plain.carded;
    delete data.plain.cached;
    const old = restoreRun(JSON.stringify(data))!;
    expect(bonusSources(old, old.weapons[0])).toBe("Bonus from: earlier +50%");
    applyOffer(old, amplifyOffer(old.weapons[0], "common"));
    expect(bonusSources(old, old.weapons[0])).toBe("Bonus from: level-up cards +8% · earlier +50%");
  });
});
