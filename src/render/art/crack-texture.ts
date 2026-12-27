/** The crack Breaker leaves on an enemy. */
import type { Bake } from "./bake.ts";

/** Lines from the middle to the rim, as fractions of the enemy's radius. */
const LINES = [
  [-0.05, 0.05, 0.25, -0.2, 0.2, -0.5, 0.55, -0.85],
  [-0.05, 0.05, -0.35, -0.1, -0.5, -0.45, -0.85, -0.55],
  [-0.05, 0.05, 0.05, 0.35, -0.2, 0.6, -0.15, 0.95],
  [0.25, -0.2, 0.55, -0.1, 0.9, 0.2],
];

/** Drawn for a radius of BASE.enemy. A dark edge keeps it readable on bright bodies and dark ones. */
export function bakeCrack(bake: Bake, r: number) {
  return bake(r * 2 + 8, r * 2 + 8, (c) => {
    c.lineJoin = "round";
    c.lineCap = "round";
    for (const [width, color] of [
      [7, "#12040f"],
      [3, "#ffd6f6"],
    ] as const) {
      c.lineWidth = width;
      c.strokeStyle = color;
      for (const line of LINES) {
        c.beginPath();
        c.moveTo(line[0] * r, line[1] * r);
        for (let i = 2; i < line.length; i += 2) c.lineTo(line[i] * r, line[i + 1] * r);
        c.stroke();
      }
    }
  });
}
