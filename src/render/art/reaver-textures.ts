/**
 * The Reaver: a hooked body with two scythe arms, and the saw it throws. Both are baked white
 * over a dark hull, so a tint gives each stage its own colour.
 */
import { bakeEnemy, type Bake } from "./bake.ts";
import { dot, glowShape, polygon, regular, strokePath } from "./draw.ts";
import { BASE } from "./metrics.ts";

/** Points along +x: a beak, two arms swept forward and a split tail. */
const HULL = [
  1.15, 0, 0.45, 0.3, 0.8, 0.55, 1.45, 0.5, 0.95, 1.05, 0.05, 1.15, -0.6, 0.75, -1.25, 0.9, -0.85, 0.25, -1.1, 0, -0.85,
  -0.25, -1.25, -0.9, -0.6, -0.75, 0.05, -1.15, 0.95, -1.05, 1.45, -0.5, 0.8, -0.55, 0.45, -0.3,
];

export function bakeReaver(bake: Bake) {
  const reaver = bakeEnemy(
    bake,
    128,
    BASE.enemy,
    (c, r) => polygon(c, HULL, r),
    "#ffffff",
    "#161616",
    (c, color) => {
      strokePath(c, [0.55, 0, -0.15, 0.5, -0.55, 0, -0.15, -0.5], BASE.enemy, color, 3.5);
      c.save();
      c.translate(BASE.enemy * 0.05, 0);
      dot(c, BASE.enemy * 0.18, color);
      c.restore();
    },
  );
  const teeth = regular(8, 0.62);
  const reaverSaw = bake(96, 96, (c) => {
    glowShape(c, (ctx, r) => polygon(ctx, teeth, r), BASE.blade, "#ffffff", "#242424", 4);
    dot(c, BASE.blade * 0.24, "#ffffff");
  });
  return { reaver, reaverSaw };
}
