import { expect, test } from "vitest";

import { playRun } from "../scripts/sim/run.ts";
import { defaultLoadout, STAGE_IDS } from "../src/sim/meta/meta.ts";

// A foundry run goes the whole ten minutes, twice: too close to the default five seconds.
test.each(STAGE_IDS)(
  "on %s a bot's run with level-ups opened five at a time is repeatable",
  { timeout: 30_000 },
  (stage) => {
    const loadout = { ...defaultLoadout(), stage };
    const spec = { seed: "hold-run", loadout, modifiers: [], evolve: [], events: true, openAt: 5 };
    const first = playRun(spec);
    expect(first.error).toBeUndefined();
    expect(playRun(spec)).toStrictEqual(first);
  },
);
