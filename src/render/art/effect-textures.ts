import { Rectangle, Texture, type CanvasSource } from "pixi.js";

import type { Bake } from "./bake.ts";
import { dot, fillPoly, glowShape, polygon, strokePath } from "./draw.ts";
import { BASE, LINE_CORE, LINE_LENGTH, SOLID_SIZE } from "./metrics.ts";

/** Glows, blades, particles, lines and the glyphs for damage numbers. */
export function bakeEffects(bake: Bake, source: CanvasSource) {
  const glow = bake(128, 128, (c) => {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, BASE.glow);
    g.addColorStop(0, "rgba(255,255,255,0.85)");
    g.addColorStop(0.4, "rgba(255,255,255,0.3)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(-64, -64, 128, 128);
  });

  // Off-screen pointer, along +x.
  const arrow = bake(64, 64, (c) => {
    const points = [1, 0, -0.6, 0.85, -0.2, 0, -0.6, -0.85];
    c.lineJoin = "round";
    strokePath(c, points, BASE.arrow, "#000000", 9);
    fillPoly(c, points, BASE.arrow, "#ffffff");
  });

  const blade = bake(112, 112, (c) => {
    glowShape(c, (g, r) => polygon(g, [1.25, 0, 0, 0.42, -1.25, 0, 0, -0.42], r), BASE.blade, "#5aa8ff", "#d6ecff", 4);
  });

  const stormBlade = bake(112, 112, (c) => {
    glowShape(
      c,
      (g, r) => polygon(g, [1.25, 0, 0.1, 0.55, -1.25, 0.3, -0.3, 0, -1.25, -0.3, 0.1, -0.55], r),
      BASE.blade,
      "#d04bff",
      "#ffd6fb",
      4,
    );
  });

  const grinderBlade = bake(112, 112, (c) => {
    glowShape(
      c,
      (g, r) => polygon(g, [1.25, 0, 0.5, 0.75, 0.2, 0.35, -0.5, 0.8, -1.1, 0, -0.3, -0.25, 0.4, -0.2], r),
      BASE.blade,
      "#ff8a1f",
      "#fff0d0",
      4,
    );
  });

  const spark = bake(32, 32, (c) => {
    c.shadowColor = "#ffffff";
    c.shadowBlur = 8;
    dot(c, BASE.spark, "#ffffff");
  });

  // Soft across y only, and framed inside its cell so stretched segments join without gaps.
  const lineCell = bake(LINE_LENGTH + 8, 32, (c) => {
    const g = c.createLinearGradient(0, -16, 0, 16);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.3, "rgba(255,255,255,0.3)");
    g.addColorStop(0.5 - LINE_CORE / 64, "rgba(255,255,255,1)");
    g.addColorStop(0.5 + LINE_CORE / 64, "rgba(255,255,255,1)");
    g.addColorStop(0.7, "rgba(255,255,255,0.3)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(-LINE_LENGTH / 2 - 4, -16, LINE_LENGTH + 8, 32);
  });
  const line = new Texture({
    source,
    frame: new Rectangle(lineCell.frame.x + 4, lineCell.frame.y, LINE_LENGTH, 32),
  });

  const solidCell = bake(SOLID_SIZE + 8, SOLID_SIZE + 8, (c) => {
    c.fillStyle = "#ffffff";
    c.fillRect(-SOLID_SIZE / 2 - 4, -SOLID_SIZE / 2 - 4, SOLID_SIZE + 8, SOLID_SIZE + 8);
  });
  const solid = new Texture({
    source,
    frame: new Rectangle(solidCell.frame.x + 4, solidCell.frame.y + 4, SOLID_SIZE, SOLID_SIZE),
  });

  const disc = bake(248, 248, (c) => dot(c, BASE.disc, "#ffffff"));

  const digits = Array.from("0123456789!/+", (glyph) =>
    bake(32, 44, (c) => {
      c.font = "800 38px ui-sans-serif, system-ui, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.lineJoin = "round";
      c.lineWidth = 7;
      c.strokeStyle = "#05070f";
      c.strokeText(glyph, 0, 1);
      c.fillStyle = "#ffffff";
      c.fillText(glyph, 0, 1);
    }),
  );

  return { glow, arrow, blade, stormBlade, grinderBlade, spark, line, solid, disc, digits };
}
