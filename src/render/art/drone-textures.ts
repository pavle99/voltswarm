/** The sprites of the drones. */
import type { Bake } from "./bake.ts";
import { dot } from "./draw.ts";

export function bakeDrones(bake: Bake) {
  return { body: bake(48, 48, (c) => dot(c, 12, "#ffffff")) };
}
