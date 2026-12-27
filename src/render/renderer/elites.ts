/**
 * How elites look: a gold ring for the cache they carry, and for their type a colour, a shape, a badge
 * and the warning of what it is about to do.
 */
import { type Affix, HUNT, PULL, SHIELD, WARD } from "../../sim/enemies/affix-info.ts";
import type { Enemy, EnemyKind, World } from "../../sim/types.ts";
import { BASE, SOLID_SIZE } from "../art/metrics.ts";
import { bgr, type Layer, WHITE } from "../layer.ts";
import { drawArrowHead } from "./arrows.ts";
import { AFFIX_HEX, ELITE_COLOR, TAU } from "./palette.ts";
import type { Scene } from "./scene.ts";

const COLORS = Object.fromEntries(Object.entries(AFFIX_HEX).map(([a, hex]) => [a, bgr(hex)])) as Record<Affix, number>;

/** What a shape is drawn with: where, how big, turned how far, and in what. */
interface Stroke {
  layer: Layer;
  line: Scene["atlas"]["line"];
  x: number;
  y: number;
  r: number;
  turn: number;
  width: number;
  color: number;
  alpha: number;
}

/** A closed outline through `points` corners, each at the distance `reach` gives it. */
function outline(s: Stroke, points: number, reach: (i: number) => number): void {
  let px = 0;
  let py = 0;
  for (let i = 0; i <= points; i++) {
    const a = s.turn + (i / points) * TAU;
    const d = s.r * reach(i % points);
    const x = s.x + Math.cos(a) * d;
    const y = s.y + Math.sin(a) * d;
    if (i > 0) s.layer.segment(s.line, px, py, x, y, s.width, s.color, s.alpha);
    px = x;
    py = y;
  }
}

/** Arrowheads around the shape, all pointing at its middle. */
function inwards(s: Stroke, count: number): void {
  for (let i = 0; i < count; i++) {
    const a = s.turn + (i / count) * TAU;
    const tip = { x: s.x + Math.cos(a) * s.r * 0.72, y: s.y + Math.sin(a) * s.r * 0.72 };
    for (const side of [-0.35, 0.35]) {
      const bx = s.x + Math.cos(a + side) * s.r * 1.15;
      const by = s.y + Math.sin(a + side) * s.r * 1.15;
      s.layer.segment(s.line, tip.x, tip.y, bx, by, s.width, s.color, s.alpha);
    }
  }
}

/** Each type's shape, so it reads without its colour too. */
const SHAPES: Record<Affix, (s: Stroke) => void> = {
  shielded: (s) => outline(s, 6, () => 1),
  splitting: (s) => {
    for (let i = 0; i < 3; i++) {
      const a = s.turn + (i / 3) * TAU;
      const x = s.x + Math.cos(a) * s.r * 0.75;
      const y = s.y + Math.sin(a) * s.r * 0.75;
      s.layer.circle(s.line, x, y, s.r * 0.42, s.width, s.color, s.alpha);
    }
  },
  volatile: (s) => outline(s, 16, (i) => (i % 2 ? 0.74 : 1.18)),
  warding: (s) => outline(s, 4, () => 1.12),
  hunter: (s) => outline(s, 3, () => 1.3),
  pulling: (s) => inwards(s, 4),
};

/** Turns slowly, except the hunter's point, which follows the player. */
function turnOf(scene: Scene, world: World, e: Enemy, x: number, y: number): number {
  if (e.affix !== "hunter") return scene.view.spin * 0.8 + e.id;
  if (e.affixStep !== 0) return Math.atan2(e.aimY, e.aimX);
  return Math.atan2(world.player.y - y, world.player.x - x);
}

/** Under the body. Splinters wear a small shape and no gold: they carry no cache. */
export function drawEliteAura(scene: Scene, world: World, e: Enemy, x: number, y: number): void {
  if (e.elite) drawCacheRing(scene, e, x, y);
  if (e.affix) drawType(scene, world, e, e.affix, x, y);
}

const beat = (scene: Scene): number => 0.5 + 0.5 * Math.sin(scene.view.clock * 4);

/** The glow in the type's colour, and the gold that says "cache". */
function drawCacheRing(scene: Scene, e: Enemy, x: number, y: number): void {
  const { atlas, view, enemies } = scene;
  const pulse = beat(scene);
  const glow = (e.radius * 2.8) / BASE.glow;
  const ring = (e.radius * (1.32 + 0.06 * pulse)) / BASE.pickupRing;
  enemies.push(atlas.glow, x, y, glow, glow, 0, colorOf(e), 0.45 + 0.2 * pulse);
  enemies.push(atlas.pickupRing, x, y, ring, ring, view.clock * 1.5, ELITE_COLOR, 1);
}

const colorOf = (e: Enemy): number => (e.affix ? COLORS[e.affix] : ELITE_COLOR);

function drawType(scene: Scene, world: World, e: Enemy, affix: Affix, x: number, y: number): void {
  EXTRAS[affix]?.(scene, e, x, y);
  const { reach, width } = sizeOf(scene, e);
  SHAPES[affix]({
    layer: scene.enemies,
    line: scene.atlas.line,
    x,
    y,
    r: e.radius * reach,
    turn: turnOf(scene, world, e, x, y),
    width,
    color: COLORS[affix],
    alpha: spent(e) ? 0.35 : 0.95,
  });
}

/** An elite's shape stands well clear of it and breathes; a splinter's sits close. */
const sizeOf = (scene: Scene, e: Enemy): { reach: number; width: number } =>
  e.elite ? { reach: 1.65 + 0.07 * beat(scene), width: 3.5 } : { reach: 1.35, width: 2 };

/** A broken shield's shape goes faint. */
const spent = (e: Enemy): boolean => e.affix === "shielded" && e.shield <= 0;

/** The bubble, there for as long as anything is left of the shield. */
function drawShield(scene: Scene, e: Enemy, x: number, y: number): void {
  const left = e.shield / (e.maxHp * SHIELD.share);
  if (left <= 0) return;
  const size = (e.radius * 1.5) / BASE.disc;
  scene.enemies.push(scene.atlas.disc, x, y, size, size, 0, COLORS.shielded, 0.15 + 0.3 * left);
}

function drawWardField(scene: Scene, _e: Enemy, x: number, y: number): void {
  const fill = WARD.radius / BASE.disc;
  scene.enemies.push(scene.atlas.disc, x, y, fill, fill, 0, COLORS.warding, 0.05);
  scene.enemies.circle(scene.atlas.line, x, y, WARD.radius, 2, COLORS.warding, 0.4);
}

/** What a type draws besides its shape. */
const EXTRAS: Partial<Record<Affix, typeof drawShield>> = { shielded: drawShield, warding: drawWardField };

/** A warded enemy is washed out, so it is plain that hits are not going in. */
export const WARDED_TINT = bgr(0x9aa6c8);

/** How far through its warning the current step is. */
const through = (e: Enemy, seconds: number): number => Math.min(1, Math.max(0, 1 - e.affixT / seconds));

/** The lane a hunter is about to run, or is running. */
function drawCharge(scene: Scene, e: Enemy, x: number, y: number): void {
  const { line } = scene.atlas;
  const { filled, left, fill } = laneOf(e);
  const length = HUNT.speed * left + e.radius;
  const ex = x + e.aimX * length;
  const ey = y + e.aimY * length;
  const color = COLORS.hunter;
  for (const side of [-1, 1]) {
    const ox = -e.aimY * e.radius * side;
    const oy = e.aimX * e.radius * side;
    scene.warnings.segment(line, x + ox, y + oy, ex + ox, ey + oy, 4.5, color, 0.7 + 0.3 * filled);
  }
  // Fills out from the elite; when it arrives at the far end, it goes.
  const fx = x + e.aimX * length * filled;
  const fy = y + e.aimY * length * filled;
  scene.warnings.segment(line, x, y, fx, fy, e.radius * 1.6, color, fill);
}

/** How much of the lane is filled, the seconds of running it still covers, and how solid the fill is. */
function laneOf(e: Enemy): { filled: number; left: number; fill: number } {
  if (e.affixStep === 2) return { filled: 1, left: e.affixT, fill: 0.2 };
  return { filled: through(e, HUNT.windup), left: HUNT.charge, fill: 0.38 };
}

/** Rings closing in on it: faint while it warns, bright while it drags. */
function drawPulse(scene: Scene, e: Enemy, x: number, y: number): void {
  const t = e.affixStep === 2 ? 1 : through(e, PULL.windup);
  scene.warnings.circle(scene.atlas.line, x, y, PULL.radius, 4, COLORS.pulling, 0.45 + 0.5 * t);
  for (let i = 0; i < 2; i++) drawPullRing(scene, e, x, y, pullRing(scene, e, i, t));
}

/** Where a ring is: closing with the warning, then racing in while it drags. */
function pullRing(scene: Scene, e: Enemy, i: number, t: number): { k: number; width: number } {
  if (e.affixStep === 2) return { k: (scene.view.spin * 2.5 + i / 2) % 1, width: 7 };
  return { k: Math.min(1, t + i * 0.12), width: 4 };
}

/** One ring, `k` of the way in from the pull's reach. */
function drawPullRing(scene: Scene, e: Enemy, x: number, y: number, { k, width }: { k: number; width: number }): void {
  const radius = e.radius + (PULL.radius - e.radius) * (1 - k);
  scene.warnings.circle(scene.atlas.line, x, y, radius, width, COLORS.pulling, Math.max(0.5, k));
}

const WARNINGS: Partial<Record<Affix, typeof drawCharge>> = { hunter: drawCharge, pulling: drawPulse };

/** Drawn whether or not the elite is on screen: its attack can reach into view. */
export function drawAffixWarning(scene: Scene, e: Enemy, x: number, y: number): void {
  if (e.affix && e.affixStep !== 0) WARNINGS[e.affix]?.(scene, e, x, y);
}

/** Where volatile elites fell: the reach of each blast, filling until it goes off. */
export function drawEliteBlasts(scene: Scene, world: World): void {
  const color = COLORS.volatile;
  for (const blast of world.eliteBlasts) {
    const t = 1 - blast.t / blast.full;
    const fill = (blast.radius * t) / BASE.disc;
    const pulse = scene.view.flashed(0.5 + 0.5 * Math.sin(blast.t * 24), 1);
    scene.warnings.push(scene.atlas.disc, blast.x, blast.y, fill, fill, 0, color, 0.28);
    scene.warnings.circle(scene.atlas.line, blast.x, blast.y, blast.radius, 4, color, 0.55 + 0.4 * t * pulse);
  }
}

/** The type's shape again, small, at the left end of the health bar; a shield gets a strip above it. */
export function drawBadge(scene: Scene, e: Enemy, x: number, y: number, width: number): void {
  if (!e.affix) return;
  const { solid, line } = scene.atlas;
  if (e.affix === "shielded" && e.shield > 0) {
    const fill = (width * e.shield) / (e.maxHp * SHIELD.share);
    scene.bars.push(solid, x - (width - fill) / 2, y - 6, fill / SOLID_SIZE, 4 / SOLID_SIZE, 0, COLORS.shielded, 1);
  }
  const bx = x - width / 2 - 12;
  SHAPES[e.affix]({
    layer: scene.bars,
    line,
    x: bx,
    y,
    r: 7,
    turn: -Math.PI / 2,
    width: 2,
    color: COLORS[e.affix],
    alpha: 1,
  });
}

/** An arrow at the screen's edge: gold ring for the cache, shape and pointer in the type's colour. */
export function markEliteOffscreen(scene: Scene, e: Enemy, x: number, y: number): void {
  const { atlas, view, arrows } = scene;
  if (!e.elite || view.visible(x, y, e.radius)) return;
  const { ax, ay } = view.edgePoint(x, y);
  const ring = 15 / BASE.pickupRing;
  const icon = 9 / BASE.enemy;
  arrows.push(atlas.pickupRing, ax, ay, ring, ring, view.clock * 2, ELITE_COLOR, 1);
  if (e.affix) drawOffscreenShape(scene, e.affix, ax, ay);
  arrows.push(atlas[e.kind as Exclude<EnemyKind, "boss">].normal, ax, ay, icon, icon, 0, WHITE, 1);
  drawArrowHead(scene, ax, ay, x, y, 31, 15 / BASE.arrow, colorOf(e), 1);
}

function drawOffscreenShape(scene: Scene, affix: Affix, x: number, y: number): void {
  const { atlas, arrows } = scene;
  SHAPES[affix]({
    layer: arrows,
    line: atlas.line,
    x,
    y,
    r: 19,
    turn: -Math.PI / 2,
    width: 3,
    color: COLORS[affix],
    alpha: 1,
  });
}
