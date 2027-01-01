/** Wrecking Ball, the Harpoon's third form, and Powder Keg, its signature mod. */
import { expect, test } from "vitest";

import { enterFight } from "../src/sim/bosses/fight.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { type ModId, SHARED_MOD_IDS, type SignatureId, suits } from "../src/sim/mods/info.ts";
import { step } from "../src/sim/step.ts";
import type { Enemy, EvolutionId, World } from "../src/sim/types.ts";
import type { Hook } from "../src/sim/weapons/hook-state.ts";
import { WRECKER } from "../src/sim/weapons/wrecker.ts";
import { createWorld } from "../src/sim/world.ts";
import { crown, dummy, emptyWorld, lost, run, seen } from "./mythic-world.ts";

function armed(evolved: EvolutionId | undefined, ...mods: ModId[]): World {
  const w = emptyWorld();
  w.weapons = [{ id: "harpoon", level: 5, boost: 1, timer: 0, evolved, mods }];
  return w;
}

const hooks = (w: World): Hook[] => w.hooks.items.slice(0, w.hooks.count);
const away = (w: World, p: { x: number; y: number }) => Math.hypot(p.x - w.player.x, p.y - w.player.y);
const towing = (w: World, e: Enemy) => hooks(w).some((h) => h.target === e.id && h.phase === "swing");

function count(w: World, ticks: number, kind: string): number {
  let total = 0;
  for (let i = 0; i < ticks; i++) {
    run(w, 1);
    total += seen(w, "fire", kind);
  }
  return total;
}

function addBoss(w: World, x: number, y: number): Enemy {
  const boss = dummy(w, x, y, 1e9, "boss");
  enterFight(w, boss, "core");
  w.bossSpawned = true;
  boss.phaseT = 1e9;
  w.bosses[0].fight.guard.room = 1e9;
  return boss;
}

test("the catch is towed behind the ship, at a safe distance, and follows its turns", () => {
  const w = armed("wrecker");
  const e = dummy(w, 250, 0);
  run(w, 90, { x: 1, y: 0 });
  expect(towing(w, e)).toBe(true);
  // Behind, on the whole: the wag takes it to either side.
  let behind = 0;
  for (let i = 0; i < 120; i++) {
    run(w, 1, { x: 1, y: 0 });
    behind += e.x - w.player.x;
    expect(away(w, e)).toBeGreaterThan(120);
  }
  expect(behind / 120).toBeLessThan(-30);
});

test("the ball smashes what it swings into", () => {
  const w = armed("wrecker");
  dummy(w, 0, 250);
  run(w, 90, { x: 1, y: 0 });
  w.player.x = w.player.px = 0;
  const bystander = dummy(w, -150, 0, 1e6, "drifter");
  for (let i = 0; i < 180; i++) {
    bystander.x = w.player.x - WRECKER.length;
    bystander.y = w.player.y;
    run(w, 1, { x: 1, y: 0 });
  }
  expect(lost(bystander)).toBeGreaterThan(WRECKER.damage);
});

test("a worn-out catch is thrown off and the next one is hooked; a dead one too", () => {
  const w = armed("wrecker");
  const first = dummy(w, 250, 0, 1e6);
  const second = dummy(w, -250, 0, 1e5);
  run(w, 60);
  expect(towing(w, first)).toBe(true);
  run(w, Math.ceil((WRECKER.hold + WRECKER.cooldown + 0.5) * 60));
  expect(lost(first)).toBeGreaterThan(0);
  const caught = towing(w, first) ? first : second;
  expect(towing(w, caught)).toBe(true);
  caught.dead = true;
  run(w, 120);
  expect(towing(w, caught === first ? second : first)).toBe(true);
});

test("Splitter tows one more", () => {
  const w = armed("wrecker");
  w.stats.extraProjectiles = 1;
  dummy(w, 250, 0);
  dummy(w, -250, 0);
  run(w, 180);
  expect(hooks(w).filter((h) => h.phase === "swing")).toHaveLength(2);
});

test("with nothing to tow, the harpoon strikes the boss and comes back", () => {
  const w = armed("wrecker");
  const boss = addBoss(w, 300, 0);
  run(w, 240);
  expect(lost(boss)).toBeGreaterThanOrEqual(WRECKER.damage * WRECKER.strike * 2);
  expect(hooks(w).every((h) => h.phase !== "swing")).toBe(true);
  expect(boss.x).toBe(boss.px);
});

test.each(["boss", "reaver"] as const)("the ball is slung into the %s", (kind) => {
  const w = armed("wrecker");
  const e = dummy(w, 250, 0, 1e6);
  run(w, 60);
  const big = kind === "boss" ? addBoss(w, 0, 330) : dummy(w, 0, 300, 1e9, "reaver");
  big.speed = 0;
  let slung = 0;
  for (let i = 0; i < 200; i++) {
    big.x = big.px = w.player.x;
    big.y = big.py = w.player.y + 300;
    big.phase = "chase";
    big.phaseT = 1e9;
    run(w, 1);
    slung += hooks(w).some((h) => h.phase === "stick" && h.target === e.id) ? 1 : 0;
  }
  expect(slung).toBeGreaterThan(0);
  expect(lost(big)).toBeGreaterThan(0);
});

test("a harpoon left in the boss by the plain weapon is not towed once it evolves", () => {
  const w = armed(undefined);
  const boss = addBoss(w, 250, 0);
  for (let i = 0; i < 240 && !hooks(w).some((h) => h.phase === "stick"); i++) run(w, 1);
  w.weapons[0].evolved = "wrecker";
  run(w, 30);
  expect([boss.x - w.player.x, boss.y - w.player.y]).toStrictEqual([250, 0]);
});

const FORMS = [undefined, "dragnet", "impaler", "wrecker"] as const;

test.each(FORMS)("Powder Keg: %s explodes a catch as it lets go", (form) => {
  const w = armed(form, "keg");
  const e = dummy(w, 250, 0);
  expect(count(w, 600, "kegblast")).toBeGreaterThan(0);
  expect(lost(e)).toBeGreaterThan(0);
  const plain = armed(form);
  dummy(plain, 250, 0);
  expect(count(plain, 600, "kegblast")).toBe(0);
});

test.each(FORMS)("Powder Keg: %s explodes a catch that dies on the hook", (form) => {
  const w = armed(form, "keg");
  const e = dummy(w, 250, 0);
  for (let i = 0; i < 120 && !hooks(w).some((h) => h.size > 0); i++) run(w, 1);
  run(w, 5);
  const beside = dummy(w, e.x, e.y + 40, 1e6, "drifter");
  e.dead = true;
  expect(count(w, 2, "kegblast")).toBe(1);
  expect(lost(beside)).toBeGreaterThan(0);
});

test("a harpoon that holds nothing has no keg to set off", () => {
  const w = armed("wrecker", "keg");
  addBoss(w, 300, 0);
  expect(count(w, 300, "kegblast")).toBe(0);
});

function regroup(w: World, spot: (i: number) => [number, number]): void {
  for (let i = 0; i < w.enemies.count; i++) {
    const e = w.enemies.items[i];
    [e.x, e.y] = spot(e.id % 60);
  }
}

/** A crowd round a ship on the move, replaced as it falls. */
function fight(mods: ModId[], hp: number, elite = false) {
  const w = armed("wrecker", ...mods);
  w.player.hp = 1;
  let made = 0;
  let slowed = false;
  let burning = false;
  let hits = 0;
  let reach = 0;
  const spot = (i: number): [number, number] => {
    const radius = 60 + 40 * (i % 5);
    return [w.player.x + Math.cos(i * 2.4) * radius, w.player.y + Math.sin(i * 2.4) * radius];
  };
  for (let tick = 0; tick < 1500; tick++) {
    while (w.enemies.count < 60) dummy(w, ...spot(made++), hp, "drifter");
    if (elite) crown(w);
    run(w, 1, { x: Math.sin(tick / 40), y: Math.cos(tick / 40) });
    w.pickups.count = 0;
    hits += seen(w, "hit");
    burning ||= w.modState.patches.length > 0;
    for (let i = 0; i < w.enemies.count; i++) {
      const e = w.enemies.items[i];
      slowed ||= e.slow > 0;
      reach += away(w, e);
    }
    // Knockback would carry them out of reach for good.
    if (tick % 60 === 59) regroup(w, spot);
  }
  const dealt = w.damageBy.harpoon ?? 0;
  return { dealt, hits, kills: w.kills, healed: w.player.hp > 1, slowed, burning, reach };
}

/** For the mods that only ever add damage: more of it means this one went off. */
const more = (mod: ModId) => () => expect(fight([mod], 1e7).dealt).toBeGreaterThan(fight([], 1e7).dealt);

const WORKS: Record<Exclude<ModId, SignatureId>, () => void> = {
  echo: more("echo"),
  fracture: more("fracture"),
  splinter: more("splinter"),
  opener: more("opener"),
  overload: () => {
    const perHit = ({ dealt, hits }: { dealt: number; hits: number }): number => dealt / hits;
    expect(perHit(fight(["overload"], 1e7))).toBeGreaterThan(perHit(fight([], 1e7)));
  },
  cull: () => expect(fight(["cull"], 300).kills).toBeGreaterThan(0),
  cinders: () => expect(fight(["cinders"], 30).burning).toBe(true),
  leech: () => {
    const fought = fight(["leech"], 30);
    expect(fought.kills).toBeGreaterThanOrEqual(110);
    expect(fought.healed).toBe(true);
  },
  salvage: () => expect(fight(["salvage"], 30, true).healed).toBe(true),
  chill: () => expect(fight(["chill"], 1e7).slowed).toBe(true),
  repulsor: () => expect(fight(["repulsor"], 1e7).reach).not.toBe(fight([], 1e7).reach),
};

test.each(SHARED_MOD_IDS.filter((mod) => suits(mod, "harpoon")))("Wrecking Ball works with %s", (mod) => {
  expect.hasAssertions();
  WORKS[mod]();
});

test("a run saved while a catch is in tow resumes exactly", () => {
  const original = createWorld("wrecker-save");
  original.godMode = true;
  original.weapons = [{ id: "harpoon", level: 5, boost: 1, timer: 0, evolved: "wrecker", mods: ["keg"] }];
  const play = (w: World, ticks: number): void => {
    for (let i = 0; i < ticks; i++) {
      w.events.clear();
      w.status = "playing";
      step(w, { x: Math.sin(w.tick / 90), y: Math.cos(w.tick / 90) });
    }
  };
  play(original, 900);
  while (!hooks(original).some((h) => h.phase === "swing")) play(original, 1);
  const copy = restoreRun(serializeRun(original))!;
  expect(serializeRun(copy)).toBe(serializeRun(original));
  play(original, 600);
  play(copy, 600);
  expect(original.damageBy.harpoon).toBeGreaterThan(0);
  expect(serializeRun(copy)).toBe(serializeRun(original));
});
