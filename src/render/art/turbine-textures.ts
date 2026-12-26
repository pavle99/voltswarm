import { bakeEnemy, type Bake } from "./bake.ts";
import { dot, glowShape, polygon, regular, strokePath } from "./draw.ts";
import { BASE } from "./metrics.ts";

/** The Foundry boss. */
export function bakeTurbine(bake: Bake) {
  const turbine = bakeEnemy(
    bake,
    336,
    BASE.boss,
    (c, r) => polygon(c, regular(16, 0.84), r),
    "#c08bff",
    "#1a1026",
    (c, color) => strokePath(c, regular(24), BASE.boss * 0.5, color, 6),
  );
  const turbineCore = bake(160, 160, (c) => {
    const r = BASE.boss * 0.42;
    glowShape(c, (g, rr) => polygon(g, regular(6, 0.4), rr), r, "#c08bff", "#2a1546", 8);
    dot(c, r * 0.3, "#f4eaff");
  });
  return { turbine, turbineCore };
}
