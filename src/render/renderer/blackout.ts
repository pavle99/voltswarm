/** Blackout's darkness: a lit circle round the ship, and the arena's floor going black beyond it. */
import { Sprite, Texture } from "pixi.js";

import type { World } from "../../sim/types.ts";
import { lerp } from "./view.ts";

/** World units from the ship the veil covers in every direction: past any window. */
const REACH = 2600;
const PIXELS = 1024;

/** A faint light round the ship that hands over to darkness at the edge of sight. */
function bakeVeil(sight: number): Texture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = PIXELS;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  const half = PIXELS / 2;
  const edge = (sight / REACH) * half;
  const fade = ctx.createRadialGradient(half, half, 0, half, half, half);
  const at = (share: number): number => Math.min(1, (edge * share) / half);
  fade.addColorStop(0, "rgba(110, 160, 255, 0.13)");
  fade.addColorStop(at(0.7), "rgba(110, 160, 255, 0.09)");
  fade.addColorStop(at(0.95), "rgba(20, 30, 60, 0.35)");
  fade.addColorStop(at(1.15), "rgba(0, 0, 0, 0.92)");
  fade.addColorStop(1, "rgba(0, 0, 0, 0.92)");
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, PIXELS, PIXELS);
  return Texture.from(canvas);
}

export class Blackout {
  readonly view = new Sprite();
  private sight = Infinity;

  constructor() {
    this.view.anchor.set(0.5);
    this.view.visible = false;
  }

  /** Follows the ship; hidden in a run without the modifier. */
  draw(world: World, alpha: number): void {
    const { sight } = world.rules;
    this.view.visible = sight !== Infinity;
    if (!this.view.visible) return;
    if (sight !== this.sight) {
      this.sight = sight;
      this.view.texture = bakeVeil(sight);
      this.view.scale.set((REACH * 2) / PIXELS);
    }
    const p = world.player;
    this.view.position.set(lerp(p.px, p.x, alpha), lerp(p.py, p.y, alpha));
  }
}
