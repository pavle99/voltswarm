import { describe, expect, it } from "vitest";

import { enterFight } from "../src/sim/bosses/fight.ts";
import { FASTEST_KILL_SECONDS, tickGuard } from "../src/sim/bosses/guard.ts";
import { damageEnemy } from "../src/sim/combat.ts";
import { DT } from "../src/sim/constants.ts";
import { addEnemy } from "../src/sim/enemies/enemy-core.ts";
import { creditProfile } from "../src/sim/meta/credit.ts";
import { emptyProfile, parseProfile, type Profile } from "../src/sim/meta/meta.ts";
import { createWorld } from "../src/sim/world.ts";

const saved = (fastestBoss: number, more: Partial<Profile> = {}): Profile => {
  const p = emptyProfile();
  return { ...p, charge: 40, ...more, records: { ...p.records, runs: 3, wins: 2, bestScore: 900, fastestBoss } };
};

/** What the game does with a saved profile, then what it would read back next time. */
const load = (p: Profile): Profile => creditProfile(parseProfile(JSON.parse(JSON.stringify(p)))).profile;

describe("a fastest boss kill that can no longer happen", () => {
  it("is cleared once Short Circuit is earned, and nothing else changes", () => {
    const before = load(saved(20));
    const stale = { ...before, records: { ...before.records, fastestBoss: 0.28 } };
    const loaded = parseProfile(JSON.parse(JSON.stringify(stale)));
    expect(loaded).toStrictEqual({ ...before, records: { ...before.records, fastestBoss: 0 } });
    expect(load(loaded)).toStrictEqual(loaded);
  });

  it("still pays Short Circuit first to a player not yet credited", () => {
    const old = saved(0.28);
    const first = creditProfile(parseProfile(old));
    expect(first.achieved).toContain("quick");
    expect(first.profile.charge).toBe(old.charge + first.earned);
    expect(first.profile.credited).toContain("quick");
    expect(first.profile.records).toStrictEqual({ ...old.records, fastestBoss: 0 });
    expect(load(first.profile)).toStrictEqual(first.profile);
  });

  it("leaves a time that can be reached alone", () => {
    for (const time of [FASTEST_KILL_SECONDS, 19.35, 20, 31]) expect(load(saved(time)).records.fastestBoss).toBe(time);
  });

  it("is judged by what the guard really allows", () => {
    // Endless damage from a focus form, every tick: the quickest any boss can fall.
    const w = createWorld("record");
    w.weapons = [{ id: "arc", level: 5, boost: 1, timer: 0, evolved: "thunderhead" }];
    const boss = enterFight(w, addEnemy(w, "boss", 500, 0)!, "core");
    let ticks = 0;
    while (!boss.dead && ticks < 60 / DT) {
      w.time = ++ticks * DT;
      tickGuard(boss);
      damageEnemy(w, boss, 1e9, "arc");
    }
    expect(ticks * DT).toBeGreaterThanOrEqual(FASTEST_KILL_SECONDS - DT);
    expect(ticks * DT).toBeLessThan(FASTEST_KILL_SECONDS + 0.5);
  });
});
