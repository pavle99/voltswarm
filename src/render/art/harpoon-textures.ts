/** The sprites of the harpoon. */
import type { Bake } from "./bake.ts";
import { fillPoly, polygon, type Ctx } from "./draw.ts";

/** Half the length of the head in atlas pixels. */
export const HEAD_LENGTH = 32;
/** Length of one link in atlas pixels. */
export const LINK_LENGTH = 24;

const DARK = "#26324a";
const STEEL = "#c8d6e8";
const EDGE = "#f4f8ff";

/** Upper half of the outline, tip on the right: a long point, two barbs swept back, and the shank. */
const POINT = [1, 0, 0.3, -0.24, -0.12, -0.56, 0.02, -0.12, -0.3, -0.1, -0.62, -0.42, -0.5, -0.09, -1, -0.09];

/** The same shape with its lower half mirrored on. */
function whole(half: readonly number[]): number[] {
  const points = [...half];
  for (let i = half.length - 2; i > 0; i -= 2) points.push(half[i], -half[i + 1]);
  return points;
}

function drawHead(c: Ctx): void {
  polygon(c, whole(POINT), HEAD_LENGTH);
  c.lineJoin = "round";
  c.lineWidth = 5;
  c.strokeStyle = DARK;
  c.stroke();
  c.fillStyle = STEEL;
  c.fill();
  // The lower side lies in shadow, the upper edge catches the light.
  fillPoly(c, [...POINT.map((v, i) => (i % 2 ? -v : v)), -1, 0], HEAD_LENGTH, "#8496b4");
  fillPoly(c, [1, 0, 0.3, -0.24, 0.1, -0.12, 0.2, 0], HEAD_LENGTH, EDGE);
}

/** A flat link: an outlined bar with a slot, so a row of them reads as a chain. */
function drawLink(c: Ctx): void {
  c.lineCap = "round";
  const bar = (length: number, width: number, color: string): void => {
    c.beginPath();
    c.moveTo(-length, 0);
    c.lineTo(length, 0);
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  };
  bar(9, 9, DARK);
  bar(9, 6, STEEL);
  bar(5, 2, DARK);
}

export function bakeHarpoons(bake: Bake) {
  return { head: bake(76, 48, drawHead), link: bake(30, 12, drawLink) };
}
