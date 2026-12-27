/**
 * The Rift's and the Foundry's own Drifters, Darts and Bulwarks. The Rift's are torn and uneven,
 * the Foundry's machined. All point along +x, so rotation = heading.
 */
import { bakeEnemy, bakePart, type Bake, type EnemyTextures } from "./bake.ts";
import { dot, fillPoly, polygon, regular, strokePath, type Ctx, type Path } from "./draw.ts";
import { BASE } from "./metrics.ts";

export type KinPartKind = "writher" | "burrower" | "roller" | "anvil";

interface Drawing {
  outline: number[];
  color: string;
  dark: string;
  still: (ctx: Ctx, color: string) => void;
  /** The part that moves, for those that have one. */
  moving?: (ctx: Ctx, color: string, fill: string) => void;
}

const R = BASE.enemy;

/** Lines through points in units of the radius. */
function lines(c: Ctx, color: string, width: number, paths: readonly (readonly number[])[]): void {
  c.beginPath();
  for (const points of paths) {
    c.moveTo(points[0] * R, points[1] * R);
    for (let i = 2; i < points.length; i += 2) c.lineTo(points[i] * R, points[i + 1] * R);
  }
  c.lineWidth = width;
  c.strokeStyle = color;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.stroke();
}

function at(c: Ctx, x: number, y: number, draw: () => void): void {
  c.save();
  c.translate(x * R, y * R);
  draw();
  c.restore();
}

/** A lopsided head with a ragged back; its tail lashes behind it. */
const writher: Drawing = {
  outline: [
    1.15, 0.12, 0.85, 0.72, 0.2, 1.02, -0.25, 0.66, -0.7, 0.86, -0.55, 0.28, -0.82, 0, -0.5, -0.3, -0.78, -0.8, -0.15,
    -0.68, 0.3, -1, 0.9, -0.62,
  ],
  color: "#bb66ff",
  dark: "#22083d",
  still: (c, color) => {
    at(c, 0.48, -0.3, () => dot(c, R * 0.17, color));
    at(c, 0.55, 0.32, () => dot(c, R * 0.11, color));
  },
  moving: (c, color, fill) => {
    fillPoly(c, [-0.55, 0.3, -1.05, 0.1, -1.5, 0.42, -1.2, -0.05, -1.45, -0.3, -0.95, -0.14, -0.55, -0.3], R, fill);
    lines(c, color, 6, [
      [-0.6, 0.24, -1.05, 0.1, -1.45, 0.42],
      [-0.9, 0, -1.4, -0.28],
    ]);
  },
};

/** A thin torn claw: two hooks reaching forward round a notch. */
const skitter: Drawing = {
  outline: [
    1.45, 0.5, 0.45, 0.82, -0.35, 0.5, -1.15, 0.95, -0.75, 0.18, -1.3, 0, -0.75, -0.18, -1.15, -0.95, -0.35, -0.5, 0.45,
    -0.82, 1.45, -0.5, 0.35, -0.3, -0.1, 0, 0.35, 0.3,
  ],
  color: "#ecd4ff",
  dark: "#2e1c4a",
  still: (c, color) => at(c, -0.42, 0, () => dot(c, R * 0.16, color)),
};

/** A heavy lump of broken floor with a violet heart showing through the splits. */
const burrower: Drawing = {
  outline: [
    1.12, 0.18, 0.78, 0.44, 0.92, 0.82, 0.34, 0.86, 0.1, 1.12, -0.38, 0.84, -0.9, 0.86, -0.82, 0.34, -1.14, 0.02, -0.84,
    -0.3, -0.98, -0.76, -0.42, -0.74, -0.16, -1.12, 0.28, -0.84, 0.86, -0.9, 0.8, -0.42, 1.14, -0.18, 0.6, 0,
  ],
  color: "#22d9b4",
  dark: "#062b27",
  still: (c, color) =>
    lines(c, color, 4, [
      [-0.9, 0.62, -0.5, 0.34, -0.36, 0.08],
      [-0.66, -0.56, -0.44, -0.24, -0.36, 0.08],
      [0.16, 0.92, 0.24, 0.5, 0.05, 0.3],
      [0.22, -0.86, 0.34, -0.44, 0.08, -0.3],
    ]),
  moving: (c) => {
    const heart = [0.48, 0, 0.14, 0.14, 0.04, 0.44, -0.14, 0.14, -0.42, 0.1, -0.18, -0.08, -0.12, -0.4, 0.1, -0.14];
    fillPoly(c, heart, R, "#c27bff");
    dot(c, R * 0.1, "#ffffff");
  },
};

/** A studded wheel; only the spokes show it turning. */
const roller: Drawing = {
  outline: regular(20, 0.9),
  color: "#ff8a3d",
  dark: "#2e1203",
  still: (c, color) => strokePath(c, regular(24), R * 0.64, color, 3),
  moving: (c, color) => {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      lines(c, color, 6, [[0, 0, Math.cos(a) * 0.62, Math.sin(a) * 0.62]]);
    }
    dot(c, R * 0.2, "#ffe0c0");
  },
};

/** A ram: a broad pointed head, a thin rod and a base plate. */
const piston: Drawing = {
  outline: [
    1.5, 0, 0.7, 0.78, 0.36, 0.78, 0.36, 0.22, -0.66, 0.22, -0.66, 0.68, -1.12, 0.68, -1.12, -0.68, -0.66, -0.68, -0.66,
    -0.22, 0.36, -0.22, 0.36, -0.78, 0.7, -0.78,
  ],
  color: "#ff4438",
  dark: "#340503",
  still: (c, color) => fillPoly(c, [1.06, 0, 0.62, 0.42, 0.62, -0.42], R, color),
};

/** A squat iron block behind a thick pale plate, wider than the block itself. */
const PLATE = [0.5, -1.18, 0.86, -1.04, 1.14, -0.46, 1.14, 0.46, 0.86, 1.04, 0.5, 1.18, 0.56, 0.5, 0.56, -0.5];
const anvil: Drawing = {
  outline: [0.66, 0.78, -0.62, 0.78, -1.02, 0.42, -1.02, -0.42, -0.62, -0.78, 0.66, -0.78],
  color: "#a98a6a",
  dark: "#231812",
  still: (c, color) => {
    fillPoly(c, PLATE, R, color === "#a98a6a" ? "#e9d5ae" : color);
    lines(c, "#231812", 2.5, [
      [0.62, -0.62, 1.08, -0.62],
      [0.62, 0, 1.08, 0],
      [0.62, 0.62, 1.08, 0.62],
    ]);
  },
  // The vents on its back, where it is soft.
  moving: (c) =>
    lines(c, "#ff7a2a", 5, [
      [-0.62, -0.42, -0.62, 0.42],
      [-0.28, -0.42, -0.28, 0.42],
    ]),
};

const path =
  (outline: number[]): Path =>
  (c, r) =>
    polygon(c, outline, r);

function whole(bake: Bake, d: Drawing): EnemyTextures {
  return bakeEnemy(bake, 112, R, path(d.outline), d.color, d.dark, (c, inner) => {
    d.still(c, inner);
    d.moving?.(c, inner, d.dark);
  });
}

const shell = (bake: Bake, d: Drawing): EnemyTextures =>
  bakeEnemy(bake, 112, R, path(d.outline), d.color, d.dark, d.still);

const part = (bake: Bake, d: Drawing): EnemyTextures => bakePart(bake, d.color, d.dark, d.moving!);

/** Whole, without their moving part, and that part alone. */
export function bakeKin(bake: Bake) {
  const jointed = { writher, burrower, roller, anvil };
  const each = (make: (bake: Bake, d: Drawing) => EnemyTextures): Record<KinPartKind, EnemyTextures> => ({
    writher: make(bake, jointed.writher),
    burrower: make(bake, jointed.burrower),
    roller: make(bake, jointed.roller),
    anvil: make(bake, jointed.anvil),
  });
  return {
    kinds: { ...each(whole), skitter: whole(bake, skitter), piston: whole(bake, piston) },
    shells: each(shell),
    parts: each(part),
  };
}
