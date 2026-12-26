/** The Foundry's idle floor: rusty plates, each marked with the number of its circuit. */
import type { Graphics } from "pixi.js";

import { circuitOf, PLATE_COLS, PLATE_SIZE, plateX, plateY } from "../sim/floor/plates.ts";
import { createRng, type Rng } from "../sim/rng.ts";

const PLATES = Array.from({ length: PLATE_COLS * PLATE_COLS }, (_, i) => i);
const HALF = PLATE_SIZE / 2;
/** Between a plate's edge and its metal, and how much its corners are cut. */
const GAP = 4;
const CHAMFER = 16;
/** Half the width of the dial in the middle. */
export const HUB = 50;
export const PIP_RADIUS = 10;

/** Where the pips of each circuit sit around the middle of a plate, as on a die. */
export const PIPS: readonly (readonly (readonly [x: number, y: number])[])[] = [
  [[0, 0]],
  [
    [-17, 0],
    [17, 0],
  ],
  [
    [0, -20],
    [-18, 12],
    [18, 12],
  ],
  [
    [-16, -16],
    [16, -16],
    [-16, 16],
    [16, 16],
  ],
];

const TONES = [0x1b0f0a, 0x170c09, 0x20120b];

function fillWith(g: Graphics, color: number, alpha: number): void {
  // Pixi's Graphics.fill, which the rule mistakes for Array#fill.
  // oxlint-disable-next-line unicorn/no-array-fill-with-reference-type
  g.fill({ color, alpha });
}

/** A square around (x, y) with its corners cut off. */
function cutSquare(g: Graphics, x: number, y: number, half: number, cut: number): void {
  const near = half - cut;
  g.poly(
    [-near, -half, near, -half, half, -near, half, near, near, half, -near, half, -half, near, -half, -near].map(
      (v, i) => v + (i % 2 === 0 ? x : y),
    ),
  );
}

/** The metal itself, in a few tones so the floor is not one flat sheet, with a lit rim. */
function metal(g: Graphics, rng: Rng): void {
  const toneOf = PLATES.map(() => rng.int(TONES.length));
  TONES.forEach((tone, k) => {
    for (const i of PLATES) if (toneOf[i] === k) cutSquare(g, plateX(i), plateY(i), HALF - GAP, CHAMFER);
    fillWith(g, tone, 0.8);
  });
  for (const i of PLATES) cutSquare(g, plateX(i), plateY(i), HALF - GAP, CHAMFER);
  g.stroke({ width: 2.5, color: 0x5a3420, alpha: 0.75 });
}

/** A lighter top left and a darker bottom right edge inside the rim. */
function bevel(g: Graphics): void {
  const d = HALF - GAP - 5;
  const c = d - CHAMFER;
  for (const [side, color, alpha] of [
    [-1, 0x7d4a2c, 0.28],
    [1, 0x050201, 0.7],
  ] as const) {
    for (const i of PLATES) {
      const [x, y] = [plateX(i), plateY(i)];
      g.moveTo(x + side * d, y - side * c)
        .lineTo(x + side * d, y + side * c)
        .lineTo(x + side * c, y + side * d)
        .lineTo(x - side * c, y + side * d);
    }
    g.stroke({ width: 2, color, alpha });
  }
}

/** Slanted tread bars in one quarter of the plate, around (x, y). */
function tread(g: Graphics, x: number, y: number): void {
  for (let row = -1; row <= 1; row++)
    for (let col = -1; col <= 1; col++) {
      const [cx, cy] = [x + col * 22, y + row * 22];
      const lean = (row + col) % 2 === 0 ? 1 : -1;
      g.moveTo(cx - 6, cy - 6 * lean).lineTo(cx + 6, cy + 6 * lean);
    }
}

/** Cooling slots. */
function slots(g: Graphics, x: number, y: number): void {
  for (let k = -2; k <= 2; k++) g.moveTo(x - 30, y + k * 13).lineTo(x + 30, y + k * 13);
}

function hatch(g: Graphics, x: number, y: number): void {
  cutSquare(g, x, y, 32, 8);
  g.moveTo(x - 14, y).lineTo(x + 14, y);
}

/** Two opposite quarters of every plate have some fitting on them. */
function fittings(g: Graphics, rng: Rng): void {
  const kinds = [tread, slots, hatch];
  for (const i of PLATES) {
    const flip = rng.int(2) * 2 - 1;
    for (const side of [-1, 1]) {
      const draw = kinds[rng.int(kinds.length)];
      draw(g, plateX(i) + side * 92, plateY(i) + side * flip * 92);
    }
  }
  g.stroke({ width: 3, color: 0x4a2b1b, alpha: 0.42 });
}

/** Wires from the hub to the middle of each edge, each with a kink on its way. */
function wiring(g: Graphics, rng: Rng): void {
  const end = HALF - 14;
  for (const i of PLATES)
    for (let side = 0; side < 4; side++) {
      const [ux, uy] = [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ][side];
      const kink = rng.int(2) * 24 - 12;
      const at = rng.range(HUB + 18, end - 42);
      for (const lane of [-5, 5]) {
        const put = (along: number, across: number): [number, number] => [
          plateX(i) + ux * along - uy * across,
          plateY(i) + uy * along + ux * across,
        ];
        g.moveTo(...put(HUB, lane))
          .lineTo(...put(at, lane))
          .lineTo(...put(at + 12, lane + kink))
          .lineTo(...put(end, lane + kink));
      }
    }
  g.stroke({ width: 2, color: 0x8a4f2c, alpha: 0.3 });
}

function rivets(g: Graphics): void {
  const d = HALF - 26;
  for (const [offset, radius, color, alpha] of [
    [1.5, 5, 0x050201, 0.8],
    [0, 4, 0x6e4229, 0.75],
    [-1.2, 1.5, 0xb8764a, 0.6],
  ] as const) {
    for (const i of PLATES)
      for (const [sx, sy] of PIPS[3])
        g.circle(plateX(i) + Math.sign(sx) * d + offset, plateY(i) + Math.sign(sy) * d + offset, radius);
    fillWith(g, color, alpha);
  }
}

/** The dark dial in the middle of each plate. */
function dials(g: Graphics): void {
  for (const i of PLATES) cutSquare(g, plateX(i), plateY(i), HUB, 22);
  fillWith(g, 0x0b0504, 0.9);
  for (const i of PLATES) cutSquare(g, plateX(i), plateY(i), HUB, 22);
  g.stroke({ width: 3, color: 0x7a4526, alpha: 0.7 });
}

/** On each dial, as many pips as the number of its circuit. */
function pips(g: Graphics): void {
  for (const i of PLATES) for (const [x, y] of PIPS[circuitOf(i)]) g.circle(plateX(i) + x, plateY(i) + y, PIP_RADIUS);
  fillWith(g, 0xa9663c, 0.72);
}

/** The whole floor, the same every time. */
export function foundryFloor(g: Graphics): void {
  const rng = createRng("foundry", "arena");
  metal(g, rng);
  bevel(g);
  fittings(g, rng);
  wiring(g, rng);
  rivets(g);
  dials(g);
  pips(g);
}
