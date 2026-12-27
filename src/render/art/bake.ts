import { Rectangle, Texture, type CanvasSource } from "pixi.js";

import { glowShape, type Ctx, type Path } from "./draw.ts";
import { createShelf } from "./shelf.ts";

export interface EnemyTextures {
  normal: Texture;
  /** Hit flash. */
  flash: Texture;
  /** Hit flash with flashing disabled. */
  soft: Texture;
  /** Frozen by stasis. */
  ice: Texture;
}

export type PartKind =
  | "drifter"
  | "bulwark"
  | "spitter"
  | "herald"
  | "siphon"
  | "dynamo"
  | "pylon"
  | "stoker"
  | "writher"
  | "burrower"
  | "roller"
  | "anvil";

/** draw() gets the origin at the centre of the cell. */
export type Bake = (w: number, h: number, draw: (ctx: Ctx) => void) => Texture;

export function createBaker(ctx: Ctx, source: CanvasSource, width: number, height: number): Bake {
  const shelf = createShelf(width, height, "texture atlas full");
  return (w, h, draw) => {
    const [x, y] = shelf(w, h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.translate(x + w / 2, y + h / 2);
    draw(ctx);
    ctx.restore();
    return new Texture({ source, frame: new Rectangle(x, y, w, h) });
  };
}

export function bakeEnemy(
  bake: Bake,
  cell: number,
  r: number,
  path: Path,
  color: string,
  dark: string,
  detail: (ctx: Ctx, color: string) => void,
): EnemyTextures {
  const make = (stroke: string, fill: string, inner: string): Texture =>
    bake(cell, cell, (c) => {
      glowShape(c, path, r, stroke, fill, r * 0.16);
      detail(c, inner);
    });
  return {
    normal: make(color, dark, color),
    flash: make("#ffffff", "#ffe9d6", "#ffffff"),
    soft: make("#ffd9bd", dark, "#ffd9bd"),
    ice: make("#8fdcff", "#0d2c4a", "#d6f6ff"),
  };
}

/** A moving part in the four states of an enemy; `fill` is its dark body colour. */
export function bakePart(
  bake: Bake,
  color: string,
  dark: string,
  draw: (ctx: Ctx, color: string, fill: string) => void,
): EnemyTextures {
  const make = (stroke: string, fill: string): Texture => bake(96, 96, (c) => draw(c, stroke, fill));
  return {
    normal: make(color, dark),
    flash: make("#ffffff", "#ffe9d6"),
    soft: make("#ffd9bd", dark),
    ice: make("#d6f6ff", "#0d2c4a"),
  };
}
