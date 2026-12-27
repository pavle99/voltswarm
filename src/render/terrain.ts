/** What stands on the map: the cover, and the reactors with their charge, fuse and off-screen arrow. */
import { Container, Graphics } from "pixi.js";

import { BLAST_RADIUS, FUSE_SECONDS } from "../sim/terrain/fuse.ts";
import { RECOVER_SECONDS } from "../sim/terrain/reactors.ts";
import type { Reactor, Terrain } from "../sim/terrain/terrain-state.ts";
import type { StageId, World } from "../sim/types.ts";
import type { Atlas } from "./art/atlas.ts";
import { BASE } from "./art/metrics.ts";
import { paintCover } from "./cover.ts";
import { bgr, Layer, MAX_CIRCLE_SEGMENTS, WHITE } from "./layer.ts";

/** Each stage's charge: what a reactor glows with. */
export const REACTOR_COLORS: Record<StageId, number> = { grid: 0x4de1ff, rift: 0xd8ff5c, foundry: 0xffc23d };
const BASE_RADIUS = 34;
/** Glow, two circles, the charge arc and the orbiting markers. */
const PARTICLES = 4 + MAX_CIRCLE_SEGMENTS * 3 + 4;
const TAU = Math.PI * 2;

type Visible = (x: number, y: number, margin: number) => boolean;

/** The plate a reactor stands on, which never changes. */
function paintPlate(g: Graphics, r: Reactor, color: number): void {
  const corners = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * TAU;
    return [r.x + Math.cos(a) * BASE_RADIUS, r.y + Math.sin(a) * BASE_RADIUS];
  }).flat();
  g.poly(corners).fill(0x0b1020).stroke({ width: 3, color, alpha: 0.6 });
  g.circle(r.x, r.y, 14).stroke({ width: 4, color, alpha: 0.45 });
}

export class TerrainView {
  /** The parts that don't move, under the gems. */
  readonly solid = new Container();
  /** The reactors' light, in the same place. */
  readonly ground: Layer;
  private readonly graphics = new Graphics();
  private readonly atlas: Atlas;
  private painted: Terrain | null = null;

  constructor(atlas: Atlas) {
    this.atlas = atlas;
    this.ground = new Layer(8 * PARTICLES, atlas.base);
    this.solid.addChild(this.graphics);
  }

  draw(world: World, clock: number, visible: Visible, warnings: Layer): void {
    this.paint(world.terrain, world.loadout.stage);
    const color = bgr(REACTOR_COLORS[world.loadout.stage]);
    for (const r of world.terrain.reactors) {
      // A fuse shows as far as its blast reaches.
      if (!visible(r.x, r.y, r.phase === "fuse" ? BLAST_RADIUS : 80)) continue;
      this.reactor(r, clock, color, warnings);
    }
  }

  /** Each run has a terrain object of its own, so a new one means a new map. */
  private paint(terrain: Terrain, stage: StageId): void {
    if (terrain === this.painted) return;
    this.painted = terrain;
    const g = this.graphics.clear();
    paintCover(g, stage, terrain.cover);
    for (const r of terrain.reactors) paintPlate(g, r, REACTOR_COLORS[stage]);
  }

  private reactor(r: Reactor, clock: number, color: number, warnings: Layer): void {
    if (r.phase === "fuse") this.fuse(r, clock, color, warnings);
    else if (r.phase === "spent") this.spent(r);
    else if (r.phase === "ready") this.ready(r, clock, color);
    else this.charging(r, color);
  }

  /** Burnt out: grey, with a thin ring creeping round as it recovers. */
  private spent(r: Reactor): void {
    this.ground.push(this.atlas.glow, r.x, r.y, 0.5, 0.5, 0, bgr(0x55607a), 0.5);
    this.arc(r, BASE_RADIUS + 8, 1 - r.timer / RECOVER_SECONDS, 3, bgr(0x8a93ad), 0.6);
  }

  private charging(r: Reactor, color: number): void {
    const size = (14 + 30 * r.charge) / 20;
    this.ground.push(this.atlas.glow, r.x, r.y, size, size, 0, color, 0.35 + 0.65 * r.charge);
    this.ground.circle(this.atlas.line, r.x, r.y, BASE_RADIUS + 8, 2, color, 0.18);
    this.arc(r, BASE_RADIUS + 8, r.charge, 6, color, 0.95);
  }

  private ready(r: Reactor, clock: number, color: number): void {
    const { line, glow, pickupRing } = this.atlas;
    const size = 3.3 * (1 + 0.18 * Math.sin(clock * 7));
    this.ground.push(glow, r.x, r.y, size, size, 0, color, 1);
    this.ground.circle(line, r.x, r.y, BASE_RADIUS + 8, 6, color, 1);
    // A ring running outwards: come and touch.
    const out = (clock * 0.9) % 1;
    this.ground.circle(line, r.x, r.y, BASE_RADIUS + 8 + out * 46, 3, color, 1 - out);
    for (let k = 0; k < 3; k++) {
      const a = clock * 2.2 + (k / 3) * TAU;
      const s = 9 / BASE.pickupRing;
      const d = BASE_RADIUS + 8;
      this.ground.push(pickupRing, r.x + Math.cos(a) * d, r.y + Math.sin(a) * d, s, s, -clock, WHITE, 1);
    }
  }

  /** How far the blast will reach, on the layer that warns, filling up as the fuse burns. */
  private fuse(r: Reactor, clock: number, color: number, warnings: Layer): void {
    const { disc, line, glow } = this.atlas;
    const burnt = 1 - r.timer / FUSE_SECONDS;
    const full = BLAST_RADIUS / BASE.disc;
    warnings.push(disc, r.x, r.y, full, full, 0, color, 0.07);
    warnings.push(disc, r.x, r.y, full * burnt, full * burnt, 0, color, 0.1);
    warnings.circle(line, r.x, r.y, BLAST_RADIUS, 5, color, 0.9);
    // Blinks faster and faster.
    const flash = Math.sin(clock * (10 + 30 * burnt)) > 0 ? WHITE : color;
    this.ground.push(glow, r.x, r.y, 2.6, 2.6, 0, flash, 1);
  }

  /** Part of a circle, clockwise from the top. */
  private arc(r: Reactor, radius: number, share: number, width: number, color: number, alpha: number): void {
    const n = Math.ceil(share * MAX_CIRCLE_SEGMENTS);
    let px = r.x;
    let py = r.y - radius;
    for (let i = 1; i <= n; i++) {
      const a = -Math.PI / 2 + Math.min(share, i / MAX_CIRCLE_SEGMENTS) * TAU;
      const x = r.x + Math.cos(a) * radius;
      const y = r.y + Math.sin(a) * radius;
      this.ground.segment(this.atlas.line, px, py, x, y, width, color, alpha);
      px = x;
      py = y;
    }
  }
}
