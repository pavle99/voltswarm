import { readdirSync, readFileSync } from "node:fs";

import { expect, test } from "vitest";

/** The page itself and the full-window layer the screens are drawn on. */
const PAGE = /^(?:html|body|#ui|#game|\.vs-overlay|\.vs-mode-[a-z]+)$/;
const SCROLLS = /overflow(?:-[xy])?:[^;]*\b(?:auto|scroll)\b/;

const ui = new URL("../src/ui/", import.meta.url);

/** Every rule in the UI's styles as its selectors and its declarations, inside media queries too. */
function rules(): { selectors: string[]; body: string }[] {
  const files = readdirSync(ui, { recursive: true, encoding: "utf8" }).filter((name) => name.endsWith(".css"));
  const css = files.map((name) => readFileSync(new URL(name, ui), "utf8")).join("\n");
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, "");
  return Array.from(plain.matchAll(/([^{}]+)\{([^{}]*)\}/g), ([, head, body]) => ({
    selectors: head.split(",").map((s) => s.trim()),
    body,
  }));
}

test("only a screen can scroll, never the page behind it", () => {
  const page = rules().filter((rule) => rule.selectors.some((s) => PAGE.test(s)));
  expect(page.length).toBeGreaterThan(2);
  expect(page.filter((rule) => SCROLLS.test(rule.body))).toEqual([]);
});
