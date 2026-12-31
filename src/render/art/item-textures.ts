import type { Texture } from "pixi.js";

import type { PickupKind } from "../../sim/types.ts";
import type { Bake } from "./bake.ts";
import { dot, fillPoly, glowShape, polygon, regular, strokePath, type Ctx } from "./draw.ts";
import { BASE } from "./metrics.ts";

/** Gems, enemy shots and pickups. */
export function bakeItems(bake: Bake) {
  const diamond = [0, -1.2, 0.85, 0, 0, 1.2, -0.85, 0];
  const facet = (c: Ctx, color: string): void => {
    polygon(c, [0, -1.2, 0, 0, -0.85, 0], BASE.gem);
    c.fillStyle = color;
    c.fill();
  };
  const gem = bake(56, 56, (c) => {
    glowShape(c, (g, r) => polygon(g, diamond, r), BASE.gem, "#8dff4a", "#2f9e22", 3);
    facet(c, "#c6ff9a");
  });
  const gemBig = bake(56, 56, (c) => {
    glowShape(c, (g, r) => polygon(g, diamond, r), BASE.gem, "#d8ff5c", "#62d62a", 4);
    facet(c, "#efffb0");
    polygon(c, diamond, BASE.gem * 0.4);
    c.fillStyle = "#ffffff";
    c.fill();
  });

  // Gems that Luck made bigger differ in outline, not only colour: a hoop, a six-point star, a star in a hoop.
  const hoop = (c: Ctx, color: string): void => {
    c.beginPath();
    c.arc(0, 0, BASE.gem * 1.5, 0, Math.PI * 2);
    c.lineWidth = 3;
    c.strokeStyle = color;
    c.stroke();
  };
  const starGem = (c: Ctx, points: number[], r: number, rim: string): void => {
    glowShape(c, (g, size) => polygon(g, points, size), r, rim, "#3fbf2c", 3);
    dot(c, BASE.gem * 0.3, "#ffffff");
  };
  const luckyGems: Record<2 | 3 | 5, Texture> = {
    2: bake(56, 56, (c) => {
      glowShape(c, (g, r) => polygon(g, diamond, r), BASE.gem * 0.85, "#d8ff5c", "#62d62a", 4);
      hoop(c, "#e9ffc4");
    }),
    3: bake(56, 56, (c) => starGem(c, regular(6, 0.45, -Math.PI / 2), BASE.gem * 1.6, "#f2ff9a")),
    5: bake(56, 56, (c) => {
      starGem(c, regular(8, 0.42), BASE.gem * 1.3, "#ffffff");
      hoop(c, "#ffffff");
    }),
  };

  const bakeShot = (rim: string, core: string): Texture =>
    bake(72, 72, (c) => {
      c.shadowColor = rim;
      c.shadowBlur = 14;
      dot(c, BASE.shot, rim);
      c.shadowBlur = 0;
      dot(c, BASE.shot * 0.78, core);
      dot(c, BASE.shot * 0.48, "#ffffff");
    });
  const shot = bakeShot("#ff3df0", "#3a0030");
  const shotIce = bakeShot("#8fdcff", "#0d2c4a");

  /** A solid bright disc with a white rim: nothing else in the game is filled like this. */
  const badge = (color: string, glyph: (c: Ctx, r: number) => void): Texture =>
    bake(112, 112, (c) => {
      const r = BASE.pickup;
      c.shadowColor = color;
      c.shadowBlur = 18;
      dot(c, r, color);
      c.shadowBlur = 0;
      strokePath(c, regular(32), r, "#ffffff", 5);
      c.lineCap = "round";
      c.lineJoin = "round";
      glyph(c, r);
    });
  const pickups: Record<PickupKind, Texture> = {
    heal: badge("#f4fff8", (c, r) => {
      const a = 0.22;
      const b = 0.66;
      fillPoly(c, [-a, -b, a, -b, a, -a, b, -a, b, a, a, a, a, b, -a, b, -a, a, -b, a, -b, -a, -a, -a], r, "#e81f45");
    }),
    magnet: badge("#3d7bff", (c, r) => {
      // Horseshoe, open end up, with red poles.
      c.lineCap = "butt";
      c.lineWidth = r * 0.3;
      c.strokeStyle = "#ffffff";
      c.beginPath();
      c.moveTo(-r * 0.4, -r * 0.3);
      c.lineTo(-r * 0.4, r * 0.1);
      c.arc(0, r * 0.1, r * 0.4, Math.PI, 0, true);
      c.lineTo(r * 0.4, -r * 0.3);
      c.stroke();
      c.fillStyle = "#ff3355";
      c.fillRect(-r * 0.55, -r * 0.62, r * 0.3, r * 0.3);
      c.fillRect(r * 0.25, -r * 0.62, r * 0.3, r * 0.3);
    }),
    surge: badge("#ffd21f", (c, r) => {
      fillPoly(
        c,
        [0.12, -0.78, -0.44, 0.1, -0.04, 0.1, -0.16, 0.78, 0.46, -0.16, 0.05, -0.16, 0.34, -0.78],
        r,
        "#2b1600",
      );
    }),
    bomb: badge("#ff7a1a", (c, r) => {
      // Starburst blast.
      fillPoly(c, regular(8, 0.46, -Math.PI / 2), r * 0.76, "#2b0d00");
      dot(c, r * 0.2, "#ffffff");
    }),
    stasis: badge("#a8f0ff", (c, r) => {
      c.strokeStyle = "#08324f";
      c.lineWidth = r * 0.12;
      c.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
        const ux = Math.cos(a);
        const uy = Math.sin(a);
        c.moveTo(0, 0);
        c.lineTo(ux * r * 0.68, uy * r * 0.68);
        for (const side of [-0.8, 0.8]) {
          c.moveTo(ux * r * 0.4, uy * r * 0.4);
          c.lineTo(ux * r * 0.4 + Math.cos(a + side) * r * 0.24, uy * r * 0.4 + Math.sin(a + side) * r * 0.24);
        }
      }
      c.stroke();
    }),
  };

  const pickupRing = bake(128, 128, (c) => {
    c.strokeStyle = "#ffffff";
    c.lineWidth = 5;
    c.lineCap = "round";
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.arc(0, 0, BASE.pickupRing, (i / 4) * Math.PI * 2, ((i + 0.6) / 4) * Math.PI * 2);
      c.stroke();
    }
  });

  return { gem, gemBig, luckyGems, shot, shotIce, pickups, pickupRing };
}

export function bakeChests(bake: Bake): Texture[] {
  // A banded power cell: unlike the round pickups, it has corners and a lid.
  // Bronze, silver or gold, with as many gems as it holds upgrades.
  const chests = (
    [
      ["#e8894a", "#341a08"],
      ["#cfe0ff", "#232c42"],
      ["#ffc23d", "#3a2504"],
    ] as const
  ).map(([metal, dark], at) =>
    bake(112, 112, (c) => {
      const box = [-1, -0.45, -0.7, -0.8, 0.7, -0.8, 1, -0.45, 1, 0.75, -1, 0.75];
      const r = 36;
      glowShape(c, (g, rr) => polygon(g, box, rr), r, metal, dark, 6);
      c.fillStyle = metal;
      c.fillRect(-r, -r * 0.16, r * 2, r * 0.18);
      c.fillRect(-r * 0.78, -r * 0.8, r * 0.14, r * 1.55);
      c.fillRect(r * 0.64, -r * 0.8, r * 0.14, r * 1.55);
      c.fillStyle = "#ffffff";
      for (let n = 0; n <= at; n++) {
        const x = (n - at / 2) * 0.4;
        polygon(c, [x, 0.12, x + 0.17, 0.35, x, 0.58, x - 0.17, 0.35], r);
        c.fill();
      }
    }),
  );

  return chests;
}
