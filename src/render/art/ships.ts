/**
 * What each ship looks like: its hull and its engine trail. Plain data, drawn by atlas.ts and
 * renderer.ts. Every hull points along +x and is measured in multiples of BASE.player.
 */
import type { ShipId } from "../../sim/meta/meta.ts";

/** How much larger than the player's radius the hull is drawn. The hit circle is baked to match. */
export const SHIP_SCALE = 1.15;

export interface Hull {
  /** x, y pairs. */
  outline: readonly number[];
  rim: string;
  fill: string;
  /** Solid shapes inside the hull. */
  details: readonly { points: readonly number[]; color: string }[];
}

export const HULLS: Record<ShipId, Hull> = {
  // The all-rounder: a swept arrowhead.
  spark: {
    outline: [1.25, 0, 0.1, 0.42, -0.75, 0.92, -0.45, 0.28, -0.75, 0, -0.45, -0.28, -0.75, -0.92, 0.1, -0.42],
    rim: "#35e6ff",
    fill: "#0b5066",
    details: [{ points: [0.75, 0, -0.1, 0.2, -0.3, 0, -0.1, -0.2], color: "#ffffff" }],
  },
  // The blinker: a thin needle between two long, forward-curving blades.
  wisp: {
    outline: [
      1.4, 0, 0.2, 0.2, -0.15, 0.55, 0.5, 0.82, -0.55, 1.02, -1.15, 0.62, -0.6, 0.42, -0.5, 0.14, -1.2, 0, -0.5, -0.14,
      -0.6, -0.42, -1.15, -0.62, -0.55, -1.02, 0.5, -0.82, -0.15, -0.55, 0.2, -0.2,
    ],
    rim: "#7ff6ff",
    fill: "#2a2266",
    details: [
      { points: [0.55, 0, 0.05, 0.15, -0.45, 0, 0.05, -0.15], color: "#e2d0ff" },
      { points: [-0.35, 0.72, -0.75, 0.72, -0.55, 0.56], color: "#b98bff" },
      { points: [-0.35, -0.72, -0.75, -0.72, -0.55, -0.56], color: "#b98bff" },
    ],
  },
  // The tough one: a blunt, wide, armoured block with two prongs.
  bastion: {
    outline: [
      1.15, 0.3, 1.15, 0.62, 0.5, 0.62, 0.3, 1.05, -0.65, 1.05, -1.05, 0.66, -0.8, 0.3, -0.8, -0.3, -1.05, -0.66, -0.65,
      -1.05, 0.3, -1.05, 0.5, -0.62, 1.15, -0.62, 1.15, -0.3, 0.7, 0,
    ],
    rim: "#35e6ff",
    fill: "#0d3d5c",
    details: [
      { points: [0.45, 0, 0.1, 0.34, -0.35, 0.34, -0.35, -0.34, 0.1, -0.34], color: "#ffffff" },
      { points: [0.15, 0.62, 0.15, 0.82, -0.6, 0.82, -0.6, 0.62], color: "#ffb13d" },
      { points: [0.15, -0.62, 0.15, -0.82, -0.6, -0.82, -0.6, -0.62], color: "#ffb13d" },
    ],
  },
  // The decoy ship: two prongs ahead of a notched body, as if it were seen double.
  mirage: {
    outline: [
      0.4, 0, 1.3, 0.34, 0.45, 0.5, 0.25, 0.98, -0.65, 0.9, -1.15, 0.36, -0.6, 0, -1.15, -0.36, -0.65, -0.9, 0.25,
      -0.98, 0.45, -0.5, 1.3, -0.34,
    ],
    rim: "#6dffc4",
    fill: "#0c4a3c",
    details: [
      { points: [0.2, 0, -0.15, 0.3, -0.5, 0, -0.15, -0.3], color: "#ffffff" },
      { points: [0.05, 0.5, -0.2, 0.7, -0.45, 0.5, -0.2, 0.34], color: "#6dffc4" },
      { points: [0.05, -0.5, -0.2, -0.7, -0.45, -0.5, -0.2, -0.34], color: "#6dffc4" },
    ],
  },
};

export interface Trail {
  /** 0xRRGGBB. */
  color: number;
  alpha: number;
  /** Recent positions drawn; at most the renderer's TRAIL_POINTS. */
  points: number;
  /** One ribbon per entry: its sideways offset and its width at the engine, in world units. */
  strands: readonly { offset: number; width: number }[];
  /** World units the ribbons sway in and out. */
  weave: number;
  /** How far behind the centre the trail starts, in player radii. */
  back: number;
}

export const TRAILS: Record<ShipId, Trail> = {
  spark: { color: 0x2fb8ff, alpha: 0.6, points: 18, strands: [{ offset: 0, width: 9 }], weave: 0, back: 0.8 },
  wisp: {
    color: 0xa77bff,
    alpha: 0.65,
    points: 18,
    strands: [
      { offset: -9, width: 3.5 },
      { offset: 9, width: 3.5 },
    ],
    weave: 4,
    back: 1,
  },
  bastion: {
    color: 0x4f8dff,
    alpha: 0.65,
    points: 10,
    strands: [
      { offset: -10, width: 8 },
      { offset: 10, width: 8 },
    ],
    weave: 0,
    back: 0.9,
  },
  mirage: {
    color: 0x3fe8a8,
    alpha: 0.6,
    points: 14,
    strands: [
      { offset: -8, width: 5 },
      { offset: 8, width: 5 },
    ],
    weave: 2,
    back: 0.9,
  },
};
