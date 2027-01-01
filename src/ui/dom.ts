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
  // Called with nothing, or a handler with an optional argument would take the event for it.
  b.addEventListener("click", () => onClick());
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
  const s = Math.floor(Math.max(seconds, 0));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

const SUFFIXES = ["", "k", "M", "B", "T", "Qa", "Qi"];

/** Three digits at most, whatever the size: 950, 12.4k, 5.88B. */
export function formatShort(value: number): string {
  let n = Math.max(value, 0);
  let step = 0;
  // 999.6 would round up to 1000, which is already the next step.
  while (n >= 999.5 && step < SUFFIXES.length - 1) {
    n /= 1000;
    step++;
  }
  if (n >= 999.5) return value.toExponential(2).replace("+", "");
  if (step === 0) return String(Math.round(n));
  // As it will read once rounded: 9.996 is 10.0, not 10.00.
  const decimals = n < 9.995 ? 2 : n < 99.95 ? 1 : 0;
  return n.toFixed(decimals) + SUFFIXES[step];
}

export const formatMultiplier = (value: number): string => `×${value.toFixed(2)}`;
