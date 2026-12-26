/** The sprites of the drones. They point along +x, and are solid and pale: enemies are dark with a bright rim. */
import type { Bake } from "./bake.ts";
import { fillPoly, polygon, type Ctx } from "./draw.ts";

/** Half the length of a drone in its sprite, in atlas pixels. */
export const DRONE_BASE = 24;

/** A thin swept wing with a deep notch, like a swallow. */
const WING = [1, 0, 0.1, 0.3, -0.85, 0.85, -0.3, 0, -0.85, -0.85, 0.1, -0.3];
const WING_SLIT = [0.62, 0, 0.05, 0.1, -0.12, 0, 0.05, -0.1];
/** Wolfpack's: broad shoulders and two prongs in front. */
const WOLF = [
  1, 0.16, 0.35, 0.34, 0, 0.85, -0.9, 0.7, -0.45, 0.25, -0.6, 0, -0.45, -0.25, -0.9, -0.7, 0, -0.85, 0.35, -0.34, 1,
  -0.16, 0.55, 0,
];
const WOLF_SLIT = [0.3, 0, 0, 0.22, -0.3, 0, 0, -0.22];

const FILL = "#e9e2ff";
const RIM = "#9d86f0";
const DARK = "#2b2352";

function craft(c: Ctx, hull: readonly number[], slit: readonly number[]): void {
  polygon(c, hull, DRONE_BASE);
  c.lineJoin = "round";
  c.lineWidth = 5;
  c.strokeStyle = RIM;
  c.shadowColor = RIM;
  c.shadowBlur = 5;
  c.stroke();
  c.shadowBlur = 0;
  c.fillStyle = FILL;
  c.fill();
  fillPoly(c, slit, DRONE_BASE, DARK);
}

export function bakeDrones(bake: Bake) {
  return {
    body: bake(64, 64, (c) => craft(c, WING, WING_SLIT)),
    wolf: bake(64, 64, (c) => craft(c, WOLF, WOLF_SLIT)),
  };
}
