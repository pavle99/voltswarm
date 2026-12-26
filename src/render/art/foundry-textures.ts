import { bakeEnemy, type Bake } from "./bake.ts";
import { dot, polygon, regular } from "./draw.ts";
import { BASE } from "./metrics.ts";

/** The Foundry's enemies. */
export function bakeFoundry(bake: Bake) {
  const dynamo = bakeEnemy(
    bake,
    96,
    BASE.enemy,
    (c, r) => polygon(c, regular(12, 0.8), r * 1.15),
    "#9fb4d8",
    "#161d2b",
    (c, color) => dot(c, BASE.enemy * 0.3, color),
  );
  const pylon = bakeEnemy(
    bake,
    96,
    BASE.enemy,
    (c, r) => polygon(c, regular(3, 0.45), r * 1.25),
    "#b07bff",
    "#1d0f36",
    (c, color) => dot(c, BASE.enemy * 0.2, color),
  );
  const stoker = bakeEnemy(
    bake,
    96,
    BASE.enemy,
    (c, r) => polygon(c, [1.2, 0.3, 0.4, 1, -1, 0.8, -1, -0.8, 0.4, -1, 1.2, -0.3], r),
    "#ff4fd8",
    "#33072a",
    (c, color) => dot(c, BASE.enemy * 0.3, color),
  );
  return { dynamo, pylon, stoker };
}
