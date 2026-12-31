import { describe, expect, it } from "vitest";

import type { EvolutionId, WeaponState } from "../src/sim/types.ts";
import { EVOLUTIONS } from "../src/sim/upgrades/evolutions.ts";
import { lanceStats, RAILGUN } from "../src/sim/weapons/lance.ts";
import { damageGain, weaponDamage } from "../src/ui/weapon-damage.ts";

const lance = (more: Partial<WeaponState> = {}): WeaponState => ({
  id: "lance",
  level: 5,
  boost: 5.3,
  timer: 0,
  ...more,
});

describe("damageGain", () => {
  it("shows the damage before and after, and the real gain", () => {
    const base = lanceStats(5).damage;
    expect(damageGain(lance(), 0.32)).toBe(`Lance damage ${Math.round(base * 5.3)} → ${Math.round(base * 5.62)} (+6%)`);
  });

  it("uses the evolved form's own damage and name", () => {
    const weapon = lance({ evolved: "railgun", boost: 2 });
    expect(damageGain(weapon, 0.5)).toBe(`Railgun damage ${RAILGUN.damage * 2} → ${RAILGUN.damage * 2.5} (+25%)`);
  });

  it("adds a decimal when whole numbers would hide the gain", () => {
    expect(damageGain({ id: "wake", level: 1, boost: 1, timer: 0 }, 0.08)).toBe("Wake damage 6.0 → 6.5 (+8%)");
  });

  it("has a damage for every evolved form", () => {
    for (const id of Object.keys(EVOLUTIONS) as EvolutionId[]) {
      const weapon: WeaponState = { id: EVOLUTIONS[id].weapon, level: 5, boost: 1, timer: 0, evolved: id };
      expect(weaponDamage(weapon)).toBeGreaterThan(0);
    }
  });
});
