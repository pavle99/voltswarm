import { expect, test } from "vitest";

import { chooseCard } from "../scripts/sim/bot.ts";
import { newTally } from "../scripts/sim/elite-tally.ts";
import { summarize } from "../scripts/sim/report.ts";
import { evolutionOffers } from "../src/sim/upgrades/evolutions.ts";
import { createWorld } from "../src/sim/world.ts";

test("the bot takes the evolution it was asked for", () => {
  const w = createWorld("bot");
  w.weapons[0].level = 5;
  w.passives.capacitor = 1;
  const offers = evolutionOffers(w);
  for (const id of ["stormweb", "thunderhead"] as const)
    expect(offers[chooseCard(w, offers, { evolve: [id], events: false })].id).toBe(id);
});

test("the summary counts wins, deaths and damage", () => {
  const run = {
    seed: "s",
    kills: 10,
    level: 5,
    bossAt: 540,
    forms: [],
    damage: { arc: 30, pulse: 10 },
    mythics: 3,
    health: 0.6,
    elites: newTally(),
  };
  const text = summarize([
    { ...run, outcome: "won", time: 560, mythics: 4, fourthAt: 320 },
    { ...run, outcome: "died", time: 200 },
  ]);
  expect(text).toContain("Won 50% of 2 runs");
  expect(text).toContain("Average health 60.0%");
  expect(text).toContain("Deaths before the boss: median 3:20");
  expect(text).toContain("Four Mythics at the end: 50%, the fourth came at 5:20");
  expect(text).toContain("arc 75%, pulse 25%");
});
