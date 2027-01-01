/** The ship: its trail, afterimages, aura, hull and vitals. */
import { DT } from "../../sim/constants.ts";
import { airborne, dashCooldown, DASHES, SLAM_RADIUS } from "../../sim/dash.ts";
import type { Player, World } from "../../sim/types.ts";
import { BASE, DIGIT_ADVANCE, SOLID_SIZE } from "../art/metrics.ts";
import { SHIP_SCALE, TRAILS } from "../art/ships.ts";
import { bgr, WHITE } from "../layer.ts";
import { BAR_BACK, PLAYER_COLOR, SLAM_COLOR, SURGE_COLOR, TAU, WARN_HOT } from "./palette.ts";
import type { Scene } from "./scene.ts";
import { GHOST_LIFE, TRAIL_POINTS } from "./state.ts";
import { drawTraitGauge } from "./traits.ts";
import { lerp } from "./view.ts";

export const AURA_SPOKES = 6;
/** World units a leap rises above its shadow. */
const LEAP_HEIGHT = 90;
const VITAL_WIDTH = 46;
const VITAL_TEXT = 18;
const VITAL_HP = bgr(0x5dff9e);
const VITAL_SHIELD = bgr(0xbfe4ff);
const VITAL_READY = bgr(0x35e6ff);
const VITAL_CHARGING = bgr(0x6b7a99);
/** How much wider the trail is at full momentum. */
const MOMENTUM_WIDTH = 0.7;

type Trail = (typeof TRAILS)[keyof typeof TRAILS];

export function drawTrail(scene: Scene, world: World, alpha: number, dt: number): void {
  if (world.status === "lost") return;
  const p = world.player;
  const trail = TRAILS[world.loadout.ship];
  const color = bgr(trail.color);
  const x = lerp(p.px, p.x, alpha) - p.faceX * p.radius * trail.back;
  const y = lerp(p.py, p.y, alpha) - p.faceY * p.radius * trail.back;
  restartTrail(scene, x, y);
  recordTrail(scene, world, x, y, color, dt);
  const momentum = world.power.thrusters ? world.passiveState.momentum : 0;
  drawRibbon(scene, trail, x, y, color, momentum);
}

/** After a jump the whole trail starts over at the ship. */
function restartTrail(scene: Scene, x: number, y: number): void {
  const { wake } = scene;
  if (!wake.trailStale) return;
  const t = wake.trail;
  for (let i = 0; i < TRAIL_POINTS; i++) {
    t[i * 2] = x;
    t[i * 2 + 1] = y;
  }
  wake.trailStale = false;
}

/** A point per tick, at any frame rate. */
function recordTrail(scene: Scene, world: World, x: number, y: number, color: number, dt: number): void {
  const { wake } = scene;
  wake.trailTimer += dt;
  if (wake.trailTimer < DT) return;
  wake.trailTimer %= DT;
  wake.trailHead = (wake.trailHead + 1) % TRAIL_POINTS;
  wake.trail[wake.trailHead * 2] = x;
  wake.trail[wake.trailHead * 2 + 1] = y;
  if (world.status === "playing" && moved(world.player)) scene.effects.burst(x, y, 1, 45, 0.35, 2.4, color);
}

function moved(p: Player): boolean {
  return p.x !== p.px || p.y !== p.py;
}

function drawRibbon(scene: Scene, trail: Trail, x: number, y: number, color: number, momentum: number): void {
  const { trail: t, trailHead } = scene.wake;
  let ax = x;
  let ay = y;
  for (let i = 0; i < trail.points; i++) {
    const j = (trailHead - i + TRAIL_POINTS) % TRAIL_POINTS;
    const bx = t[j * 2];
    const by = t[j * 2 + 1];
    drawStrands(scene, trail, i, ax, ay, bx, by, color, momentum);
    ax = bx;
    ay = by;
  }
}

function drawStrands(
  scene: Scene,
  trail: Trail,
  i: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  color: number,
  momentum: number,
): void {
  const length = Math.hypot(bx - ax, by - ay);
  if (!(length > 0)) return;
  const k = 1 - i / trail.points;
  // Unit normal, for ribbons that run beside the path.
  const nx = (ay - by) / length;
  const ny = (bx - ax) / length;
  const sway = trail.weave * Math.sin(scene.view.clock * 14 - i * 0.8);
  for (const strand of trail.strands) {
    const off = strand.offset + Math.sign(strand.offset) * sway;
    const ox = nx * off;
    const oy = ny * off;
    const width = strand.width * k * (1 + MOMENTUM_WIDTH * momentum);
    scene.fx.segment(scene.atlas.line, ax + ox, ay + oy, bx + ox, by + oy, width, color, trail.alpha * k);
  }
  // A white-hot core down the middle, which grows with the speed built up.
  if (momentum > 0) scene.fx.segment(scene.atlas.line, ax, ay, bx, by, 7 * k * momentum, WHITE, momentum * k);
}

export function drawGhosts(scene: Scene, world: World, alpha: number, dt: number): void {
  const p = world.player;
  // Spark leaves copies of itself behind while it rushes.
  if (rushing(world, dt)) {
    const angle = Math.atan2(p.faceY, p.faceX);
    scene.wake.ghost(lerp(p.px, p.x, alpha), lerp(p.py, p.y, alpha), angle, GHOST_LIFE * 0.6, PLAYER_COLOR);
  }
  const scale = (p.radius * SHIP_SCALE) / BASE.player;
  const hull = scene.atlas.ships[world.loadout.ship];
  const strength = scene.view.flashed(1, 0.6);
  for (const g of scene.wake.ghosts) {
    if (g.life <= 0) continue;
    scene.fx.push(hull, g.x, g.y, scale, scale, g.angle, g.color, Math.min(1, g.life / GHOST_LIFE) * strength);
    g.life -= dt;
  }
}

function rushing(world: World, dt: number): boolean {
  return dt > 0 && world.status === "playing" && world.loadout.ship === "spark" && world.dash.ticks > 0;
}

/** Surge: a gold glow with spinning spokes around the player, blinking as it runs out. */
export function drawAura(scene: Scene, world: World, alpha: number, dt: number): void {
  const left = world.buffs.surge;
  if (left <= 0 || world.status === "lost") return;
  const p = world.player;
  const x = lerp(p.px, p.x, alpha);
  const y = lerp(p.py, p.y, alpha);
  const fade = surgeFade(scene, left);
  const glow = 62 / BASE.glow;
  scene.fx.push(scene.atlas.glow, x, y, glow, glow, 0, SURGE_COLOR, 0.65 * fade);
  drawSpokes(scene, x, y, p.radius, fade);
  // Roughly 30 embers a second, at any frame rate.
  if (Math.random() < dt * 30) scene.effects.burst(x, y, 1, 130, 0.5, 3.2, SURGE_COLOR);
}

function surgeFade(scene: Scene, left: number): number {
  if (!(left < 2)) return 1;
  if (scene.view.flashEnabled) return (left * 4) % 1 < 0.6 ? 1 : 0.3;
  return 0.3 + 0.35 * left;
}

function drawSpokes(scene: Scene, x: number, y: number, radius: number, fade: number): void {
  for (let i = 0; i < AURA_SPOKES; i++) {
    const a = scene.view.clock * 5 + (i / AURA_SPOKES) * TAU;
    const inner = radius + 8;
    const outer = inner + (i % 2 === 0 ? 17 : 10);
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    scene.fx.segment(
      scene.atlas.line,
      x + cos * inner,
      y + sin * inner,
      x + cos * outer,
      y + sin * outer,
      4,
      SURGE_COLOR,
      fade,
    );
  }
}

export function drawPlayer(scene: Scene, world: World, alpha: number): void {
  if (world.status === "lost") return;
  const p = world.player;
  const x = lerp(p.px, p.x, alpha);
  const y = lerp(p.py, p.y, alpha);
  // How high a leap is, 0 on the ground to 1 at its peak.
  const arc = airborne(world) ? drawLeap(scene, world, x, y, alpha) : 0;
  const lift = arc * LEAP_HEIGHT;
  drawHull(scene, world, x, y - lift, (p.radius / BASE.player) * (1 + 0.45 * arc));
  drawTraitGauge(scene, world, x, y - lift);
  drawVitals(scene, world, x, y - lift + p.radius * 2.2);
}

function drawLeap(scene: Scene, world: World, x: number, y: number, alpha: number): number {
  const { atlas, top } = scene;
  const { ticks } = DASHES.bastion;
  const arc = Math.sin(Math.PI * Math.min(1, Math.max(0, (ticks - world.dash.ticks - 1 + alpha) / ticks)));
  // The shadow stays on the ground, inside the reach of the slam to come.
  const shadow = (world.player.radius * (1.4 - 0.5 * arc)) / BASE.disc;
  top.push(atlas.disc, x, y, shadow, shadow * 0.6, 0, 0, 0.5);
  top.circle(atlas.line, x, y, SLAM_RADIUS, 2.5, SLAM_COLOR, 0.25 + 0.35 * arc);
  return arc;
}

function drawHull(scene: Scene, world: World, x: number, y: number, scale: number): void {
  const { atlas, top } = scene;
  const p = world.player;
  const angle = Math.atan2(p.faceY, p.faceX);
  // Darkness clears a space in the crowd, the halo marks it, and a black rim cuts the hull out of both.
  const shade = (p.radius * 4.5) / BASE.glow;
  const back = (p.radius * 1.8) / BASE.disc;
  top.push(atlas.glow, x, y, shade, shade, 0, 0, 0.85);
  top.push(atlas.disc, x, y, back, back, 0, 0, 0.5);
  top.push(atlas.halo, x, y, scale * 1.4, scale * 1.4, 0, WHITE, 0.9);
  const hull = atlas.ships[world.loadout.ship];
  top.push(hull, x, y, scale * SHIP_SCALE * 1.3, scale * SHIP_SCALE * 1.3, angle, 0, 0.9);
  top.push(hull, x, y, scale * SHIP_SCALE, scale * SHIP_SCALE, angle, hurtTint(scene), invulnOpacity(scene, p));
}

function hurtTint(scene: Scene): number {
  return scene.view.flashEnabled && scene.view.hurt > 0.4 ? bgr(0xff9a9a) : WHITE;
}

function invulnOpacity(scene: Scene, p: Player): number {
  if (!(p.invuln > 0)) return 1;
  return scene.view.flashed(0.7 + 0.3 * Math.cos(scene.view.clock * TAU * 5), 0.75);
}

/** Health and the ship ability sit under the ship, where the eyes already are. */
function drawVitals(scene: Scene, world: World, x: number, y: number): void {
  const p = world.player;
  const hp = Math.max(0, Math.min(1, p.hp / p.maxHp));
  const total = dashCooldown(world);
  const charge = Math.max(0, Math.min(1, 1 - world.dash.cooldown / total));
  const color = hp < 0.3 ? WARN_HOT : VITAL_HP;
  drawShield(scene, x, y, p.shield / p.maxHp);
  drawVital(scene, x, y, 7, hp, color);
  drawVital(scene, x, y + 8, 4, charge, charge >= 1 ? VITAL_READY : VITAL_CHARGING);
  // Shrines ask for a number of HP, so show the number. A shield follows it, in its own colour.
  const health = `${Math.max(Math.ceil(p.hp), 0)}/${Math.round(p.maxHp)}`;
  drawHealthText(scene, x, y + 21, health, color, shieldText(p));
}

/** A rim round the health bar, and past its end a block as long as the shield's share of max health. */
function drawShield(scene: Scene, x: number, y: number, share: number): void {
  if (share <= 0) return;
  const { solid } = scene.atlas;
  const length = Math.max(4, VITAL_WIDTH * share);
  scene.top.push(solid, x, y, (VITAL_WIDTH + 7) / SOLID_SIZE, 13 / SOLID_SIZE, 0, VITAL_SHIELD, 0.9);
  const at = x + VITAL_WIDTH / 2 + 5 + length / 2;
  scene.top.push(solid, at, y, (length + 2) / SOLID_SIZE, 13 / SOLID_SIZE, 0, BAR_BACK, 0.85);
  scene.top.push(solid, at, y, length / SOLID_SIZE, 11 / SOLID_SIZE, 0, VITAL_SHIELD, 1);
}

const shieldText = ({ shield }: Player): string => (shield > 0 ? `+${Math.ceil(shield)}` : "");

const GLYPHS: Partial<Record<string, number>> = { "/": 11, "+": 12 };

/** `text` in `color`, then `extra` in the shield's, centred together. */
function drawHealthText(scene: Scene, x: number, y: number, text: string, color: number, extra: string): void {
  const { digits } = scene.atlas;
  const scale = VITAL_TEXT / digits[0].height;
  const advance = DIGIT_ADVANCE * scale;
  let at = x - (advance * (text.length + extra.length - 1)) / 2;
  for (const [i, glyph] of Array.from(text + extra).entries()) {
    const tint = i < text.length ? color : VITAL_SHIELD;
    scene.top.push(digits[GLYPHS[glyph] ?? Number(glyph)], at, y, scale, scale, 0, tint, 1);
    at += advance;
  }
}

function drawVital(scene: Scene, x: number, y: number, height: number, share: number, color: number): void {
  const { solid } = scene.atlas;
  const fill = VITAL_WIDTH * share;
  scene.top.push(solid, x, y, (VITAL_WIDTH + 3) / SOLID_SIZE, (height + 2) / SOLID_SIZE, 0, BAR_BACK, 0.85);
  scene.top.push(solid, x - (VITAL_WIDTH - fill) / 2, y, fill / SOLID_SIZE, (height - 1) / SOLID_SIZE, 0, color, 1);
}
