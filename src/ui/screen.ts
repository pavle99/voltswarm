/** The overlay every screen is drawn into, and which screen is on it. */
import { el } from "./dom.ts";

/** Screens opened from the start screen, which close back to it. */
const SUBMENUS = ["setup", "help", "workshop", "achievements"] as const;
type Submenu = (typeof SUBMENUS)[number];
export type Mode = "none" | "start" | Submenu | "pause" | "levelup" | "chest" | "summary";

/** Screens with the arena still showing through. */
const OVER_ARENA: readonly Mode[] = ["none", "levelup", "chest"];

export type Screen = ReturnType<typeof createScreen>;

/** `onChange` runs after a screen opens or closes. */
export function createScreen(hudRoot: HTMLElement, onChange: () => void) {
  const overlay = el("div", "vs-overlay");
  overlay.hidden = true;
  let mode: Mode = "none";
  let openedAt = 0;
  const closable = (): boolean => (SUBMENUS as readonly Mode[]).includes(mode);

  return {
    overlay,
    mode: (): Mode => mode,
    /** Milliseconds the screen has been up. */
    age: (): number => performance.now() - openedAt,
    closable,
    overArena: (): boolean => OVER_ARENA.includes(mode),
    open(next: Mode, panel: HTMLElement): void {
      mode = next;
      openedAt = performance.now();
      overlay.className = `vs-overlay vs-mode-${next}`;
      // Stagger index for the entrance animation.
      Array.from(panel.children).forEach((child, i) => (child as HTMLElement).style.setProperty("--n", String(i)));
      overlay.replaceChildren(panel);
      overlay.hidden = false;
      overlay.scrollTop = 0;
      hudRoot.hidden = next === "start" || closable();
      onChange();
    },
    close(): void {
      mode = "none";
      overlay.hidden = true;
      overlay.replaceChildren();
      hudRoot.hidden = false;
      onChange();
    },
    /** Re-renders in place, keeping scroll position and keyboard focus. */
    redraw(panel: HTMLElement): void {
      const top = overlay.scrollTop;
      const focused = (document.activeElement as HTMLElement | null)?.dataset.choice;
      overlay.classList.add("vs-still");
      overlay.replaceChildren(panel);
      overlay.scrollTop = top;
      if (focused) panel.querySelector<HTMLElement>(`[data-choice="${focused}"]`)?.focus({ preventScroll: true });
    },
    focusChoice(...choices: string[]): void {
      for (const choice of choices) {
        const target = overlay.querySelector<HTMLElement>(`[data-choice="${choice}"]`);
        if (target) return target.focus({ preventScroll: true });
      }
    },
  };
}
