/** Headings and sections shared by the screens. */
import { el } from "./dom.ts";
import { lettering } from "./lettering.ts";

export function heading(level: "h1" | "h2", text: string, className = ""): HTMLElement {
  const h = el(level, className);
  h.append(lettering(text));
  return h;
}

export function section(title: string, ...children: Node[]): HTMLElement {
  return el("section", "vs-section", el("h3", "", title), ...children);
}

/** The part of a panel that scrolls when it doesn't all fit. What stands beside it stays put. */
export const scroller = (...children: Node[]): HTMLElement => el("div", "vs-scroll", ...children);

/** Numbers side by side, each under its name. */
export function statGrid(entries: readonly (readonly [name: string, value: string])[]): HTMLElement {
  const stats = el("dl", "vs-stats");
  for (const [name, value] of entries) stats.append(el("div", "", el("dt", "", name), el("dd", "", value)));
  return stats;
}

/** The big number at the top of a summary. */
export function headline(label: string, value: string): HTMLElement {
  return el("div", "vs-score", el("span", "", label), lettering(value));
}
