import { RUN_SECONDS } from "../sim/constants.ts";

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = "",
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

export function button(className: string, onClick: () => void, ...children: (Node | string)[]): HTMLButtonElement {
  const b = el("button", className, ...children);
  b.type = "button";
  b.addEventListener("click", onClick);
  // A held Enter/Space must not click over and over, or click a freshly focused button.
  b.addEventListener("keydown", (e) => {
    if (e.repeat && (e.key === "Enter" || e.key === " ")) e.preventDefault();
  });
  return b;
}

const ARROW_STEPS = new Map([
  ["ArrowRight", 1],
  ["ArrowLeft", -1],
]);

/** Which way a left or right arrow goes; 0 for any other key. */
export const arrowStep = (name: string): number => ARROW_STEPS.get(name) ?? 0;

export function formatTime(seconds: number): string {
  const s = Math.floor(Math.min(Math.max(seconds, 0), RUN_SECONDS));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export const formatMultiplier = (value: number): string => `×${value.toFixed(2)}`;
