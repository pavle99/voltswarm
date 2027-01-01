/** The boss and the warnings of its attacks. */
import { INTRO_SECONDS } from "../../feel.ts";
import { type BossKind, isBoss } from "../../sim/bosses/fight.ts";
import {
  CLEAVE_HALF_WIDTH,
  CLEAVE_LENGTH,
  cleaveSpokes,
  COLLAPSE_RADIUS,
  collapseProgress,
} from "../../sim/bosses/sunderer.ts";
import type { Boss, Enemy, EnemyPhase, World } from "../../sim/types.ts";
import { BASE, SOLID_SIZE } from "../art/metrics.ts";
import { WHITE } from "../layer.ts";
import { drawArrowHead } from "./arrows.ts";
import { RIFT_COLOR, SHIELD_COLOR, TAU, WARN_COLOR, WARN_HOT } from "./palette.ts";
import type { Scene } from "./scene.ts";
import { drawArms, drawBoard } from "./turbine.ts";

const LANE_LENGTH = 700;
const NOVA_REACH = 220;

/** How far through its current phase an enemy is, 0 to 1. */
export function progress(e: Enemy): number {
  if (e.phaseDur <= 0) return 1;
  return Math.min(1, Math.max(0, 1 - e.phaseT / e.phaseDur));
}

export type Telegraph = (scene: Scene, e: Enemy, x: number, y: number, t: number) => void;

const cleave: Telegraph = (scene, e, x, y, t) => {
  const spokes = cleaveSpokes(e);
  const base = Math.atan2(e.dirY, e.dirX);
  for (let i = 0; i < spokes; i++) {
    const a = base + (i / spokes) * TAU;
    drawLane(scene, x, y, Math.cos(a), Math.sin(a), CLEAVE_HALF_WIDTH, t, CLEAVE_LENGTH);
  }
};

const ringOfShots: Telegraph = (scene, e, x, y, t) => {
  const { atlas, warnings } = scene;
  const reach = e.radius + NOVA_REACH;
  const radius = e.radius + NOVA_REACH * t;
  const scale = radius / BASE.disc;
  warnings.push(atlas.disc, x, y, scale, scale, 0, WARN_COLOR, 0.12 + 0.14 * t);
  warnings.circle(atlas.line, x, y, reach, 2, WARN_COLOR, 0.45);
  warnings.circle(atlas.line, x, y, radius, 4, WARN_HOT, 0.95);
};

type BossTelegraph = (scene: Scene, e: Enemy, x: number, y: number, t: number, world: World) => void;

const TELEGRAPHS: Partial<Record<EnemyPhase, BossTelegraph>> = {
  cleaveWindup: cleave,
  cleaveEcho: cleave,
  collapse: ({ atlas, warnings }, e) => {
    const filled = collapseProgress(e);
    const radius = (COLLAPSE_RADIUS * filled) / BASE.disc;
    warnings.push(atlas.disc, e.dirX, e.dirY, radius, radius, 0, RIFT_COLOR, 0.2);
    warnings.circle(atlas.line, e.dirX, e.dirY, COLLAPSE_RADIUS, 3, RIFT_COLOR, 0.6 + 0.35 * filled);
  },
  chargeWindup: (scene, e, x, y, t) => {
    drawLane(scene, x, y, e.dirX, e.dirY, e.radius, t);
  },
  armsWindup: drawArms,
  arms: drawArms,
  board: drawBoard,
  novaWindup: ringOfShots,
  broodWindup: ringOfShots,
  spiralWindup: ringOfShots,
};

/** Atlas names of each boss's body and core. */
const SHAPES = {
  core: { hull: "boss", core: "bossCore" },
  matriarch: { hull: "matriarch", core: "matriarchCore" },
  sunderer: { hull: "sunderer", core: "sundererCore" },
  turbine: { hull: "turbine", core: "turbineCore" },
} as const satisfies Record<BossKind, unknown>;

/** With two about, where the one out of sight is: the player can't keep both on screen. */
function markOffscreen(scene: Scene, e: Boss, x: number, y: number): void {
  const { atlas, view, arrows } = scene;
  if (!e.fight.paired || view.visible(x, y, e.radius)) return;
  const { ax, ay } = view.edgePoint(x, y);
  const ring = 24 / BASE.pickupRing;
  const icon = 15 / BASE.boss;
  arrows.push(atlas.pickupRing, ax, ay, ring, ring, -view.clock * 2, WARN_COLOR, 1);
  arrows.push(atlas[SHAPES[e.fight.kind].hull].normal, ax, ay, icon, icon, 0, WHITE, 1);
  drawArrowHead(scene, ax, ay, x, y, 37, 20 / BASE.arrow, WARN_COLOR, 1);
}

/** Stasis does not stop the boss, so it keeps its colours and keeps turning. */
export function drawBoss(scene: Scene, world: World, e: Enemy, x: number, y: number): void {
  if (!isBoss(e)) return;
  markOffscreen(scene, e, x, y);
  const t = progress(e);
  TELEGRAPHS[e.phase]?.(scene, e, x, y, t, world);
  if (!scene.view.visible(x, y, e.radius * 2)) return;
  drawShield(scene, e, x, y);
  drawHull(scene, world, e, x, y, t);
}

function drawShield(scene: Scene, e: Boss, x: number, y: number): void {
  if (e.fight.guard.shield <= 0) return;
  const { atlas, warnings } = scene;
  const radius = e.radius * 1.25;
  const scale = radius / BASE.disc;
  warnings.push(atlas.disc, x, y, scale, scale, 0, SHIELD_COLOR, 0.18);
  warnings.circle(atlas.line, x, y, radius, 5, SHIELD_COLOR, 0.9);
}

function drawHull(scene: Scene, world: World, e: Boss, x: number, y: number, t: number): void {
  const { atlas, view, armour } = scene;
  const shape = SHAPES[e.fight.kind];
  const set = atlas[shape.hull];
  const time = view.lastTime;
  // Arrives oversized and settles: never drawn smaller than its hitbox.
  const arriving = Math.max(0, (view.intro - INTRO_SECONDS * 0.6) / (INTRO_SECONDS * 0.4));
  const scale = (e.radius / BASE.boss) * (1 + 0.7 * arriving * arriving);
  const rotation = time * 0.5;
  scene.boss.push(set.normal, x, y, scale, scale, rotation, WHITE, 1);
  armour.drawCore(scene.boss, atlas, atlas[shape.core], e, x, y, scale, time, view.clock, view.flashEnabled);
  drawHitFlash(scene, e, x, y, scale, rotation);
  armour.draw(world, e, x, y, scale, time, t, view.flashEnabled);
}

/** A flash on every hit would strobe something this big, so it is blended over the normal shape. */
function drawHitFlash(scene: Scene, e: Boss, x: number, y: number, scale: number, rotation: number): void {
  if (e.flash <= 0) return;
  const set = scene.atlas[SHAPES[e.fight.kind].hull];
  const texture = scene.view.flashEnabled ? set.flash : set.soft;
  scene.boss.push(texture, x, y, scale, scale, rotation, WHITE, scene.view.flashed(0.45, 0.25));
}

/** Dash warning: a lane along (dx, dy) that fills up as the windup runs out. */
function drawLane(
  scene: Scene,
  x: number,
  y: number,
  dx: number,
  dy: number,
  half: number,
  t: number,
  length = LANE_LENGTH,
): void {
  const { solid, line } = scene.atlas;
  const layer = scene.warnings;
  const angle = Math.atan2(dy, dx);
  const width = (half * 2) / SOLID_SIZE;
  const filled = length * t;
  layer.push(solid, x + (dx * length) / 2, y + (dy * length) / 2, length / SOLID_SIZE, width, angle, WARN_COLOR, 0.14);
  layer.push(solid, x + (dx * filled) / 2, y + (dy * filled) / 2, filled / SOLID_SIZE, width, angle, WARN_COLOR, 0.28);
  const ox = -dy * half;
  const oy = dx * half;
  const ex = x + dx * length;
  const ey = y + dy * length;
  layer.segment(line, x + ox, y + oy, ex + ox, ey + oy, 3, WARN_COLOR, 0.95);
  layer.segment(line, x - ox, y - oy, ex - ox, ey - oy, 3, WARN_COLOR, 0.95);
  layer.segment(line, ex + ox, ey + oy, ex - ox, ey - oy, 3, WARN_COLOR, 0.95);
  const fx = x + dx * filled;
  const fy = y + dy * filled;
  layer.segment(line, fx + ox, fy + oy, fx - ox, fy - oy, 4, WARN_HOT, 1);
}
