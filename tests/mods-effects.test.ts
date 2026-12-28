// The mods that do something besides adding damage. mods-damage.test.ts has the others.
import { expect, test } from "vitest";

import { SHARED_MOD_IDS, suits } from "../src/sim/mods/info.ts";
import { DAMAGE_MODS, testMods } from "./mods-fight.ts";

testMods(SHARED_MOD_IDS.filter((mod) => !DAMAGE_MODS.includes(mod)));

test("Orbit is offered neither Overload nor Repulsor", () => {
  expect(SHARED_MOD_IDS.filter((mod) => !suits(mod, "orbit"))).toStrictEqual(["overload", "repulsor"]);
});
