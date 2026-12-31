import type { Texture } from "pixi.js";

/** What lies in the arena: motes, gems, pickups, chests, sites and enemy shots. */
import type { Gem, Pickup, Shot, World } from "../../sim/types.ts";
import { BASE } from "../art/metrics.ts";
import { BIG_GEM, gemOpacity } from "../clarity.ts";
import { bgr, WHITE } from "../layer.ts";
import type { SiteView } from "../sites.ts";
import { drawArrowHead } from "./arrows.ts";
import { ICE_COLOR, PICKUP_BGR } from "./palette.ts";
import type { Scene } from "./scene.ts";
import { lerp } from "./view.ts";

export const MOTES = 140;
const MOTE_COLOR = bgr(0x7f9cff);
/** Embers over the Foundry, where anything violet or blue would look live. */
const EMBER_MOTE = bgr(0xff8a3c);
const CHEST_COLORS = [bgr(0xe8894a), bgr(0xcfe0ff), bgr(0xffc23d)];
/** World radius of a pickup badge. */
const PICKUP_RADIUS = 19;
/** Seconds of pickup life during which it blinks. */
const PICKUP_WARN = 5;

/** x, y, vx, vy, size per mote. */
export function createMotes(): Float32Array {
  const m = new Float32Array(MOTES * 5);
  for (let i = 0; i < MOTES; i++) {
    m[i * 5] = Math.random() * 4000;
    m[i * 5 + 1] = Math.random() * 4000;
    m[i * 5 + 2] = (Math.random() - 0.5) * 24;
    m[i * 5 + 3] = -4 - Math.random() * 16;
    m[i * 5 + 4] = 1.2 + Math.random() * 2.2;
  }
  return m;
}

function wrap(value: number, span: number): number {
  const rest = value % span;
  return rest < 0 ? rest + span : rest;
}

function moteColor(world: World): number {
  if (world.buffs.stasis > 0) return ICE_COLOR;
  return world.floor ? EMBER_MOTE : MOTE_COLOR;
}

export function drawMotes(scene: Scene, world: World, m: Float32Array): void {
  const { view } = scene;
  const spanX = view.halfW * 2 + 120;
  const spanY = view.halfH * 2 + 120;
  const frozen = world.buffs.stasis > 0;
  const color = moteColor(world);
  const opacity = frozen ? 0.6 : 0.35;
  for (let i = 0; i < MOTES * 5; i += 5) {
    // Scrolls slightly faster than the floor, wrapped around the view.
    const x = wrap(m[i] + m[i + 2] * view.drift - view.camX * 0.25, spanX);
    const y = wrap(m[i + 1] + m[i + 3] * view.drift - view.camY * 0.25, spanY);
    const scale = m[i + 4] / BASE.spark;
    scene.motes.push(
      scene.atlas.spark,
      view.camX + x - spanX / 2,
      view.camY + y - spanY / 2,
      scale,
      scale,
      0,
      color,
      opacity,
    );
  }
}

export function drawGems(scene: Scene, world: World, alpha: number): void {
  const { items, count } = world.gems;
  const { x: shipX, y: shipY } = world.player;
  const { pickupRadius } = world.stats;
  for (let i = 0; i < count; i++) {
    const g = items[i];
    if (g.dead) continue;
    const x = lerp(g.px, g.x, alpha);
    const y = lerp(g.py, g.y, alpha);
    if (!scene.view.visible(x, y, 40)) continue;
    drawGem(scene, g, x, y, gemOpacity(g, x - shipX, y - shipY, pickupRadius));
  }
}

/** The smallest a gem that Luck made bigger is drawn, so the gem of a weak enemy still stands out. */
const LUCKY_SIZE: Record<number, number> = { 1: 0, 2: 8.5, 3: 10, 5: 12.5 };

function gemTexture(scene: Scene, g: Gem): Texture {
  if (g.multiplier > 1) return scene.atlas.luckyGems[g.multiplier as 2 | 3 | 5];
  return g.value >= BIG_GEM ? scene.atlas.gemBig : scene.atlas.gem;
}

function drawGem(scene: Scene, g: Gem, x: number, y: number, opacity: number): void {
  const texture = gemTexture(scene, g);
  const worth = Math.min(11, 4 + Math.log2(1 + g.value) * 1.5);
  const scale = Math.max(worth, LUCKY_SIZE[g.multiplier]) / BASE.gem;
  const mx = g.x - g.px;
  const my = g.y - g.py;
  if (g.pulled && mx * mx + my * my > 4) {
    // Stretched along its flight path.
    scene.gems.push(texture, x, y, scale * 0.75, scale * 1.7, Math.atan2(my, mx) + Math.PI / 2, WHITE, 1);
    return;
  }
  // Phase from position, so neighbours don't pulse in step.
  const pulse = scale * (1 + 0.12 * Math.sin(scene.view.clock * 4 + g.x * 0.13 + g.y * 0.07));
  // The five-fold one turns, slowly.
  const turn = g.multiplier === 5 ? scene.view.clock * 1.5 : 0;
  scene.gems.push(texture, x, y, pulse, pulse, turn, WHITE, opacity);
}

export function drawPickups(scene: Scene, world: World, alpha: number): void {
  const { items, count } = world.pickups;
  for (let i = 0; i < count; i++) {
    const p = items[i];
    if (p.dead) continue;
    const x = lerp(p.px, p.x, alpha);
    const y = lerp(p.py, p.y, alpha);
    if (scene.view.visible(x, y, PICKUP_RADIUS)) drawBadge(scene, p, x, y);
    else markPickup(scene, p, x, y);
  }
}

function pickupOpacity(scene: Scene, p: Pickup): number {
  if (!(p.life < PICKUP_WARN)) return 1;
  if (scene.view.flashEnabled) return (p.life * 4) % 1 < 0.6 ? 1 : 0.2;
  return 0.4 + (0.6 * Math.max(0, p.life)) / PICKUP_WARN;
}

function markPickup(scene: Scene, p: Pickup, x: number, y: number): void {
  const opacity = pickupOpacity(scene, p);
  const { ax, ay } = scene.view.edgePoint(x, y);
  const small = 13 / BASE.pickup;
  scene.arrows.push(scene.atlas.pickups[p.kind], ax, ay, small, small, 0, WHITE, opacity);
  drawArrowHead(scene, ax, ay, x, y, 24, 13 / BASE.arrow, PICKUP_BGR[p.kind], opacity);
}

function drawBadge(scene: Scene, p: Pickup, x: number, y: number): void {
  const { atlas, view } = scene;
  const color = PICKUP_BGR[p.kind];
  const opacity = pickupOpacity(scene, p);
  const phase = view.clock * 3 + p.x * 0.05;
  const by = y + Math.sin(phase) * 4;
  const scale = PICKUP_RADIUS / BASE.pickup;
  const ring = (PICKUP_RADIUS * 1.65 * (1 + 0.06 * Math.sin(phase * 1.7))) / BASE.pickupRing;
  const glow = 60 / BASE.glow;
  scene.fx.push(atlas.glow, x, by, glow, glow, 0, color, 0.55 * opacity);
  scene.pickups.push(atlas.pickupRing, x, by, ring, ring, view.clock * 1.8, color, opacity);
  scene.pickups.push(atlas.pickups[p.kind], x, by, scale, scale, 0, WHITE, opacity);
}

export function drawSites(scene: Scene, world: World, sites: SiteView): void {
  const { view } = scene;
  sites.draw(
    world,
    view.clock,
    (x, y, margin) => view.visible(x, y, margin),
    (x, y, icon, iconScale, color, alpha) => {
      const { ax, ay } = view.edgePoint(x, y);
      const core = 14 / BASE.glow;
      scene.arrows.push(icon, ax, ay, iconScale, iconScale, view.clock * 2, color, alpha);
      scene.arrows.push(scene.atlas.glow, ax, ay, core, core, 0, color, alpha);
      drawArrowHead(scene, ax, ay, x, y, 27, 14 / BASE.arrow, color, alpha);
    },
  );
}

export function drawChests(scene: Scene, world: World): void {
  const { items, count } = world.chests;
  for (let i = 0; i < count; i++) {
    const { x, y, size } = items[i];
    const tier = (size || 1) - 1;
    if (scene.view.visible(x, y, 30)) drawChest(scene, x, y, tier);
    else markChest(scene, x, y, tier);
  }
}

function markChest(scene: Scene, x: number, y: number, tier: number): void {
  const { ax, ay } = scene.view.edgePoint(x, y);
  scene.arrows.push(scene.atlas.chests[tier], ax, ay, 0.45, 0.45, 0, WHITE, 1);
  drawArrowHead(scene, ax, ay, x, y, 26, 13 / BASE.arrow, CHEST_COLORS[tier], 1);
}

function drawChest(scene: Scene, x: number, y: number, tier: number): void {
  const glow = 80 / BASE.glow;
  const bob = 1 + 0.06 * Math.sin(scene.view.clock * 5);
  scene.fx.push(scene.atlas.glow, x, y, glow, glow, 0, CHEST_COLORS[tier], 0.6);
  scene.pickups.push(scene.atlas.chests[tier], x, y, 0.75 * bob, 0.75 * bob, 0, WHITE, 1);
}

/** Above all weapon effects: enemy shots must stay visible. */
export function drawShots(scene: Scene, world: World, alpha: number): void {
  const { items, count } = world.shots;
  const texture = world.buffs.stasis > 0 ? scene.atlas.shotIce : scene.atlas.shot;
  for (let i = 0; i < count; i++) {
    const s = items[i];
    if (!s.dead) drawShot(scene, s, texture, alpha);
  }
}

function drawShot(scene: Scene, s: Shot, texture: Scene["atlas"]["shot"], alpha: number): void {
  const x = lerp(s.px, s.x, alpha);
  const y = lerp(s.py, s.y, alpha);
  if (!scene.view.visible(x, y, 40)) return;
  const scale = (s.radius * 1.2) / BASE.shot;
  // A dark rim keeps a shot readable over bright effects.
  const rim = (s.radius * 1.7) / BASE.disc;
  scene.top.push(scene.atlas.disc, x, y, rim, rim, 0, 0, 0.55);
  scene.top.push(texture, x, y, scale, scale, 0, WHITE, 1);
}
