/** The sprites of the mines. */
import type { Bake } from "./bake.ts";
import { dot } from "./draw.ts";

export function bakeMines(bake: Bake) {
  return { body: bake(48, 48, (c) => dot(c, 12, "#ffffff")) };
}
