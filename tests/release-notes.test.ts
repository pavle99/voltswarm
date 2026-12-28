import { readFileSync } from "node:fs";

import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { loadSeenVersion, saveSeenVersion } from "../src/profile.ts";
import { RELEASES, unreadReleases, VERSION } from "../src/release-notes.ts";
import { newsLink, newsPanel } from "../src/ui/screens/news.ts";
import { fakeDocument, type FakeNode } from "./fake-dom.ts";

let stored: Map<string, string>;

beforeEach(() => {
  stored = new Map();
  vi.stubGlobal("document", fakeDocument);
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
  });
});

afterEach(() => vi.unstubAllGlobals());

const fake = (node: unknown): FakeNode => node as FakeNode;

/** The panel for someone who last saw `seen`, and the release it opens at. */
function open(seen: string | null) {
  const { panel, reveal } = newsPanel(seen, document.createElement("button"));
  const releases = fake(panel).querySelectorAll(".vs-version");
  let shown = -1;
  releases.forEach((node, i) => (node.scrollIntoView = () => (shown = i)));
  reveal();
  return { panel: fake(panel), opensAt: RELEASES[shown].version };
}

test("package.json has the version of the latest notes", () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string };
  expect(pkg.version).toBe(VERSION);
});

test("releases go from newest to oldest, each version once", () => {
  const rank = (version: string): number => version.split(".").reduce((sum, part) => sum * 1000 + Number(part), 0);
  for (let i = 1; i < RELEASES.length; i++) {
    expect(rank(RELEASES[i - 1].version)).toBeGreaterThan(rank(RELEASES[i].version));
    expect(RELEASES[i - 1].date >= RELEASES[i].date).toBe(true);
  }
});

test("the notes open at the oldest unseen version, with the last seen one marked", () => {
  const { panel, opensAt } = open("0.7.0");
  expect(opensAt).toBe("0.8.0");
  expect(panel.querySelectorAll(".vs-unread")).toHaveLength(unreadReleases("0.7.0"));
  expect(panel.querySelector(".vs-last-seen")?.textContent).toBe("Last seen: v0.7.0");
  expect(panel.querySelector(".vs-newer")?.textContent).toContain(`${unreadReleases("0.7.0") - 1} newer`);
});

test("with nothing unread, or no version kept, the notes open at the top", () => {
  for (const seen of [VERSION, null]) {
    const { panel, opensAt } = open(seen);
    expect(opensAt).toBe(VERSION);
    expect(panel.querySelector(".vs-last-seen")).toBeNull();
    expect(panel.querySelector(".vs-newer")).toBeNull();
  }
});

test("a dot marks unread notes", () => {
  const dot = (seen: string | null) => fake(newsLink(seen, () => {})).querySelector(".vs-dot");
  expect(dot("0.9.0")).not.toBeNull();
  expect(dot(null)).not.toBeNull();
  expect(dot(VERSION)).toBeNull();
});

test("a new player has nothing unread, one from before versions does until they look", () => {
  expect(loadSeenVersion()).toBe(VERSION);

  stored = new Map([["voltswarm.settings", "{}"]]);
  expect(loadSeenVersion()).toBeNull();
  saveSeenVersion();
  expect(loadSeenVersion()).toBe(VERSION);
});
