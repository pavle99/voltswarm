/** Mirage's decoys: the ability, who falls for one, the trait, and saving with one out. */
import { describe, expect, test } from "vitest";

import { enterFight } from "../src/sim/bosses/fight.ts";
import { dashCooldown, DASHES } from "../src/sim/dash.ts";
import { markOf } from "../src/sim/decoy/lure.ts";
import { AFTERIMAGE, DECOY, TURN } from "../src/sim/decoy/tuning.ts";
import { addEnemy, makeElite } from "../src/sim/enemies/enemy-core.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { hurtPlayer } from "../src/sim/player.ts";
import { hpScale } from "../src/sim/scaling.ts";
import type { Enemy, EnemyKind, Input, World } from "../src/sim/types.ts";
import { dummy, emptyWorld, lost, run, seen } from "./mythic-world.ts";

const press: Input = { x: 1, y: 0, dash: true };
const still: Input = { x: 0, y: 0 };
const LIFE_TICKS = Math.round(DECOY.life * 60);

const mirage = (stage: "grid" | "rift" | "foundry" = "grid"): World => {
  const w = emptyWorld([], { ship: "mirage", stage });
  w.terrain = { cover: [], reactors: [] };
  return w;
};

/** A decoy at the middle of the arena, with the ship `away` to its right. */
function withDecoy(away = 600, w = mirage()): World {
  run(w, 1, press);
  run(w, DASHES.mirage.ticks);
  const { player } = w;
  player.x = player.px = away;
  return w;
}

const enemy = (w: World, kind: EnemyKind, x: number, y = 0): Enemy => addEnemy(w, kind, x, y)!;

describe("the ability", () => {
  test("a short dash leaves a decoy where the ship was, on a long cooldown", () => {
    const w = mirage();
    run(w, 1, press);
    expect(seen(w, "decoy")).toBe(1);
    run(w, DASHES.mirage.ticks - 1);
    expect(w.player.x).toBeCloseTo(DASHES.mirage.distance);
    expect(w.decoys).toHaveLength(1);
    expect(w.decoys[0]).toMatchObject({ x: 0, y: 0 });
    expect(w.dash.cooldown).toBeGreaterThan(dashCooldown(w) - 1);
  });

  test("it explodes after its time, hurting and throwing back what is around it", () => {
    const w = withDecoy();
    const near = dummy(w, 0, 100);
    const far = dummy(w, 0, DECOY.radius + 100);
    run(w, LIFE_TICKS - DASHES.mirage.ticks - 3);
    expect(lost(near)).toBe(0);
    near.x = near.px = 0;
    near.y = near.py = 100;
    run(w, 3);
    expect(lost(near)).toBeCloseTo(DECOY.damage * hpScale(w.time), 0);
    expect(near.y).toBeGreaterThan(105);
    expect(lost(far)).toBe(0);
    expect(w.damageBy.decoy).toBeCloseTo(lost(near));
  });

  test("the explosion grows with the run", () => {
    const damageAt = (seconds: number): number => {
      const w = mirage();
      w.tick = seconds * 60;
      withDecoy(600, w);
      const e = dummy(w, 0, 60);
      run(w, LIFE_TICKS);
      return lost(e);
    };
    expect(damageAt(480)).toBeGreaterThan(damageAt(60) * 5);
  });

  test("it reaches a boss, and a decoy is forgotten once all have turned back", () => {
    const w = withDecoy();
    const boss = enemy(w, "boss", 0, 120);
    enterFight(w, boss, "core");
    const { hp } = boss;
    // It fights on while the decoy stands, so put it back just before the blast.
    run(w, LIFE_TICKS - DASHES.mirage.ticks - 3);
    boss.x = boss.px = 0;
    boss.y = boss.py = 120;
    boss.phase = "chase";
    run(w, 3);
    expect(boss.hp).toBeLessThan(hp);
    run(w, Math.ceil((TURN.seconds + TURN.stagger * TURN.steps) * 60));
    expect(w.decoys).toHaveLength(0);
  });
});

describe("who falls for it", () => {
  /** How much nearer the decoy at (0, 0), and the ship at (600, 0), an enemy gets in half a second. */
  function heads(kind: EnemyKind, change: (e: Enemy) => void = () => {}): "decoy" | "ship" {
    const w = withDecoy();
    // A herald stops short of its target, so it starts further out than that.
    const e = enemy(w, kind, kind === "herald" ? 300 : 200);
    change(e);
    const from = e.x;
    run(w, 30);
    return e.x < from ? "decoy" : "ship";
  }

  test.each<EnemyKind>(["drifter", "dart", "bulwark", "cluster", "herald", "writher", "roller", "anvil"])(
    "a %s within reach goes for it",
    (kind) => {
      expect(heads(kind)).toBe("decoy");
    },
  );

  test("elites, the Reaver and bosses don't", () => {
    const w = withDecoy();
    const elite = enemy(w, "drifter", 200);
    makeElite(elite);
    for (const e of [elite, enemy(w, "reaver", 200), enemy(w, "boss", 200)]) expect(markOf(w, e)).toBe(w.player);
  });

  test("one further than the lure doesn't", () => {
    const w = withDecoy(900);
    const e = enemy(w, "drifter", DECOY.lure + 60);
    run(w, 10);
    expect(e.x).toBeGreaterThan(DECOY.lure + 60);
  });

  test("a spitter aims at it, and doesn't back away", () => {
    const w = withDecoy();
    const e = enemy(w, "spitter", 200);
    e.phaseT = 0;
    run(w, 1);
    expect(e.phase).toBe("aim");
    expect(e.dirX).toBeLessThan(-0.99);
  });

  test("a blinker lands next to it", () => {
    const w = withDecoy();
    const e = enemy(w, "blinker", 250);
    e.phaseT = 0;
    run(w, 1);
    expect(e.phase).toBe("blinkWindup");
    expect(Math.hypot(e.dirX, e.dirY)).toBeLessThan(150);
  });

  test("a burster goes off on it, and the ship out of reach is unhurt", () => {
    const w = withDecoy();
    w.godMode = false;
    const e = enemy(w, "burster", 40);
    e.phaseT = 0;
    run(w, 1);
    expect(e.phase).toBe("fuse");
  });

  test("a siphon drags nothing while lured", () => {
    const w = withDecoy(300, mirage("rift"));
    const e = enemy(w, "siphon", 100);
    e.phase = "pull";
    e.phaseT = 1;
    run(w, 10);
    expect(w.player.x).toBe(300);
  });

  test("a pylon strings its wire to it", () => {
    const w = withDecoy(600, mirage("foundry"));
    const e = enemy(w, "pylon", 200);
    e.phaseT = 0;
    run(w, 1);
    expect(e.phase).toBe("stringing");
    expect(e.dirX).toBeLessThan(0);
  });

  test("a stoker charges the plate under it", () => {
    const w = withDecoy(600, mirage("foundry"));
    const e = enemy(w, "stoker", 200);
    e.phaseT = 0;
    run(w, 1);
    expect(e.phase).toBe("stoke");
    expect(Math.abs(e.dirX)).toBeLessThan(200);
  });

  test("a swarm's march holds its course", () => {
    expect(
      heads("drifter", (e) => {
        e.phase = "march";
        e.phaseT = 5;
        e.dirX = 1;
        e.dirY = 0;
      }),
    ).toBe("ship");
  });

  test("they turn back bit by bit, not all in one tick", () => {
    const w = withDecoy();
    const crowd = Array.from({ length: 16 }, (_, i) => enemy(w, "drifter", 150, i * 5));
    w.decoys[0].left = -0.3;
    const marks = crowd.map((e) => markOf(w, e).x);
    expect(new Set(marks).size).toBeGreaterThan(3);
    expect(Math.min(...marks)).toBe(0);
    w.decoys[0].left = -(TURN.seconds + TURN.stagger * TURN.steps);
    for (const e of crowd) expect(markOf(w, e)).toBe(w.player);
  });

  test("without one, everything goes for the ship", () => {
    const w = mirage();
    expect(markOf(w, enemy(w, "drifter", 100))).toBe(w.player);
  });
});

describe("the trait", () => {
  const ready = (): World => {
    const w = mirage();
    w.godMode = false;
    w.trait.charge = 1;
    return w;
  };

  test("a hit that costs health throws a decoy towards the press, then it recharges", () => {
    const w = ready();
    for (let i = 0; i < 6; i++) dummy(w, 0, 60 + i * 20);
    hurtPlayer(w, 10);
    expect(w.decoys).toHaveLength(1);
    expect(w.decoys[0].x).toBeCloseTo(0);
    expect(w.decoys[0].y).toBeCloseTo(AFTERIMAGE.distance);
    expect(w.trait.charge).toBe(0);
    w.player.invuln = 0;
    hurtPlayer(w, 10);
    expect(w.decoys).toHaveLength(1);
    w.godMode = true;
    run(w, AFTERIMAGE.seconds * 60 + 2);
    expect(w.trait.charge).toBe(1);
  });

  test("with nothing around, it falls behind the ship", () => {
    const w = ready();
    hurtPlayer(w, 10);
    expect(w.decoys[0].x).toBeCloseTo(-AFTERIMAGE.distance);
  });

  test("a hit the shield takes whole sets nothing off", () => {
    const w = ready();
    w.player.shield = 100;
    hurtPlayer(w, 10);
    expect(w.decoys).toHaveLength(0);
    expect(w.trait.charge).toBe(1);
  });

  test("the other ships have no such thing", () => {
    const w = emptyWorld([], { ship: "spark" });
    w.godMode = false;
    w.trait.charge = 1;
    hurtPlayer(w, 10);
    expect(w.decoys).toHaveLength(0);
  });
});

test("a decoy out when the game is saved is there after loading, and blows the same", () => {
  const w = mirage();
  for (let i = 0; i < 10; i++) dummy(w, 40 + i * 15, (i % 3) * 30, 1e6, "drifter").speed = 70;
  run(w, 1, press);
  run(w, 20, still);
  const copy = restoreRun(serializeRun(w))!;
  expect(copy.decoys).toStrictEqual(w.decoys);
  // The empty arena turns crits off by hand, and stats are not saved.
  copy.stats.critChance = 0;
  for (const world of [w, copy]) run(world, 240, still);
  expect(serializeRun(copy)).toBe(serializeRun(w));
});

test("a run saved before decoys loads with none", () => {
  const saved = JSON.parse(serializeRun(emptyWorld())) as { plain: { decoys?: unknown } };
  delete saved.plain.decoys;
  expect(restoreRun(JSON.stringify(saved))!.decoys).toStrictEqual([]);
});
