import type { Bake, EnemyTextures } from "./bake.ts";
import { dot, dotRing, glowShape, polygon, regular, type Ctx } from "./draw.ts";
import { BASE } from "./metrics.ts";

const TAU = Math.PI * 2;
const VANES = 9;
const STEP = TAU / VANES;

function curve(c: Ctx, r: number, points: readonly number[]): void {
  const at = (i: number): [number, number] => [
    Math.cos(points[i + 1]) * points[i] * r,
    Math.sin(points[i + 1]) * points[i] * r,
  ];
  c.lineTo(...at(0));
  c.quadraticCurveTo(...at(2), ...at(4));
}

/** An impeller: every vane sweeps back to a tip on the hitbox. */
function impeller(c: Ctx, r: number): void {
  c.beginPath();
  for (let i = 0; i < VANES; i++) {
    const a = i * STEP;
    // Trailing edge out to the tip, then the long back of the vane down to the next.
    curve(c, r, [0.6, a, 0.8, a - 0.02, 1, a - 0.26]);
    curve(c, r, [1, a - 0.26, 1, a + 0.24, 0.6, a + STEP]);
  }
  c.closePath();
}

/** Curved spokes, `points` as for curve(). */
function spokes(c: Ctx, count: number, r: number, points: readonly number[]): void {
  for (let i = 0; i < count; i++) {
    c.save();
    c.rotate((i / count) * TAU);
    c.beginPath();
    curve(c, r, points);
    c.stroke();
    c.restore();
  }
}

function ring(c: Ctx, r: number, width: number, color: string): void {
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}

interface Metal {
  edge: string;
  iron: string;
  /** Iron towards the rim. */
  rim: string;
  /** Ribs and grooves. */
  groove: string;
}

function drawHull(c: Ctx, { edge, iron, rim, groove }: Metal): void {
  const r = BASE.boss;
  const fill = c.createRadialGradient(0, 0, r * 0.4, 0, 0, r);
  fill.addColorStop(0, iron);
  fill.addColorStop(1, rim);
  impeller(c, r);
  c.fillStyle = fill;
  c.fill();
  c.lineJoin = c.lineCap = "round";
  c.lineWidth = 7;
  c.strokeStyle = edge;
  c.shadowColor = edge;
  c.shadowBlur = 18;
  c.stroke();
  c.shadowBlur = 0;
  c.lineWidth = 5;
  c.strokeStyle = groove;
  spokes(c, VANES, r, [0.62, 0.2, 0.8, 0.2, 0.9, 0]);
  spokes(c, VANES, r, [0.62, 0.42, 0.74, 0.42, 0.82, 0.24]);
  // The bearing.
  ring(c, r * 0.53, 16, groove);
  ring(c, r * 0.59, 5, edge);
  ring(c, r * 0.46, 4, edge);
  dotRing(c, VANES, r, 0.525, 4, edge);
}

/** The Foundry boss: an iron rotor with copper edges round a live core. */
export function bakeTurbine(bake: Bake) {
  const hull = (metal: Metal) => bake(336, 336, (c) => drawHull(c, metal));
  const turbine: EnemyTextures = {
    normal: hull({ edge: "#e08a4a", iron: "#1a0e09", rim: "#4a2a1a", groove: "#5f3520" }),
    flash: hull({ edge: "#ffffff", iron: "#ffe9d6", rim: "#ffe9d6", groove: "#ffffff" }),
    soft: hull({ edge: "#ffd9bd", iron: "#1a0e09", rim: "#4a2a1a", groove: "#ffd9bd" }),
    ice: hull({ edge: "#8fdcff", iron: "#0d2c4a", rim: "#0d2c4a", groove: "#d6f6ff" }),
  };
  const turbineCore = bake(160, 160, (c) => {
    const size = BASE.boss * 0.4;
    glowShape(c, (g, r) => polygon(g, regular(20, 0.9), r), size, "#b58cff", "#1d0f38", 5);
    c.strokeStyle = "#d9c4ff";
    c.lineCap = "round";
    c.lineWidth = 5;
    spokes(c, 5, size, [0.3, 0, 0.6, 0, 0.8, 0.9]);
    c.shadowColor = "#b58cff";
    c.shadowBlur = 14;
    dot(c, size * 0.36, "#b58cff");
    dot(c, size * 0.24, "#ffffff");
  });
  return { turbine, turbineCore };
}
