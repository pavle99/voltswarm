/** Every mod on every weapon, and every evolved form, that can take it. */
import { expect, test } from "vitest";

import { type ModId, SHARED_MOD_IDS, type SignatureId, suits } from "../src/sim/mods/info.ts";
import { CULL } from "../src/sim/mods/tuning.ts";
import type { EvolutionId, WeaponId, World } from "../src/sim/types.ts";
import { PATHS } from "../src/sim/upgrades/evolutions.ts";
import { WEAPON_INFO } from "../src/sim/upgrades/weapon-info.ts";
import { dummy, emptyWorld, run, seen as eventsSeen } from "./mythic-world.ts";

const WEAPONS = Object.keys(WEAPON_INFO) as WeaponId[];
type Form = [WeaponId, EvolutionId | undefined];
const FORMS: Form[] = WEAPONS.flatMap((id) => [undefined, ...PATHS[id]].map((form): Form => [id, form]));

/** What a stretch of fighting showed. */
interface Seen {
  dealt: number;
  hits: number;
  kills: number;
  healed: boolean;
  slowed: boolean;
  /** An enemy was left standing with less health than Cull allows. */
  nearDeath: boolean;
  burning: boolean;
  /** How far from the player the dummies were, summed over the fight. */
  reach: number;
}

/** A crowd all round the player: rings of dummies, sturdy or about to die, replaced as they fall. */
function fight(weapon: WeaponId, evolved: EvolutionId | undefined, mods: ModId[], hp: number): Seen {
  const w = emptyWorld();
  w.weapons = [{ id: weapon, level: 5, boost: 1, timer: 0, evolved, mods }];
  const seen: Seen = {
    dealt: 0,
    hits: 0,
    kills: 0,
    healed: false,
    slowed: false,
    nearDeath: false,
    burning: false,
    reach: 0,
  };
  const spot = (i: number): [number, number] => {
    const radius = 45 + 40 * (i % 5);
    const angle = i * 2.4;
    return [w.player.x + Math.cos(angle) * radius, w.player.y + Math.sin(angle) * radius];
  };
  let made = 0;
  for (; made < 60; made++) dummy(w, ...spot(made), hp, "drifter");
  w.player.hp = 1;
  // Long enough for the slowest weapon to hit one enemy five times over.
  for (let tick = 0; tick < 1800; tick++) {
    run(w, 1, { x: Math.sin(tick / 40), y: Math.cos(tick / 40) });
    // A bomb picked up would hurt the crowd with no weapon behind it.
    w.pickups.count = 0;
    watch(w, seen);
    while (w.enemies.count < 60) dummy(w, ...spot(made++), hp, "drifter");
    // Knockback would carry them out of reach for good.
    if (tick % 60 === 59) regroup(w, spot);
  }
  seen.dealt = w.damageBy[weapon] ?? 0;
  seen.kills = w.kills;
  seen.healed = w.player.hp > 1;
  return seen;
}

function regroup(w: World, spot: (i: number) => [number, number]): void {
  for (let i = 0; i < w.enemies.count; i++) {
    const e = w.enemies.items[i];
    [e.x, e.y] = spot(e.id % 60);
  }
}

function watch(w: World, seen: Seen): void {
  seen.hits += eventsSeen(w, "hit") + eventsSeen(w, "crit");
  seen.burning ||= w.modState.patches.length > 0;
  for (let i = 0; i < w.enemies.count; i++) {
    const e = w.enemies.items[i];
    seen.slowed ||= e.slow > 0;
    seen.nearDeath ||= !e.dead && e.hp <= e.maxHp * CULL.below;
    seen.reach += Math.hypot(e.x - w.player.x, e.y - w.player.y);
  }
}

/** The sturdy crowd shows damage and control, the frail one what happens on a kill. */
const HARDY = 1e7;
const FRAIL = 30;

type Check = (weapon: WeaponId, form: EvolutionId | undefined) => void;

/** For the mods that only ever add damage: more of it means this one went off. */
function more(mod: ModId): Check {
  return (weapon, form) => {
    expect(fight(weapon, form, [mod], HARDY).dealt).toBeGreaterThan(fight(weapon, form, [], HARDY).dealt);
  };
}

const WORKS: Record<Exclude<ModId, SignatureId>, Check> = {
  echo: more("echo"),
  fracture: more("fracture"),
  splinter: more("splinter"),
  opener: more("opener"),
  overload: (weapon, form) => {
    // Per hit: how many hits land in the time depends on where the crowd happens to stand.
    const perHit = ({ dealt, hits }: Seen): number => dealt / hits;
    expect(perHit(fight(weapon, form, ["overload"], HARDY))).toBeGreaterThan(perHit(fight(weapon, form, [], HARDY)));
  },
  cull: (weapon, form) => {
    const fought = fight(weapon, form, ["cull"], 300);
    expect(fought.nearDeath).toBe(false);
    expect(fought.kills).toBeGreaterThan(0);
  },
  cinders: (weapon, form) => expect(fight(weapon, form, ["cinders"], FRAIL).burning).toBe(true),
  leech: (weapon, form) => {
    const fought = fight(weapon, form, ["leech"], FRAIL);
    expect(fought.kills).toBeGreaterThanOrEqual(30);
    expect(fought.healed).toBe(true);
  },
  chill: (weapon, form) => expect(fight(weapon, form, ["chill"], HARDY).slowed).toBe(true),
  repulsor: (weapon, form) => {
    expect(fight(weapon, form, ["repulsor"], HARDY).reach).not.toBe(fight(weapon, form, [], HARDY).reach);
  },
};

const cases = SHARED_MOD_IDS.flatMap((mod) =>
  FORMS.filter(([weapon]) => suits(mod, weapon)).map(([weapon, form]) => [mod, form ?? weapon, weapon, form] as const),
);

test.each(cases)("%s works on %s", (mod, _name, weapon, form) => {
  expect.hasAssertions();
  WORKS[mod](weapon, form);
});

test("Orbit is offered neither Overload nor Repulsor", () => {
  expect(SHARED_MOD_IDS.filter((mod) => !suits(mod, "orbit"))).toStrictEqual(["overload", "repulsor"]);
});
