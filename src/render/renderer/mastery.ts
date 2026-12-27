/** Everything mastery adds to the picture, gathered from each weapon's own module. */
import type { World } from "../../sim/types.ts";
import { drawArcMastery, ARC_MASTERY_EVENTS, ARC_MASTERY_PARTICLES } from "./arc-mastery.ts";
import { drawDronesMastery, DRONES_MASTERY_EVENTS, DRONES_MASTERY_PARTICLES } from "./drones-mastery.ts";
import { drawHarpoonMastery, HARPOON_MASTERY_EVENTS, HARPOON_MASTERY_PARTICLES } from "./harpoon-mastery.ts";
import { drawLanceMastery, LANCE_MASTERY_EVENTS, LANCE_MASTERY_PARTICLES } from "./lance-mastery.ts";
import { drawMinesMastery, MINES_MASTERY_EVENTS, MINES_MASTERY_PARTICLES } from "./mines-mastery.ts";
import { drawOrbitMastery, ORBIT_MASTERY_EVENTS, ORBIT_MASTERY_PARTICLES } from "./orbit-mastery.ts";
import { drawPulseMastery, PULSE_MASTERY_EVENTS, PULSE_MASTERY_PARTICLES } from "./pulse-mastery.ts";
import type { Handler, Scene } from "./scene.ts";
import { drawWakeMastery, WAKE_MASTERY_EVENTS, WAKE_MASTERY_PARTICLES } from "./wake-mastery.ts";

const PARTS = [
  ARC_MASTERY_PARTICLES,
  ORBIT_MASTERY_PARTICLES,
  PULSE_MASTERY_PARTICLES,
  LANCE_MASTERY_PARTICLES,
  WAKE_MASTERY_PARTICLES,
  MINES_MASTERY_PARTICLES,
  DRONES_MASTERY_PARTICLES,
  HARPOON_MASTERY_PARTICLES,
];

export const MASTERY_PARTICLES = {
  fx: PARTS.reduce((sum, p) => sum + p.fx, 0),
  top: PARTS.reduce((sum, p) => sum + p.top, 0),
};

export const MASTERY_EVENTS: Record<string, Handler> = {
  ...ARC_MASTERY_EVENTS,
  ...ORBIT_MASTERY_EVENTS,
  ...PULSE_MASTERY_EVENTS,
  ...LANCE_MASTERY_EVENTS,
  ...WAKE_MASTERY_EVENTS,
  ...MINES_MASTERY_EVENTS,
  ...DRONES_MASTERY_EVENTS,
  ...HARPOON_MASTERY_EVENTS,
};

export function drawMastery(scene: Scene, world: World, alpha: number): void {
  drawArcMastery(scene, world, alpha);
  drawOrbitMastery(scene, world, alpha);
  drawPulseMastery(scene, world, alpha);
  drawLanceMastery(scene, world, alpha);
  drawWakeMastery(scene, world, alpha);
  drawMinesMastery(scene, world, alpha);
  drawDronesMastery(scene, world, alpha);
  drawHarpoonMastery(scene, world, alpha);
}
