/** The ship traits: their gauge around the ship, and what they do when they go off. */
import type { EventType } from "../../sim/events.ts";
import type { ShipId } from "../../sim/meta/meta.ts";
import { QUAKE } from "../../sim/traits/tuning.ts";
import type { World } from "../../sim/types.ts";
import { bgr, WHITE } from "../layer.ts";
import { DECOY_COLOR, PLAYER_COLOR, SLAM_COLOR, TAU } from "./palette.ts";
import type { Handler, Scene } from "./scene.ts";

const VEIL_COLOR = bgr(0xb98bff);
const GAUGE_BACK = bgr(0x2a3350);
/** Just outside the ship's dark backing, and open at the bottom where the health bar is. */
const RADIUS = 29;
const FROM = (140 / 360) * TAU;
const SPAN = (260 / 360) * TAU;
const SEGMENTS = 20;

/** The first `share` of an arc around (x, y). */
function arc(
  scene: Scene,
  x: number,
  y: number,
  radius: number,
  share: number,
  width: number,
  color: number,
  alpha: number,
): void {
  const count = Math.ceil(SEGMENTS * share);
  for (let i = 0; i < count; i++) {
    const a = FROM + (SPAN * i) / SEGMENTS;
    const b = FROM + SPAN * Math.min(share, (i + 1) / SEGMENTS);
    const line = scene.atlas.line;
    scene.top.segment(
      line,
      x + Math.cos(a) * radius,
      y + Math.sin(a) * radius,
      x + Math.cos(b) * radius,
      y + Math.sin(b) * radius,
      width,
      color,
      alpha,
    );
  }
}

type Gauge = (scene: Scene, charge: number, x: number, y: number) => void;

/** A veil that is up doubles the line. */
const veilGauge: Gauge = (scene, charge, x, y) => {
  arc(scene, x, y, RADIUS, 1, 2, GAUGE_BACK, 0.7);
  arc(scene, x, y, RADIUS, charge, 3, VEIL_COLOR, 0.95);
  if (charge < 1) return;
  arc(scene, x, y, RADIUS + 6, 1, 2.5, VEIL_COLOR, 0.8);
  arc(scene, x, y, RADIUS + 6, 1, 1, WHITE, 0.7);
};

/** With it, the ground within which a crowd counts, plainer the closer the quake is. */
const quakeGauge: Gauge = (scene, charge, x, y) => {
  arc(scene, x, y, RADIUS, 1, 2, GAUGE_BACK, 0.7);
  arc(scene, x, y, RADIUS, charge, 3, SLAM_COLOR, 0.95);
  // Under all that can hurt.
  if (charge > 0) scene.fx.circle(scene.atlas.line, x, y, QUAKE.reach, 2, SLAM_COLOR, 0.06 + 0.2 * charge);
};

/** Ready, it turns bright with a thin white line over it. */
const afterimageGauge: Gauge = (scene, charge, x, y) => {
  arc(scene, x, y, RADIUS, 1, 2, GAUGE_BACK, 0.7);
  arc(scene, x, y, RADIUS, charge, 3, DECOY_COLOR, charge < 1 ? 0.6 : 0.95);
  if (charge >= 1) arc(scene, x, y, RADIUS, 1, 1, WHITE, 0.8);
};

/** Spark's trait keeps no state to show. */
const GAUGES: Partial<Record<ShipId, Gauge>> = {
  wisp: veilGauge,
  bastion: quakeGauge,
  mirage: afterimageGauge,
};

/** How far the veil, the quake or the next decoy has got. */
export function drawTraitGauge(scene: Scene, world: World, x: number, y: number): void {
  GAUGES[world.loadout.ship]?.(scene, world.trait.charge, x, y);
}

export const TRAIT_EVENTS: Partial<Record<EventType, Handler>> = {
  zap: ({ effects: fx, view }, e) => {
    fx.arc(e.x, e.y, e.x2, e.y2);
    fx.burst(e.x2, e.y2, 9, 300, 0.28, 3.4, PLAYER_COLOR, true);
    fx.pop(e.x2, e.y2, 34, 0.16, PLAYER_COLOR, view.flashed(0.85, 0.3));
  },
  nearMiss: ({ effects: fx }, e) => {
    fx.burst(e.x, e.y, 4, 150, 0.25, 2.6, VEIL_COLOR, true);
  },
  veilUp: ({ effects: fx }, e) => {
    fx.wave(e.x, e.y, 70, RADIUS, 0.35, 4, VEIL_COLOR);
  },
  veil: ({ effects: fx, view }, e) => {
    fx.wave(e.x, e.y, RADIUS, 110, 0.4, 7, VEIL_COLOR);
    fx.wave(e.x, e.y, 10, 70, 0.3, 3, WHITE);
    fx.burst(e.x, e.y, 30, 380, 0.45, 4, VEIL_COLOR, true);
    view.jolt(0.3);
  },
  decoy: ({ effects: fx }, e) => {
    fx.wave(e.x, e.y, 55, 12, 0.3, 4, DECOY_COLOR);
    fx.burst(e.x, e.y, 12, 200, 0.35, 3, DECOY_COLOR, true);
  },
  decoyBurst: ({ effects: fx, view }, e) => {
    fx.wave(e.x, e.y, 15, e.value, 0.35, 10, DECOY_COLOR);
    fx.wave(e.x, e.y, 10, e.value * 0.7, 0.25, 4, WHITE);
    fx.burst(e.x, e.y, 36, 480, 0.45, 4.5, DECOY_COLOR, true);
    fx.pop(e.x, e.y, e.value * 0.7, 0.25, DECOY_COLOR, view.flashed(0.5, 0.15));
    view.jolt(0.3);
  },
  quake: ({ effects: fx, view }, e) => {
    fx.wave(e.x, e.y, 30, e.value, 0.35, 9, SLAM_COLOR);
    fx.burst(e.x, e.y, 24, 420, 0.4, 4, SLAM_COLOR, true);
    fx.pop(e.x, e.y, e.value * 0.7, 0.25, SLAM_COLOR, view.flashed(0.45, 0.15));
    view.jolt(0.3);
  },
};
