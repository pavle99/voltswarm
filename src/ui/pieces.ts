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
