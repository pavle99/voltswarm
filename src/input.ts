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

/**
 * Tracks held movement keys by physical position, so it works on any layout, and latches
 * presses of Space until the next read, so a tap between two ticks isn't lost.
 * `playing` says whether Space means dash; otherwise it is left to menus and buttons.
 */
export function createInput(playing: () => boolean) {
  const held = new Set<string>();
  const vector: Input = { x: 0, y: 0, dash: false };
  let dash = false;
  window.addEventListener("keydown", (e) => {
    // A focused volume slider keeps its arrow keys.
    if (e.code.startsWith("Arrow") && e.target instanceof HTMLInputElement && e.target.type === "range") return;
    if (e.code in AXES) {
      e.preventDefault();
      held.add(e.code);
    } else if (e.code === "Space" && playing() && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      // Holding the key is still one press.
      if (!e.repeat) dash = true;
    }
  });
  window.addEventListener("keyup", (e) => held.delete(e.code));
  window.addEventListener("blur", () => {
    held.clear();
    dash = false;
  });
  return {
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
      dash = false;
      return vector;
    },
  };
}
