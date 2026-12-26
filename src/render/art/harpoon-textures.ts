/** The sprites of the harpoon. */
import type { Bake } from "./bake.ts";
import { dot } from "./draw.ts";

export function bakeHarpoons(bake: Bake) {
  return { body: bake(48, 48, (c) => dot(c, 12, "#ffffff")) };
}
