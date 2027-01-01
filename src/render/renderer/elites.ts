/**
 * How elites look: a gold ring for the cache they carry, and for each of their types a colour, a shape,
 * a badge and the warning of what it is about to do. White brackets say it can't be destroyed yet.
 */
import { sendable } from "../../sim/enemies/affix-attacks.ts";
import { type Affix, attacking, HUNT, LOCK, PULL, RAM, RUSH, SHIELD, WARD } from "../../sim/enemies/affix-info.ts";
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
function turnOf(scene: Scene, world: World, e: Enemy, affix: Affix, x: number, y: number): number {
  if (affix !== "hunter") return scene.view.spin * 0.8 + e.id;
  if (e.affixStep !== 0 && attacking(e) === "hunter") return Math.atan2(e.aimY, e.aimX);
  return Math.atan2(world.player.y - y, world.player.x - x);
}

/** Under the body. Splinters wear a small shape and no gold: they carry no cache. */
export function drawEliteAura(scene: Scene, world: World, e: Enemy, x: number, y: number): void {
  if (e.elite) drawCacheRing(scene, e, x, y);
  drawTypes(scene, world, e, x, y);
  if (e.lock > 0) drawLock(scene, e, x, y);
}

/** Where the lock holds the health, with a hair to spare for rounding. */
const atFloor = (e: Enemy): boolean => e.hp <= e.maxHp * LOCK.floor + 1e-6;

/** A hit that has just landed on a locked elite with nothing left to take. */
const turnedAway = (scene: Scene, e: Enemy): boolean => atFloor(e) && e.flash > scene.view.still;

/**
 * Square brackets around a locked elite, upright so no type's turning shape looks like them. Once its
 * health is at the floor, hits light a white bubble instead of getting through.
 */
function drawLock(scene: Scene, e: Enemy, x: number, y: number): void {
  const half = e.radius * 1.25;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) drawBracket(scene, x + sx * half, y + sy * half, sx, sy, half);
  if (turnedAway(scene, e)) drawBubble(scene, e, x, y);
}

/** One corner: its two arms run back towards the elite's sides. */
function drawBracket(scene: Scene, x: number, y: number, sx: number, sy: number, half: number): void {
  const { line } = scene.atlas;
  const arm = half * 0.55;
  scene.warnings.segment(line, x, y, x - sx * arm, y, 4, WHITE, 0.95);
  scene.warnings.segment(line, x, y, x, y - sy * arm, 4, WHITE, 0.95);
}

function drawBubble(scene: Scene, e: Enemy, x: number, y: number): void {
  const { atlas, view, warnings } = scene;
  const size = (e.radius * 1.3) / BASE.disc;
  warnings.push(atlas.disc, x, y, size, size, 0, WHITE, view.flashed(0.35, 0.18));
  warnings.circle(atlas.line, x, y, e.radius * 1.3, 3, WHITE, 0.9);
}

/** The part of a locked elite's health bar that can't be taken yet, in white. */
export function drawLockedHealth(scene: Scene, e: Enemy, x: number, y: number, width: number): void {
  if (e.lock <= 0) return;
  const fill = width * Math.min(LOCK.floor, e.hp / e.maxHp);
  const { solid } = scene.atlas;
  scene.bars.push(solid, x - (width - fill) / 2, y, fill / SOLID_SIZE, 4 / SOLID_SIZE, 0, WHITE, 1);
  scene.bars.push(solid, x - width / 2 + width * LOCK.floor, y, 2 / SOLID_SIZE, 11 / SOLID_SIZE, 0, WHITE, 1);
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

function drawTypes(scene: Scene, world: World, e: Enemy, x: number, y: number): void {
  if (e.affix) drawType(scene, world, e, e.affix, x, y);
  if (e.affix2) drawSecondType(scene, world, e, e.affix2, x, y);
}

function drawType(scene: Scene, world: World, e: Enemy, affix: Affix, x: number, y: number): void {
  EXTRAS[affix]?.(scene, e, x, y);
  const { reach, width } = sizeOf(scene, e);
  SHAPES[affix]({
    layer: scene.enemies,
    line: scene.atlas.line,
    x,
    y,
    r: e.radius * reach,
    turn: turnOf(scene, world, e, affix, x, y),
    width,
    color: COLORS[affix],
    alpha: fade(e, affix),
  });
}

/**
 * The second type of two: small copies of its shape circling outside the first one's, so the two never
 * cross.
 */
const SATELLITES = { count: 3, orbit: 2.25, size: 0.45, speed: 0.7 };

function drawSecondType(scene: Scene, world: World, e: Enemy, affix: Affix, x: number, y: number): void {
  EXTRAS[affix]?.(scene, e, x, y);
  for (let i = 0; i < SATELLITES.count; i++) {
    const a = scene.view.spin * SATELLITES.speed + (i / SATELLITES.count) * TAU;
    const sx = x + Math.cos(a) * e.radius * SATELLITES.orbit;
    const sy = y + Math.sin(a) * e.radius * SATELLITES.orbit;
    SHAPES[affix]({
      layer: scene.enemies,
      line: scene.atlas.line,
      x: sx,
      y: sy,
      r: e.radius * SATELLITES.size,
      turn: turnOf(scene, world, e, affix, sx, sy),
      width: 2.5,
      color: COLORS[affix],
      alpha: fade(e, affix),
    });
  }
}

/** An elite's shape stands well clear of it and breathes; a splinter's sits close. */
const sizeOf = (scene: Scene, e: Enemy): { reach: number; width: number } =>
  e.elite ? { reach: 1.65 + 0.07 * beat(scene), width: 3.5 } : { reach: 1.35, width: 2 };

/** A broken shield's shape goes faint. */
const fade = (e: Enemy, affix: Affix): number => (affix === "shielded" && e.shield <= 0 ? 0.35 : 0.95);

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

/**
 * The lane of a shielded ram: blunt, with shields marching down it, so it is not taken for a hunter's
 * thin pointed one.
 */
function drawRam(scene: Scene, e: Enemy, x: number, y: number): void {
  const { line } = scene.atlas;
  const { filled, left, fill } = ramOf(e);
  const length = RAM.speed * left;
  const color = COLORS.shielded;
  for (const side of [-1, 1]) {
    const ox = -e.aimY * e.radius * side;
    const oy = e.aimX * e.radius * side;
    const ex = x + ox + e.aimX * length;
    const ey = y + oy + e.aimY * length;
    scene.warnings.segment(line, x + ox, y + oy, ex, ey, 3, color, 0.5 + 0.4 * filled);
  }
  const reach = length * filled;
  scene.warnings.segment(line, x, y, x + e.aimX * reach, y + e.aimY * reach, e.radius * 1.6, color, fill);
  drawMarchingShields(scene, e, x, y, length, reach);
}

/** How far the lane is filled, the seconds of running it still covers, and how solid the fill is. */
function ramOf(e: Enemy): { filled: number; left: number; fill: number } {
  if (e.affixStep === 2) return { filled: 1, left: e.affixT, fill: 0.12 };
  return { filled: through(e, RAM.windup), left: RAM.charge, fill: 0.22 };
}

/** Curved shields down the lane, bright as far as the fill has come. */
function drawMarchingShields(scene: Scene, e: Enemy, x: number, y: number, length: number, reach: number): void {
  const angle = Math.atan2(e.aimY, e.aimX);
  for (let at = 0; at <= length; at += 90) {
    const alpha = at <= reach ? 0.95 : 0.35;
    const cx = x + e.aimX * at;
    const cy = y + e.aimY * at;
    scene.warnings.arc(scene.atlas.line, cx, cy, e.radius * 1.5, angle - 0.75, 1.5, 7, COLORS.shielded, alpha);
  }
}

/** A ring on the spot, and a line to it from everything that is about to run there. */
function drawRush(scene: Scene, world: World, e: Enemy, x: number, y: number): void {
  const { line } = scene.atlas;
  const color = COLORS.warding;
  const t = e.affixStep === 2 ? 1 : through(e, RUSH.windup);
  scene.warnings.circle(line, e.aimX, e.aimY, 62, 4, color, 0.9);
  scene.warnings.circle(line, e.aimX, e.aimY, 62 + 90 * (1 - t), 2.5, color, 0.4 + 0.5 * t);
  scene.warnings.circle(line, x, y, WARD.radius, 4, color, 0.5 + 0.5 * t);
  if (e.affixStep === 1) drawRushLines(scene, world, e, t);
}

function drawRushLines(scene: Scene, world: World, warder: Enemy, t: number): void {
  const { items, count } = world.enemies;
  for (let i = 0; i < count; i++) {
    const e = items[i];
    if (!sendable(e) || (e.x - warder.x) ** 2 + (e.y - warder.y) ** 2 >= WARD.radius ** 2) continue;
    // Grows out from each towards the spot.
    const x = e.x + (warder.aimX - e.x) * t;
    const y = e.y + (warder.aimY - e.y) * t;
    scene.warnings.segment(scene.atlas.line, e.x, e.y, x, y, 2, COLORS.warding, 0.3 + 0.4 * t);
  }
}

/** A white streak behind one that was sent. */
export function drawRushTrail(scene: Scene, e: Enemy, x: number, y: number): void {
  if (e.affix || e.affixStep !== 2 || e.phase !== "march") return;
  const reach = e.radius + 46;
  const { line } = scene.atlas;
  scene.warnings.segment(line, x, y, x - e.dirX * reach, y - e.dirY * reach, e.radius, COLORS.warding, 0.4);
}

type Warning = (scene: Scene, world: World, e: Enemy, x: number, y: number) => void;

/** Splitting and volatile elites mark the ground instead; see drawEliteBlasts. */
const WARNINGS: Partial<Record<Affix, Warning>> = {
  shielded: (scene, _world, e, x, y) => drawRam(scene, e, x, y),
  hunter: (scene, _world, e, x, y) => drawCharge(scene, e, x, y),
  pulling: (scene, _world, e, x, y) => drawPulse(scene, e, x, y),
  warding: drawRush,
};

/** Drawn whether or not the elite is on screen: its attack can reach into view. */
export function drawAffixWarning(scene: Scene, world: World, e: Enemy, x: number, y: number): void {
  const affix = attacking(e);
  if (affix && warns(e)) WARNINGS[affix]?.(scene, world, e, x, y);
}

/** Only an elite warns, and only while an attack is on. A splinter never does. */
const warns = (e: Enemy): boolean => e.elite && e.affixStep !== 0;

/** The marked spots of volatile and splitting elites: each fills until it blows. */
export function drawEliteBlasts(scene: Scene, world: World): void {
  for (const blast of world.eliteBlasts) {
    const color = COLORS[blast.by ?? "volatile"];
    const t = 1 - blast.t / blast.full;
    const fill = (blast.radius * t) / BASE.disc;
    const pulse = scene.view.flashed(0.5 + 0.5 * Math.sin(blast.t * 24), 1);
    scene.warnings.push(scene.atlas.disc, blast.x, blast.y, fill, fill, 0, color, 0.28);
    scene.warnings.circle(scene.atlas.line, blast.x, blast.y, blast.radius, 4, color, 0.55 + 0.4 * t * pulse);
    if (blast.from) drawThrown(scene, blast.from, blast, t, color);
  }
}

/** What was thrown, on its way to the spot in a high arc. */
function drawThrown(
  scene: Scene,
  from: { x: number; y: number },
  to: { x: number; y: number },
  t: number,
  color: number,
): void {
  const x = from.x + (to.x - from.x) * t;
  const y = from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * 130;
  const size = 14 / BASE.disc;
  scene.top.push(scene.atlas.disc, x, y, size, size, 0, color, 0.95);
  scene.top.circle(scene.atlas.line, x, y, 17, 3, WHITE, 0.9);
}

/** Each type's shape again, small, at an end of the health bar; a shield gets a strip above it. */
export function drawBadge(scene: Scene, e: Enemy, x: number, y: number, width: number): void {
  if (!e.affix) return;
  // Only a shielded elite has one.
  if (e.shield > 0) {
    const { solid } = scene.atlas;
    const fill = (width * e.shield) / (e.maxHp * SHIELD.share);
    scene.bars.push(solid, x - (width - fill) / 2, y - 6, fill / SOLID_SIZE, 4 / SOLID_SIZE, 0, COLORS.shielded, 1);
  }
  const out = width / 2 + 12;
  drawIcon(scene, scene.bars, e.affix, x - out, y, 7, 2);
  if (e.affix2) drawIcon(scene, scene.bars, e.affix2, x + out, y, 7, 2);
}

/** A type's shape standing still, point up. */
function drawIcon(scene: Scene, layer: Layer, affix: Affix, x: number, y: number, r: number, width: number): void {
  const { line } = scene.atlas;
  SHAPES[affix]({ layer, line, x, y, r, turn: -Math.PI / 2, width, color: COLORS[affix], alpha: 1 });
}

/** An arrow at the screen's edge: gold ring for the cache, shape and pointer in the type's colour. */
export function markEliteOffscreen(scene: Scene, e: Enemy, x: number, y: number): void {
  if (e.elite && !scene.view.visible(x, y, e.radius)) drawEliteArrow(scene, e, x, y);
}

function drawEliteArrow(scene: Scene, e: Enemy, x: number, y: number): void {
  const { atlas, view, arrows } = scene;
  const { ax, ay } = view.edgePoint(x, y);
  const ring = 15 / BASE.pickupRing;
  const icon = 9 / BASE.enemy;
  if (e.incoming) drawIncoming(scene, ax, ay, colorOf(e));
  arrows.push(atlas.pickupRing, ax, ay, ring, ring, view.clock * 2, ELITE_COLOR, 1);
  drawArrowTypes(scene, e, ax, ay);
  arrows.push(atlas[e.kind as Exclude<EnemyKind, "boss">].normal, ax, ay, icon, icon, 0, WHITE, 1);
  drawArrowHead(scene, ax, ay, x, y, 31, 15 / BASE.arrow, colorOf(e), 1);
}

/** Rings closing on the arrow of one that is still on its way in. */
function drawIncoming(scene: Scene, x: number, y: number, color: number): void {
  for (let i = 0; i < 2; i++) {
    const k = (scene.view.clock * 1.4 + i / 2) % 1;
    scene.arrows.circle(scene.atlas.line, x, y, 24 + 66 * (1 - k), 2 + 3 * k, color, k);
  }
}

/** The shapes round the arrow, one inside the other for two types. */
function drawArrowTypes(scene: Scene, e: Enemy, x: number, y: number): void {
  if (e.affix) drawIcon(scene, scene.arrows, e.affix, x, y, e.affix2 ? 17 : 19, 3);
  if (e.affix2) drawIcon(scene, scene.arrows, e.affix2, x, y, 25, 3);
}
