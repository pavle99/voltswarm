/** Enemies, their telegraphs and their health bars. */
import { FIRE_RANGE, HERALD_RADIUS } from "../../sim/enemies/foes.ts";
import { burstRadius, PULL_RADIUS } from "../../sim/enemies/rift.ts";
import { isCracked } from "../../sim/passives/bonus.ts";
import type { Enemy, EnemyKind, EnemyPhase, World } from "../../sim/types.ts";
import { type EnemyTextures, type PartKind } from "../art/bake.ts";
import { BASE, SOLID_SIZE } from "../art/metrics.ts";
import { enemyPose, PART_LIMIT, type Pose } from "../art/parts.ts";
import { SOFT_FLASH_RADIUS } from "../clarity.ts";
import { bgr, WHITE } from "../layer.ts";
import { drawArrowHead } from "./arrows.ts";
import { drawBoss, progress, type Telegraph } from "./boss.ts";
import { drawCharged, drawHeat, drawStoke, drawVent, drawWire } from "./foundry.ts";
import { BAR_BACK, ELITE_COLOR, KILL_COLORS, TAU, WARN_HOT } from "./palette.ts";
import { drawReaver } from "./reaver.ts";
import type { Scene } from "./scene.ts";
import { lerp } from "./view.ts";

const SLOWED_TINT = bgr(0xc59bff);
/** A dynamo full of current. */
const CHARGED_TINT = bgr(0xdcc4ff);
const BAR_FILL = bgr(0xff4f7d);
/** From a bulwark up. */
const BIG_RADIUS = 24;
/** Kinds whose moving parts are always drawn; a spitter's only while its jaws are open. */
const JOINTED: ReadonlySet<EnemyKind> = new Set([
  "drifter",
  "bulwark",
  "herald",
  "siphon",
  "dynamo",
  "pylon",
  "stoker",
]);
/** Kinds that show a health bar once hurt. */
const TOUGH: ReadonlySet<EnemyKind> = new Set(["bulwark", "cluster", "herald", "siphon", "pylon", "stoker"]);

/** Reused for every enemy. */
const pose: Pose = { sx: 1, sy: 1, partAngle: 0, partScale: 1 };
/** How the enemy being drawn turns and how big it is. Reused for every enemy. */
const look = { rotation: 0, scale: 1 };

export function drawEnemies(scene: Scene, world: World, alpha: number): void {
  const { items, count } = world.enemies;
  for (let i = 0; i < count; i++) {
    const e = items[i];
    if (e.dead) continue;
    const x = lerp(e.px, e.x, alpha);
    const y = lerp(e.py, e.y, alpha);
    drawCrack(scene, world, e, x, y);
    const special = SPECIAL[e.kind];
    if (special) special(scene, world, e, x, y, alpha);
    else drawEnemy(scene, world, e, x, y);
  }
}

/** Over the body and the player's effects, under every warning. */
function drawCrack(scene: Scene, world: World, e: Enemy, x: number, y: number): void {
  if (!isCracked(world, e) || !scene.view.visible(x, y, e.radius)) return;
  const scale = e.radius / BASE.enemy;
  scene.bars.push(scene.atlas.crack, x, y, scale, scale, e.id, WHITE, crackOpacity(world, e));
}

/** A big one wears it plainly; the small ones of a swarm only faintly, or it would turn to noise. */
function crackOpacity(world: World, e: Enemy): number {
  if (e.elite) return 0.85;
  const [big, small] = world.enemies.count > PART_LIMIT ? [0.45, 0.2] : [0.8, 0.55];
  return e.radius >= BIG_RADIUS ? big : small;
}

/** Those with a module of their own. */
const SPECIAL: Partial<Record<EnemyKind, typeof drawReaver>> = { boss: drawBoss, reaver: drawReaver };

function drawEnemy(scene: Scene, world: World, e: Enemy, x: number, y: number): void {
  markEliteOffscreen(scene, e, x, y);
  // Before culling: a landing spot, a wire or a plate can be on screen when its enemy is not.
  FAR_WARNINGS[e.phase]?.(scene, e, x, y, progress(e));
  if (!scene.view.visible(x, y, cullMargin(e))) return;
  drawBody(scene, world, e, x, y);
}

const FAR_WARNINGS: Partial<Record<EnemyPhase, Telegraph>> = {
  blinkWindup: drawLanding,
  stringing: drawWire,
  wire: drawWire,
  stoke: drawStoke,
};

/** Wide margin: an off-screen dart's aim line can reach the view. */
const PHASE_MARGINS: Partial<Record<EnemyPhase, (e: Enemy) => number>> = {
  windup: () => 260,
  aim: () => 260,
  fuse: (e) => burstRadius(e),
  vent: () => 260,
  pullWindup: () => PULL_RADIUS,
  pull: () => PULL_RADIUS,
};

function cullMargin(e: Enemy): number {
  const wide = PHASE_MARGINS[e.phase];
  if (wide) return wide(e);
  return e.kind === "herald" ? HERALD_RADIUS : 60;
}

function markEliteOffscreen(scene: Scene, e: Enemy, x: number, y: number): void {
  const { atlas, view, arrows } = scene;
  if (!e.elite || view.visible(x, y, e.radius)) return;
  const { ax, ay } = view.edgePoint(x, y);
  const ring = 16 / BASE.pickupRing;
  const icon = 9 / BASE.enemy;
  arrows.push(atlas.pickupRing, ax, ay, ring, ring, view.clock * 2, ELITE_COLOR, 1);
  arrows.push(atlas[e.kind as Exclude<EnemyKind, "boss">].normal, ax, ay, icon, icon, 0, WHITE, 1);
  drawArrowHead(scene, ax, ay, x, y, 27, 15 / BASE.arrow, ELITE_COLOR, 1);
}

function drawBody(scene: Scene, world: World, e: Enemy, x: number, y: number): void {
  const kind = e.kind as Exclude<EnemyKind, "boss" | "reaver">;
  look.rotation = 0;
  look.scale = e.radius / BASE.enemy;
  STANCES[kind](scene, world, e, x, y);
  if (e.elite) drawEliteAura(scene, e, x, y);
  enemyPose(pose, e.kind, e.phase, progress(e), scene.view.spin, e.id);
  drawShape(scene, world, e, x, y);
  drawHealthBar(scene, e, x, y);
}

/** Sets the look of one kind and draws whatever warns of its attack. */
type Stance = (scene: Scene, world: World, e: Enemy, x: number, y: number) => void;

const STANCES: Record<Exclude<EnemyKind, "boss" | "reaver">, Stance> = {
  drifter: ({ view }, _world, e) => {
    look.rotation = view.spin * 1.2 + e.id;
  },
  dart: (scene, world, e, x, y) => {
    look.rotation = dartHeading(world, e);
    if (e.phase === "windup") drawDartWindup(scene, e, x, y);
  },
  bulwark: ({ view }, _world, e) => {
    look.rotation = view.spin * 0.4 + e.id;
  },
  spitter: (scene, world, e, x, y) => {
    look.rotation =
      e.phase === "aim" ? Math.atan2(e.dirY, e.dirX) : Math.atan2(world.player.y - e.y, world.player.x - e.x);
    if (e.phase === "aim") drawAim(scene, e, x, y);
  },
  cluster: ({ view }, _world, e) => {
    look.rotation = view.spin * 0.7 + e.id;
  },
  shard: ({ view }, _world, e) => {
    look.rotation = view.spin * 4 + e.id;
  },
  herald: (scene, _world, e, x, y) => {
    const { view } = scene;
    look.rotation = view.spin * 0.9 + e.id;
    const beat = view.flashed(0.5 + 0.5 * Math.sin(view.clock * 4 + e.id), 0.5);
    scene.warnings.circle(scene.atlas.line, x, y, HERALD_RADIUS, 2, KILL_COLORS.herald, 0.16 + 0.14 * beat);
  },
  blinker: ({ view }, _world, e) => {
    look.rotation = view.spin * 2 + e.id;
    // Flickers out as it prepares to jump.
    if (e.phase === "blinkWindup") look.scale *= 1 - 0.45 * progress(e);
  },
  burster: (scene, _world, e, x, y) => {
    look.rotation = scene.view.spin * 0.8 + e.id;
    if (e.phase !== "fuse") return;
    drawFuse(scene, e, x, y);
    look.scale *= 1 + 0.35 * progress(e);
  },
  siphon: (scene, _world, e, x, y) => {
    look.rotation = -scene.view.spin * 1.5 - e.id;
    if (e.phase === "pullWindup" || e.phase === "pull") drawPull(scene, e, x, y);
  },
  dynamo: (scene, _world, e, x, y) => {
    look.rotation = scene.view.spin * 0.6 + e.id;
    if (e.phase !== "vent") return;
    // Its six teeth stop where the six shots will leave.
    look.rotation = Math.atan2(e.dirY, e.dirX);
    drawVent(scene, e, x, y, progress(e));
  },
  pylon: (scene, _world, e, x, y) => {
    // Always upright: it waddles along and stands still to string its wire.
    if (e.phase === "stringing") drawCharged(scene, e, x, y, progress(e));
    else if (e.phase === "wire") drawCharged(scene, e, x, y, 1);
    else look.rotation = 0.16 * Math.sin(scene.view.spin * 5 + e.id);
  },
  stoker: (scene, world, e, x, y) => {
    const stoking = e.phase === "stoke";
    look.rotation = stoking
      ? Math.atan2(e.dirY - y, e.dirX - x)
      : Math.atan2(world.player.y - e.y, world.player.x - e.x);
    if (stoking) drawHeat(scene, e, x, y, progress(e));
  },
};

/** Where it is heading: along its aim, its last step, or towards the player when standing. */
function dartHeading(world: World, e: Enemy): number {
  if (e.phase === "windup") return Math.atan2(e.dirY, e.dirX);
  const dx = e.x - e.px;
  const dy = e.y - e.py;
  if (dx * dx + dy * dy < 1e-4) return Math.atan2(world.player.y - e.y, world.player.x - e.x);
  return Math.atan2(dy, dx);
}

function drawDartWindup(scene: Scene, e: Enemy, x: number, y: number): void {
  const { atlas, view } = scene;
  const t = progress(e);
  const pulse = view.flashed(0.5 + 0.5 * Math.sin(view.clock * TAU * 4), 1);
  look.scale *= 1.15 + 0.25 * t;
  scene.warnings.segment(
    atlas.line,
    x,
    y,
    x + e.dirX * (60 + 140 * t),
    y + e.dirY * (60 + 140 * t),
    2.5,
    WARN_HOT,
    0.45 + 0.4 * t * (0.6 + 0.4 * pulse),
  );
  scene.enemies.push(atlas.halo, x, y, e.radius / 30, e.radius / 30, 0, bgr(0xff9030), 0.5 + 0.3 * pulse);
}

/** Spitter telegraph: a line along the shot's path that grows until it fires. */
function drawAim(scene: Scene, e: Enemy, x: number, y: number): void {
  const t = progress(e);
  const reach = 90 + (FIRE_RANGE - 90) * t;
  scene.warnings.segment(
    scene.atlas.line,
    x,
    y,
    x + e.dirX * reach,
    y + e.dirY * reach,
    2.5,
    KILL_COLORS.spitter,
    0.35 + 0.5 * t,
  );
  scene.enemies.push(scene.atlas.halo, x, y, e.radius / 30, e.radius / 30, 0, KILL_COLORS.spitter, 0.4 + 0.5 * t);
}

/** Blinker telegraph: a closing ring where it will appear, tied to it by a faint line. */
function drawLanding(scene: Scene, e: Enemy, x: number, y: number): void {
  const { dirX, dirY } = e;
  if (!scene.view.visible(dirX, dirY, 60)) return;
  const t = progress(e);
  const { line } = scene.atlas;
  const layer = scene.warnings;
  layer.circle(line, dirX, dirY, e.radius + 4, 3, KILL_COLORS.blinker, 0.9);
  layer.circle(line, dirX, dirY, e.radius + 4 + 34 * (1 - t), 2, KILL_COLORS.blinker, 0.4 + 0.5 * t);
  layer.segment(line, x, y, dirX, dirY, 1.5, KILL_COLORS.blinker, 0.2 + 0.2 * t);
}

/** Burster telegraph: its blast radius, filling until it goes off. */
function drawFuse(scene: Scene, e: Enemy, x: number, y: number): void {
  const t = progress(e);
  const radius = burstRadius(e);
  const fill = (radius * t) / BASE.disc;
  scene.warnings.push(scene.atlas.disc, x, y, fill, fill, 0, KILL_COLORS.burster, 0.22);
  scene.warnings.circle(scene.atlas.line, x, y, radius, 2.5, KILL_COLORS.burster, 0.55 + 0.4 * t);
}

/** Siphon: rings closing in on it, faint while it warns and bright while it drags. */
function drawPull(scene: Scene, e: Enemy, x: number, y: number): void {
  const pulling = e.phase === "pull";
  const alpha = pulling ? 0.55 : 0.2 + 0.4 * progress(e);
  scene.warnings.circle(scene.atlas.line, x, y, PULL_RADIUS, 2, KILL_COLORS.siphon, alpha);
  for (let i = 0; i < 2; i++) drawPullRing(scene, e, x, y, i, pulling);
}

function drawPullRing(scene: Scene, e: Enemy, x: number, y: number, i: number, pulling: boolean): void {
  const k = (scene.view.spin * (pulling ? 1.4 : 0.6) + i / 2) % 1;
  const radius = e.radius + (PULL_RADIUS - e.radius) * (1 - k);
  const width = pulling ? 3 : 1.5;
  const alpha = (pulling ? 0.6 : 0.25) * k;
  scene.warnings.circle(scene.atlas.line, x, y, radius, width, KILL_COLORS.siphon, alpha);
}

function drawEliteAura(scene: Scene, e: Enemy, x: number, y: number): void {
  const { atlas, view, enemies } = scene;
  const pulse = 0.5 + 0.5 * Math.sin(view.clock * 4);
  const glow = (e.radius * 2.6) / BASE.glow;
  const ring = (e.radius * (1.5 + 0.08 * pulse)) / BASE.pickupRing;
  enemies.push(atlas.glow, x, y, glow, glow, 0, ELITE_COLOR, 0.4 + 0.2 * pulse);
  enemies.push(atlas.pickupRing, x, y, ring, ring, view.clock * 1.5, ELITE_COLOR, 1);
}

/** The body, and its moving parts while there is room for them. */
function drawShape(scene: Scene, world: World, e: Enemy, x: number, y: number): void {
  const kind = e.kind as Exclude<EnemyKind, "boss">;
  const tint = tintOf(e);
  const jointed = isJointed(world, e);
  const set: EnemyTextures = jointed ? scene.atlas.shells[kind as PartKind] : scene.atlas[kind];
  const state = textureState(scene, world, e, x, y);
  scene.enemies.push(set[state], x, y, look.scale * pose.sx, look.scale * pose.sy, look.rotation, tint, 1);
  if (jointed) drawParts(scene, e, x, y, state, tint);
}

function tintOf(e: Enemy): number {
  if (e.phase === "vent") return CHARGED_TINT;
  return e.slow > 0 ? SLOWED_TINT : WHITE;
}

function isJointed(world: World, e: Enemy): boolean {
  if (!e.elite && world.enemies.count > PART_LIMIT) return false;
  // Shut jaws look like the whole crescent, so a spitter only needs them while it shoots.
  if (e.kind === "spitter") return pose.partAngle > 0;
  return JOINTED.has(e.kind);
}

function textureState(scene: Scene, world: World, e: Enemy, x: number, y: number): keyof EnemyTextures {
  // Hits just before a choice opens still fade, though the world stands still.
  if (e.flash > scene.view.still) return brightFlash(scene, world, x, y) ? "flash" : "soft";
  return world.buffs.stasis > 0 ? "ice" : "normal";
}

/** A white flash right beside the ship would hide it. */
function brightFlash(scene: Scene, world: World, x: number, y: number): boolean {
  const { player } = world;
  return scene.view.flashEnabled && (x - player.x) ** 2 + (y - player.y) ** 2 > SOFT_FLASH_RADIUS ** 2;
}

function drawParts(scene: Scene, e: Enemy, x: number, y: number, state: keyof EnemyTextures, tint: number): void {
  const part = scene.atlas.parts[e.kind as PartKind][state];
  const { scale, rotation } = look;
  if (e.kind === "spitter") {
    scene.enemies.push(part, x, y, scale, scale, rotation + pose.partAngle, tint, 1);
    scene.enemies.push(part, x, y, scale, -scale, rotation - pose.partAngle, tint, 1);
    return;
  }
  const size = scale * pose.partScale;
  // A stoker's fire stays in its mouth.
  const angle = e.kind === "stoker" ? rotation : pose.partAngle;
  scene.enemies.push(part, x, y, size, size, angle, tint, 1);
}

/** Only the tough ones, and only once hurt; elites wear theirs from the start. */
function drawHealthBar(scene: Scene, e: Enemy, x: number, y: number): void {
  if (!scene.view.barsEnabled) return;
  if (e.elite) drawBar(scene, x, y - e.radius * 1.5 - 8, e.radius * 2.4, e.hp / e.maxHp);
  else if (hurtTough(e)) drawBar(scene, x, y - e.radius - 9, e.radius * 1.8, e.hp / e.maxHp);
}

function hurtTough(e: Enemy): boolean {
  return TOUGH.has(e.kind) && e.hp < e.maxHp;
}

function drawBar(scene: Scene, x: number, y: number, width: number, left: number): void {
  const { solid } = scene.atlas;
  const fill = width * Math.max(0, left);
  scene.bars.push(solid, x, y, (width + 3) / SOLID_SIZE, 7 / SOLID_SIZE, 0, BAR_BACK, 0.9);
  scene.bars.push(
    solid,
    x - (width - fill) / 2,
    y,
    fill / SOLID_SIZE,
    4 / SOLID_SIZE,
    0,
    left > 0.35 ? BAR_FILL : WARN_HOT,
    1,
  );
}
