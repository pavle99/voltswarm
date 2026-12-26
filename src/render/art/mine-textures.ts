/** The sprites of the mines. */
import type { Bake } from "./bake.ts";
import { dot, fillPoly, glowShape, polygon, regular, strokePath } from "./draw.ts";

/** Radius in atlas pixels of the shell with its spikes, and of the ring. */
export const MINE_BASE = { shell: 25, ring: 42 } as const;

const COBALT = "#7f9bff";
/** Six blunt spikes round a solid hexagon, so it reads as metal beside the slim, bright gems. */
const SPIKES = regular(6, 0.66);
const HEXAGON = regular(6, 1, Math.PI / 6);

export function bakeMines(bake: Bake) {
  const { shell, ring } = MINE_BASE;
  return {
    body: bake(72, 72, (c) => {
      glowShape(c, (g, r) => polygon(g, SPIKES, r), shell, COBALT, "#2b3b7a", 3);
      fillPoly(c, HEXAGON, shell * 0.5, "#48599e");
      strokePath(c, HEXAGON, shell * 0.5, "#a9bbff", 2);
      dot(c, shell * 0.2, "#0b1026");
    }),
    // Drawn as light over an enemy, where the dark shell would not show.
    clamp: bake(72, 72, (c) => {
      c.lineJoin = "round";
      strokePath(c, SPIKES, shell, "#ffffff", 5);
      dot(c, shell * 0.3, "#ffffff");
    }),
    ring: bake(96, 96, (c) => {
      c.beginPath();
      c.arc(0, 0, ring, 0, Math.PI * 2);
      c.lineWidth = 3;
      c.strokeStyle = "#ffffff";
      c.stroke();
    }),
  };
}
