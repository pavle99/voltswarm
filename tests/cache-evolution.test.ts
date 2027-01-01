// A weapon that evolves from a cache: its forms are one choice, and the cache's other upgrades come after it.
/// <reference types="vite/client" />
import { expect, test, vi } from "vitest";

import { recordChoices } from "../src/recorder/choices.ts";
import { RunRecorder } from "../src/recorder/recorder.ts";
import { defaultLoadout } from "../src/sim/meta/meta.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { MOD_IDS } from "../src/sim/mods/info.ts";
import { step } from "../src/sim/step.ts";
import type { WeaponId, World } from "../src/sim/types.ts";
import { cacheForms } from "../src/sim/upgrades/cache.ts";
import { chooseUpgrade, claimChest, closeWaiting, openPending, openWaiting } from "../src/sim/upgrades/upgrades.ts";
import { createWorld } from "../src/sim/world.ts";
import type { UiCallbacks } from "../src/ui/types.ts";
import { openChoice, reload } from "./choice-screen.ts";
import { ui } from "./choice-stand-ins.ts";

vi.mock("../src/ui/ui.ts", async () => (await import("./choice-stand-ins.ts")).uiModule);
vi.mock("../src/ui/hud/announce.ts", async () => (await import("./choice-stand-ins.ts")).announceModule);
vi.mock("../src/input.ts", async () => (await import("./choice-stand-ins.ts")).inputModule);

const ARC_FORMS = ["stormweb", "thunderhead", "faraday"] as const;

/** Arc at its last level with its passive, its mastery opening a third form, and these caches just touched. */
function ready(world: World, ...sizes: number[]): void {
  world.loadout = { ...defaultLoadout(), mastery: { arc: 3 } };
  world.weapons = [{ id: "arc", level: 5, boost: 1, timer: 0 }];
  world.passives = { capacitor: 1, plating: 1, magnet: 1 };
  // The mod its mastery readies as it evolves would open a choice of its own.
  for (const id of MOD_IDS) world.banished.add(id);
  Object.assign(world, { pendingChests: sizes.length, chestSizes: [...sizes] });
}

function touched(...sizes: number[]): World {
  const world = createWorld("forms");
  ready(world, ...sizes);
  openPending(world);
  return world;
}

const title = (): string => ui.overlay.querySelector("h2")!.firstElementChild!.getAttribute("aria-label") ?? "";
const collect = () => ui.overlay.querySelectorAll("button").find((b) => b.textContent.startsWith("Collect"));
const gold = (world: World): void => ready(world, 3);
const bronze = (world: World): void => ready(world, 1);

const WAYS = {
  click: (screen: ReturnType<typeof openChoice>, at: number) => screen.click(screen.cards()[at]),
  "number key": (screen: ReturnType<typeof openChoice>, at: number) => screen.press(`Digit${at + 1}`),
  Enter: (screen: ReturnType<typeof openChoice>, at: number) => {
    for (let i = 0; i < at; i++) screen.press("ArrowRight");
    screen.press("Enter");
  },
};
const EACH = Object.keys(WAYS).flatMap((way) => ARC_FORMS.map((form, at) => [way, form, at] as const));

test.each(EACH)("gold cache, %s: %s is the form taken, and then the other two are collected", (way, form, at) => {
  const screen = openChoice(gold);
  const { world, cards, click } = screen;
  expect(title()).toBe("Arc evolves");
  expect(ui.overlay.querySelector(".vs-chest-from")!.textContent).toContain("gold cache");
  expect(cards()).toHaveLength(3);
  expect(cards().every((c) => c.querySelector(".vs-key"))).toBe(true);
  expect(collect()).toBe(undefined);

  const before = { ...world.passives };
  WAYS[way as keyof typeof WAYS](screen, at);
  expect(world.weapons[0].evolved).toBe(form);
  expect([world.status, world.chestsOpened]).toStrictEqual(["chest", 0]);
  expect(world.passives).toStrictEqual(before);
  expect(title()).toBe("gold cache");
  expect(cards()).toHaveLength(2);
  expect(ui.overlay.querySelector(".vs-card-evolution")).toBeNull();

  const given = world.reward.map((o) => [o.kind, o.id, o.level]);
  click(collect()!);
  expect([world.status, world.chestsOpened, world.pendingChests]).toStrictEqual(["playing", 1, 0]);
  expect(ui.mode()).toBe("none");
  expect(world.weapons[0].evolved).toBe(form);
  for (const [kind, id, level] of given) {
    const now = kind === "passive" ? world.passives[id as "magnet"] : world.weapons.find((w) => w.id === id)?.level;
    expect(now).toBe(level);
  }
});

test.each(EACH)("bronze cache, %s: picking %s is all there is to do", (way, form, at) => {
  const screen = openChoice(bronze);
  expect(ui.overlay.querySelector(".vs-chest-from")!.textContent).toBe("From this bronze cache: choose one form");
  WAYS[way as keyof typeof WAYS](screen, at);
  expect(screen.world.weapons[0].evolved).toBe(form);
  expect([screen.world.status, screen.world.chestsOpened, ui.mode()]).toStrictEqual(["playing", 1, "none"]);
});

test("Enter and the number keys collect a cache with nothing to choose", () => {
  for (const key of ["Enter", "Digit1"]) {
    const { world, press } = openChoice((w) => {
      ready(w, 2);
      w.weapons[0].level = 1;
    });
    expect(title()).toBe("silver cache");
    press(key);
    expect([world.status, world.chestsOpened]).toStrictEqual(["playing", 1]);
  }
});

test("a key for a card that isn't there takes nothing, and the choice still works", () => {
  const { world, press } = openChoice((w) => {
    bronze(w);
    w.loadout = defaultLoadout();
  });
  press("Digit3");
  expect([world.status, world.weapons[0].evolved]).toStrictEqual(["chest", undefined]);
  press("Digit2");
  expect(world.weapons[0].evolved).toBe("thunderhead");
});

test("no form is applied that nobody picked", () => {
  const world = touched(3);
  const before = serializeRun(world);
  for (const pick of [undefined, -1, 3, 4, NaN, { type: "click" } as unknown as number]) claimChest(world, pick);
  expect(serializeRun(world)).toBe(before);
});

test("a cache never shows more than two upgrades after the evolution", () => {
  for (const size of [1, 2, 3]) {
    const world = touched(size);
    expect(cacheForms(world.reward)).toHaveLength(3);
    claimChest(world, 1);
    expect(world.reward).toHaveLength(size - 1);
    expect(cacheForms(world.reward)).toStrictEqual([]);
  }
});

test("the page loaded again on either screen shows what was there", () => {
  const first = openChoice(gold);
  const forms = first.names();
  let screen = reload();
  expect(screen.names()).toStrictEqual(forms);
  screen.press("Digit3");
  const rest = screen.names();
  expect(rest).toHaveLength(2);

  screen = reload();
  expect(title()).toBe("gold cache");
  expect(screen.names()).toStrictEqual(rest);
  expect(screen.world.weapons[0].evolved).toBe("faraday");
  screen.click(collect()!);
  expect([screen.world.status, screen.world.chestsOpened]).toStrictEqual(["playing", 1]);
});

test("a run saved between the two screens goes on exactly like the original", () => {
  const original = touched(3);
  claimChest(original, 2);
  const copy = restoreRun(serializeRun(original))!;
  for (const world of [original, copy]) {
    world.godMode = true;
    claimChest(world);
    for (let i = 0; i < 120; i++) {
      step(world, { x: 0, y: 0 });
      world.events.clear();
    }
  }
  expect(original.status).toBe("playing");
  expect(serializeRun(copy)).toBe(serializeRun(original));
});

test("a save made on the screen that showed the forms and the rest together loads as the choice", () => {
  // 0.18.1 kept the whole cache in one list, the forms first, and had a size for every cache touched.
  const data = JSON.parse(serializeRun(touched(3))) as { version: number; plain: World };
  expect(data.version).toBe(9);
  expect(data.plain.reward.map((o) => o.kind === "evolution")).toStrictEqual([true, true, true, false, false]);
  const world = restoreRun(JSON.stringify(data))!;
  claimChest(world, 1);
  expect(world.weapons[0].evolved).toBe("thunderhead");
  expect(world.reward).toHaveLength(2);
});

test("two caches touched at once are opened in turn, each with its own evolution", () => {
  const world = createWorld("two");
  ready(world, 3, 2);
  world.weapons.push({ id: "orbit", level: 5, boost: 1, timer: 0 });
  openPending(world);
  const weapon = (): WeaponId => (cacheForms(world.reward)[0].id === "stormweb" ? "arc" : "orbit");
  expect(weapon()).toBe("arc");
  claimChest(world, 1);
  expect([world.pendingChests, world.chestSizes]).toStrictEqual([2, [3, 2]]);
  claimChest(world);
  expect([world.pendingChests, world.chestSizes, world.status]).toStrictEqual([1, [2], "chest"]);
  expect(weapon()).toBe("orbit");
  claimChest(world, 0);
  expect(world.reward).toHaveLength(1);
  claimChest(world);
  expect(world.weapons.map((w) => w.evolved)).toStrictEqual(["thunderhead", "maelstrom"]);
  expect([world.status, world.chestsOpened]).toStrictEqual(["playing", 2]);
});

test("a cache in the middle of a closed choice leaves that choice waiting", () => {
  const world = createWorld("closed");
  ready(world);
  world.passives = { plating: 1, magnet: 1 };
  Object.assign(world, { pendingLevels: 2, locks: 1 });
  world.queue.hold = true;
  openWaiting(world);
  const cards = world.offers.map((o) => o.id);
  closeWaiting(world);

  world.passives.capacitor = 1;
  Object.assign(world, { pendingChests: 1, chestSizes: [3] });
  step(world, { x: 0, y: 0, hold: true });
  expect([world.status, world.queue.shelved]).toStrictEqual(["chest", true]);
  const back = restoreRun(serializeRun(world))!;
  claimChest(back, 2);
  expect(back.offers.map((o) => o.id)).toStrictEqual(cards);
  claimChest(back);
  expect([back.status, back.queue.shelved, back.pendingLevels]).toStrictEqual(["playing", true, 2]);
  openWaiting(back);
  expect(back.status).toBe("levelup");
  while (back.status === "levelup") chooseUpgrade(back, 0);
  expect([back.status, back.pendingLevels]).toStrictEqual(["playing", 0]);
});

test("the record has the forms with the one picked, and then what was given", () => {
  const lines: Record<string, unknown>[] = [];
  const sink = {
    write: (_: string, line: string) => lines.push(JSON.parse(line) as Record<string, unknown>),
    recall: () => null,
    remember: () => undefined,
  };
  const world = touched(3);
  const game = { screen: "run" as const, world, speed: 1 };
  const inner = { onClaim: (pick?: number) => claimChest(world, pick) } as UiCallbacks;
  const callbacks = recordChoices(inner, game, new RunRecorder(sink, "abc"));
  const rest = world.reward.slice(3).map((o) => o.id);
  callbacks.onClaim();
  callbacks.onClaim(1);
  callbacks.onClaim();
  const caches = lines.filter((l) => l.e === "cache");
  expect(caches).toHaveLength(2);
  expect(caches[0]).toMatchObject({ evolution: "thunderhead", offers: ARC_FORMS.map((id) => ({ id })) });
  expect(caches[1]).toMatchObject({ offers: rest.map((id) => ({ id })) });
  expect(caches[1]).not.toHaveProperty("evolution");
});
