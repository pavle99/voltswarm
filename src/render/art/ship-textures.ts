import type { Texture } from "pixi.js";

import type { ShipId } from "../../sim/meta/meta.ts";
import type { Bake } from "./bake.ts";
import { glowShape, polygon, regular, strokePath } from "./draw.ts";
import { BASE } from "./metrics.ts";
import { HULLS, SHIP_SCALE } from "./ships.ts";

/** The player's ships and the halo under them. */
export function bakeShips(bake: Bake) {
  const bakeShip = ({ outline, rim, fill, details }: (typeof HULLS)[ShipId]): Texture =>
    bake(128, 128, (c) => {
      const r = BASE.player;
      // The faint circle marks the real hit radius, so it is baked smaller than the hull is scaled up.
      strokePath(c, regular(32), r / SHIP_SCALE, "rgba(53,230,255,0.55)", 2.5);
      glowShape(c, (g, rr) => polygon(g, outline, rr), r, rim, fill, 6);
      for (const detail of details) {
        polygon(c, detail.points, r);
        c.fillStyle = detail.color;
        c.fill();
      }
    });
  const ships: Record<ShipId, Texture> = {
    spark: bakeShip(HULLS.spark),
    wisp: bakeShip(HULLS.wisp),
    bastion: bakeShip(HULLS.bastion),
    mirage: bakeShip(HULLS.mirage),
  };

  const halo = bake(160, 160, (c) => {
    const g = c.createRadialGradient(0, 0, 20, 0, 0, 80);
    g.addColorStop(0, "rgba(90,230,255,0.45)");
    g.addColorStop(1, "rgba(90,230,255,0)");
    c.fillStyle = g;
    c.fillRect(-80, -80, 160, 160);
  });

  return { ships, halo };
}
