/** Hands the terrain view what it needs, and draws the reactors' events. */
import type { EventType } from "../../sim/events.ts";
import type { World } from "../../sim/types.ts";
import { BASE } from "../art/metrics.ts";
import { bgr, WHITE } from "../layer.ts";
import { REACTOR_COLORS, type TerrainView } from "../terrain.ts";
import { drawArrowHead } from "./arrows.ts";
import type { Handler, Scene } from "./scene.ts";

export function drawTerrain(scene: Scene, world: World, terrain: TerrainView): void {
  const { view } = scene;
  terrain.draw(world, view.clock, (x, y, margin) => view.visible(x, y, margin), scene.warnings);
  for (const r of world.terrain.reactors) {
    // Only a ready one asks to be walked to, and quietly.
    if (r.phase === "ready" && !view.visible(r.x, r.y, 0)) markReactor(scene, r.x, r.y, colorOf(world));
  }
}

/** The arrow at the edge of the screen: smaller and dimmer than a map event's. */
function markReactor(scene: Scene, x: number, y: number, color: number): void {
  const { ax, ay } = scene.view.edgePoint(x, y);
  const ring = 14 / BASE.pickupRing;
  const core = 12 / BASE.glow;
  scene.arrows.push(scene.atlas.pickupRing, ax, ay, ring, ring, 0, color, 0.8);
  scene.arrows.push(scene.atlas.glow, ax, ay, core, core, 0, color, 0.8);
  drawArrowHead(scene, ax, ay, x, y, 25, 12 / BASE.arrow, color, 0.8);
}

const colorOf = (world: World): number => bgr(REACTOR_COLORS[world.loadout.stage]);

export const TERRAIN_EVENTS: Partial<Record<EventType, Handler>> = {
  reactorReady: ({ effects: fx }, e, world) => {
    fx.wave(e.x, e.y, 20, 130, 0.6, 7, colorOf(world));
  },
  reactorArm: ({ effects: fx }, e, world) => {
    fx.wave(e.x, e.y, e.value, 40, 0.35, 6, colorOf(world));
  },
  reactorBlast: ({ effects: fx, view }, e, world) => {
    const color = colorOf(world);
    fx.wave(e.x, e.y, 30, e.value, 0.4, 18, color);
    fx.wave(e.x, e.y, 20, e.value * 0.8, 0.6, 8, WHITE);
    fx.burst(e.x, e.y, 110, 800, 0.7, 6, color, true);
    fx.pop(e.x, e.y, e.value, 0.35, color, view.flashed(0.75, 0.25));
    view.jolt(0.6);
  },
};
