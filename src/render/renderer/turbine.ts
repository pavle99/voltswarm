/** What the Foundry's boss shows of its attacks. */
import { ARM_HALF_WIDTH, ARM_LENGTH, armAngle, armCount } from "../../sim/bosses/turbine.ts";
import type { Enemy } from "../../sim/types.ts";
import { FOUNDRY_COLOR, TAU } from "./palette.ts";
import type { Scene } from "./scene.ts";

/** The boss's arms, first shown and then live. */
export function drawArms(scene: Scene, e: Enemy, x: number, y: number, t: number): void {
  const live = e.phase === "arms";
  const count = armCount(e);
  for (let i = 0; i < count; i++) {
    const a = armAngle(e) + (i / count) * TAU;
    const width = live ? ARM_HALF_WIDTH * 2 : 3;
    const alpha = live ? 1 : 0.3 + 0.5 * t;
    const reach = ARM_LENGTH;
    scene.warnings.segment(
      scene.atlas.line,
      x,
      y,
      x + Math.cos(a) * reach,
      y + Math.sin(a) * reach,
      width,
      FOUNDRY_COLOR,
      alpha,
    );
  }
}
