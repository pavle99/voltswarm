import { bakeEnemy, bakePart, type Bake, type EnemyTextures } from "./bake.ts";
import { dot, fillPoly, polygon, regular, strokePath, type Ctx, type Path } from "./draw.ts";
import { BASE } from "./metrics.ts";

export type FoundryKind = "dynamo" | "pylon" | "stoker";

interface Drawing {
  path: Path;
  color: string;
  dark: string;
  still: (ctx: Ctx, color: string) => void;
  moving: (ctx: Ctx, color: string) => void;
}

const R = BASE.enemy;

/** A drum with six broad teeth, one for each shot it can let go. */
function cog(): number[] {
  const points: number[] = [];
  for (let i = 0; i < 6; i++)
    for (const [turn, out] of [
      [-0.32, 0.86],
      [-0.23, 1.22],
      [0.23, 1.22],
      [0.32, 0.86],
    ] as const) {
      const a = (i / 6) * Math.PI * 2 + turn;
      points.push(Math.cos(a) * out, Math.sin(a) * out);
    }
  return points;
}

const COG = cog();
const ARMATURE = [
  -0.52, -0.3, -0.3, -0.42, -0.26, -0.15, 0.26, -0.15, 0.3, -0.42, 0.52, -0.3, 0.52, 0.3, 0.3, 0.42, 0.26, 0.15, -0.26,
  0.15, -0.3, 0.42, -0.52, 0.3,
];

const dynamo: Drawing = {
  path: (c, r) => polygon(c, COG, r),
  color: "#9fb4d8",
  dark: "#161d2b",
  still: (c, color) => strokePath(c, regular(28), R * 0.66, color, 2.5),
  // A bar with a broad shoe at each end, so its turning shows.
  moving: (c, color) => {
    fillPoly(c, ARMATURE, R, color);
    c.beginPath();
    c.arc(0, 0, R * 0.12, 0, Math.PI * 2);
    c.fillStyle = "#161d2b";
    c.fill();
  },
};

/** An insulator standing upright: two horns on three skirts, each wider than the one above. */
const MAST = [
  -0.68, -1.5, -0.44, -1.5, 0, -1.02, 0.44, -1.5, 0.68, -1.5, 0.24, -0.84, 0.72, -0.62, 0.72, -0.42, 0.28, -0.3, 0.28,
  -0.18, 0.9, 0.08, 0.9, 0.3, 0.34, 0.42, 0.34, 0.54, 1.08, 0.82, 1.08, 1.1, -1.08, 1.1, -1.08, 0.82, -0.34, 0.54,
  -0.34, 0.42, -0.9, 0.3, -0.9, 0.08, -0.28, -0.18, -0.28, -0.3, -0.72, -0.42, -0.72, -0.62, -0.24, -0.84,
];

const pylon: Drawing = {
  path: (c, r) => polygon(c, MAST, r),
  color: "#b07bff",
  dark: "#1d0f36",
  still: () => {},
  // The electrode its wire starts from, in the very middle.
  moving: (c, color) => {
    fillPoly(c, regular(4, 0.45), R * 0.44, color);
    dot(c, R * 0.13, "#ffffff");
  },
};

/** A furnace seen from above: a wide mouth along +x and two exhausts at the back. */
const FURNACE = [
  1.12, 0.72, 0.8, 1, -0.55, 1, -0.7, 0.8, -1.2, 0.8, -1.2, 0.36, -0.82, 0.36, -0.82, -0.36, -1.2, -0.36, -1.2, -0.8,
  -0.7, -0.8, -0.55, -1, 0.8, -1, 1.12, -0.72, 0.5, -0.5, 0.5, 0.5,
];

const stoker: Drawing = {
  path: (c, r) => polygon(c, FURNACE, r),
  color: "#ff4fd8",
  dark: "#33072a",
  // The grate.
  still: (c, color) => {
    c.beginPath();
    for (const x of [-0.5, -0.2]) {
      c.moveTo(x * R, -0.55 * R);
      c.lineTo(x * R, 0.55 * R);
    }
    c.lineWidth = 3.5;
    c.strokeStyle = color;
    c.stroke();
  },
  moving: (c, color) => {
    fillPoly(c, [0.12, 0.36, 0.7, 0.4, 0.62, 0.2, 1.08, 0, 0.62, -0.2, 0.7, -0.4, 0.12, -0.36], R, color);
    fillPoly(c, [0.2, 0.18, 0.72, 0, 0.2, -0.18], R, "#ffe3c2");
  },
};

/** The Foundry's enemies: whole, without their moving part, and that part alone. */
export function bakeFoundry(bake: Bake) {
  const each = (make: (drawing: Drawing) => EnemyTextures): Record<FoundryKind, EnemyTextures> => ({
    dynamo: make(dynamo),
    pylon: make(pylon),
    stoker: make(stoker),
  });
  return {
    kinds: each(({ path, color, dark, still, moving }) =>
      bakeEnemy(bake, 112, R, path, color, dark, (c, inner) => {
        still(c, inner);
        moving(c, inner);
      }),
    ),
    shells: each(({ path, color, dark, still }) => bakeEnemy(bake, 112, R, path, color, dark, still)),
    parts: each(({ color, dark, moving }) => bakePart(bake, color, dark, moving)),
  };
}
