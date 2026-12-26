/** The sprites of the Mythics. */
import type { Bake } from "./bake.ts";
import { fillPoly, glowShape, polygon } from "./draw.ts";

/** Radius in atlas pixels of the shard and of the lens. */
export const MYTHIC_BASE = { shard: 26, lens: 124 } as const;

/** A lopsided splinter along +x, so it doesn't pass for one of Orbit's even blades. */
const SPLINTER = [1.2, 0.1, 0.15, 0.6, -0.95, 0.3, -0.6, -0.25, 0.3, -0.55];
const FACET = [1.2, 0.1, 0.15, 0.6, -0.1, -0.05];

export function bakeMythics(bake: Bake) {
  const { shard, lens } = MYTHIC_BASE;
  return {
    shard: bake(88, 88, (c) => {
      glowShape(c, (g, r) => polygon(g, SPLINTER, r), shard, "#a07dff", "#5a35c9", 3);
      fillPoly(c, FACET, shard, "#efe6ff");
    }),
    // Clear in the middle and darkest just inside its thin rim.
    lens: bake(256, 256, (c) => {
      const shade = c.createRadialGradient(0, 0, 0, 0, 0, lens);
      shade.addColorStop(0, "rgba(2,1,12,0)");
      shade.addColorStop(0.45, "rgba(2,1,12,0.1)");
      shade.addColorStop(0.93, "rgba(2,1,12,0.75)");
      shade.addColorStop(1, "rgba(2,1,12,0.45)");
      c.beginPath();
      c.arc(0, 0, lens, 0, Math.PI * 2);
      c.fillStyle = shade;
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = "rgba(125,134,255,0.6)";
      c.stroke();
    }),
  };
}
