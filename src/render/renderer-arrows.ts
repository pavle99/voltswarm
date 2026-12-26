import type { Scene } from "./renderer-scene.ts";

/** The pointer of an off-screen marker at (ax, ay), aimed at (x, y). */
export function drawArrowHead(
  scene: Scene,
  ax: number,
  ay: number,
  x: number,
  y: number,
  reach: number,
  scale: number,
  color: number,
  alpha: number,
): void {
  const { view } = scene;
  const angle = Math.atan2(y - view.camY, x - view.camX);
  scene.arrows.push(
    scene.atlas.arrow,
    ax + Math.cos(angle) * reach,
    ay + Math.sin(angle) * reach,
    scale,
    scale,
    angle,
    color,
    alpha,
  );
}
