import { afterAll, beforeAll, expect, test, vi } from "vitest";

import { createAnnouncer, REAVER_CARD } from "../src/ui/hud/announce.ts";
import { fakeDocument, FakeNode } from "./fake-dom.ts";

beforeAll(() => vi.stubGlobal("document", fakeDocument));
afterAll(() => vi.unstubAllGlobals());

const ELITE = { title: "Elite", name: "Shielded", color: "#5ab8ff" };

function announcer() {
  const root = new FakeNode("div");
  const out = createAnnouncer(root as unknown as HTMLElement);
  return { out, warning: root.querySelector(".vs-warning")!, card: root.querySelector(".vs-bosscard")! };
}

test("an elite's card leaves the boss warning alone", () => {
  const { out, warning, card } = announcer();
  out.warn(true, true);
  out.arrive(ELITE);
  expect(warning.hidden).toBe(false);
  expect(card.hidden).toBe(false);
});

test("a boss's card takes the place of the warning and of an elite's card", () => {
  const { out, warning, card } = announcer();
  out.warn(true, true);
  out.arrive(ELITE);
  out.arrive(REAVER_CARD);
  expect(warning.hidden).toBe(true);
  expect(card.textContent).toContain("The Reaver");
  expect(card.classList.contains("vs-elitecard")).toBe(false);
});

test("an elite's card does not replace a boss's while it is up", () => {
  const { out, card } = announcer();
  out.arrive(REAVER_CARD);
  out.arrive(ELITE);
  expect(card.textContent).toContain("The Reaver");
  out.tick(10);
  out.arrive(ELITE);
  expect(card.textContent).toContain("Shielded");
});
