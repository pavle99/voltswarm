/** The sprites of the mines. */
import type { Bake } from "./bake.ts";
import { dot, fillPoly, glowShape, polygon, regular, strokePath } from "./draw.ts";

/** Radius in atlas pixels of the shell with its spikes, and of the ring. */
export const MINE_BASE = { shell: 25, ring: 42 } as const;

const LIME = "#b6ff3a";
/** Six blunt spikes round a hexagon: nothing else on the ground is dark with a bright edge. */
const SPIKES = regular(6, 0.66);
const HEXAGON = regular(6, 1, Math.PI / 6);

export function bakeMines(bake: Bake) {
  const { shell, ring } = MINE_BASE;
  return {
    body: bake(72, 72, (c) => {
      glowShape(c, (g, r) => polygon(g, SPIKES, r), shell, LIME, "#141d0a", 3);
      fillPoly(c, HEXAGON, shell * 0.5, "#2c3d14");
      strokePath(c, HEXAGON, shell * 0.5, "#6f9c26", 2);
      dot(c, shell * 0.2, "#0a0f05");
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
