import type { Input } from "./sim/types.ts";

const AXES: Record<string, readonly [number, number]> = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

/** A single press without a modifier that would make it something else. */
const isPlain = (e: KeyboardEvent): boolean => !(e.repeat || e.ctrlKey || e.metaKey || e.altKey);

/** A focused volume slider keeps its arrow keys. */
function isSliderArrow(e: KeyboardEvent): boolean {
  return e.code.startsWith("Arrow") && e.target instanceof HTMLInputElement && e.target.type === "range";
}

/**
 * Tracks held movement keys by physical position, so it works on any layout, and latches
 * presses of Space and E until the next read, so a tap between two ticks isn't lost.
 * `playing` says whether they act on the run; otherwise they are left to menus and buttons.
 */
export function createInput(playing: () => boolean) {
  const held = new Set<string>();
  const vector: Input = { x: 0, y: 0, dash: false, open: false };
  let dash = false;
  let open = false;
  const isOpen = (e: KeyboardEvent): boolean => e.code === "KeyE" && playing() && isPlain(e);
  /** Dash and open: what one press asks for. */
  const press = (e: KeyboardEvent): void => {
    if (isDash(e)) pressDash(e);
    else if (isOpen(e)) open = true;
  };
  const isDash = (e: KeyboardEvent): boolean =>
    e.code === "Space" && playing() && !(e.target instanceof HTMLButtonElement);
  const pressDash = (e: KeyboardEvent): void => {
    e.preventDefault();
    // Holding the key is still one press.
    if (!e.repeat) dash = true;
  };
  window.addEventListener("keydown", (e) => {
    if (isSliderArrow(e)) return;
    if (e.code in AXES) {
      e.preventDefault();
      held.add(e.code);
    } else press(e);
  });
  window.addEventListener("keyup", (e) => held.delete(e.code));
  window.addEventListener("blur", () => {
    held.clear();
    dash = false;
    open = false;
  });
  return {
    /** A press from somewhere other than the keyboard. */
    open(): void {
      open = true;
    },
    read(): Input {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const [dx, dy] = AXES[code];
        x += dx;
        y += dy;
      }
      vector.x = Math.sign(x);
      vector.y = Math.sign(y);
      vector.dash = dash;
      vector.open = open;
      dash = false;
      open = false;
      return vector;
    },
  };
}
