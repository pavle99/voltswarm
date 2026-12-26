import { describe, expect, it } from "vitest";

import { createWorld } from "../src/sim/world.ts";
import { evolutionBlock, weaponProgress } from "../src/ui/progress.ts";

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

  it("says when the missing half can no longer come", () => {
    const world = createWorld("progress-blocked");
    const [arc] = world.weapons;
    for (const id of ["thrusters", "plating", "magnet", "overcharge"] as const) world.passives[id] = 1;
    expect(weaponProgress(world, arc).state).toBe("locked");
    world.passives.breaker = 1;
    expect(weaponProgress(world, arc)).toMatchObject({
      state: "blocked",
      note: "Can't evolve: no slot left for Capacitor",
    });
    delete world.passives.breaker;
    world.banished.add("capacitor");
    expect(evolutionBlock(world, "arc")).toBe("Capacitor is banished");
  });
});
