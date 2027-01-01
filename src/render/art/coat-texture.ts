/** The shell of an enemy that Shielded has not been hit off yet. */
import type { Bake } from "./bake.ts";

/** Corners of the hexagon, as a share of the enemy's radius. It sits inside an elite's circling shapes. */
const REACH = 1.38;

/** Drawn for a radius of BASE.enemy. A dark edge keeps it readable on bright bodies and dark ones. */
export function bakeCoat(bake: Bake, r: number) {
  const reach = r * REACH;
  return bake(reach * 2 + 10, reach * 2 + 10, (c) => {
    c.lineJoin = "round";
    c.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
      c.lineTo(Math.cos(a) * reach, Math.sin(a) * reach);
    }
    c.closePath();
    c.fillStyle = "rgba(220, 244, 255, 0.14)";
    c.fill();
    for (const [width, color] of [
      [7, "rgba(4, 10, 24, 0.85)"],
      [3.5, "#eaf8ff"],
    ] as const) {
      c.lineWidth = width;
      c.strokeStyle = color;
      c.stroke();
    }
  });
}
