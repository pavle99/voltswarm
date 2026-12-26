import { bakeEnemy, type Bake } from "./bake.ts";
import { dot, dotRing, glowShape, polygon, regular, strokePath } from "./draw.ts";
import { BASE } from "./metrics.ts";

/** The Core and the Matriarch, each with the part that turns against its hull. */
export function bakeBosses(bake: Bake) {
  const bossPoints = regular(12, 0.7);
  const boss = bakeEnemy(
    bake,
    336,
    BASE.boss,
    (c, r) => polygon(c, bossPoints, r),
    "#ff2d5e",
    "#2a0614",
    (c, color) => {
      strokePath(c, regular(24), BASE.boss * 0.6, color, 5);
      dotRing(c, 6, BASE.boss, 0.8, 7, color);
    },
  );
  const bossCore = bake(160, 160, (c) => {
    const r = BASE.boss * 0.5;
    glowShape(c, (g, rr) => polygon(g, regular(3, 0.45), rr), r, "#ff2d5e", "#4a0a20", 8);
    dot(c, r * 0.3, "#ffb13d");
    dot(c, r * 0.12, "#2a0614");
  });

  const petals = regular(18, 0.82);
  const matriarch = bakeEnemy(
    bake,
    336,
    BASE.boss,
    (c, r) => polygon(c, petals, r),
    "#b44dff",
    "#1c0630",
    (c, color) => {
      strokePath(c, regular(6), BASE.boss * 0.55, color, 6);
      dotRing(c, 9, BASE.boss, 0.68, 11, color);
    },
  );
  const matriarchCore = bake(160, 160, (c) => {
    const r = BASE.boss * 0.45;
    glowShape(c, (g, rr) => polygon(g, regular(5, 0.5), rr), r, "#b44dff", "#30084a", 8);
    dot(c, r * 0.3, "#ff8df0");
    dot(c, r * 0.12, "#1c0630");
  });

  return { boss, bossCore, matriarch, matriarchCore };
}
