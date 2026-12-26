import { describe, expect, it } from "vitest";

import { createWorld } from "../src/sim/world.ts";
import { weaponProgress } from "../src/ui/progress.ts";

describe("weapon evolution progress", () => {
  it("follows the weapon from neither half to evolved", () => {
    const world = createWorld("progress");
    const [arc] = world.weapons;
    const state = () => weaponProgress(world, arc).state;

    expect(state()).toBe("locked");
    world.passives.capacitor = 1;
    expect(state()).toBe("passive");
    arc.level = 5;
    expect(state()).toBe("ready");
    delete world.passives.capacitor;
    expect(state()).toBe("maxed");
    expect(weaponProgress(world, arc).note).toBe("Needs Capacitor to evolve");
    arc.evolved = "thunderhead";
    expect(weaponProgress(world, arc)).toMatchObject({ state: "evolved", name: "Thunderhead" });
  });
});
