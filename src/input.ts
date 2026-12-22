import type { Input } from './sim/types.ts';

const AXES: Record<string, readonly [number, number]> = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

/** Tracks held movement keys by physical position, so it works on any layout. */
export function createInput() {
  const held = new Set<string>();
  const vector: Input = { x: 0, y: 0 };
  window.addEventListener('keydown', (e) => {
    if (e.code in AXES) {
      e.preventDefault();
      held.add(e.code);
    }
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear());
  return {
    read(): Input {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const [dx, dy] = AXES[code]!;
        x += dx;
        y += dy;
      }
      vector.x = Math.sign(x);
      vector.y = Math.sign(y);
      return vector;
    },
  };
}
