import { CanvasSource, Rectangle, Texture } from "pixi.js";

import type { ShipId } from "../sim/meta.ts";
import type { PickupKind } from "../sim/types.ts";
import { HULLS, SHIP_SCALE } from "./ships.ts";

/** Radius in atlas pixels of the shape inside each texture: particle scale = world radius / BASE. */
export const BASE = {
  enemy: 32,
  boss: 128,
  player: 40,
  gem: 16,
  shot: 20,
  blade: 32,
  spark: 8,
  disc: 120,
  pickup: 36,
  pickupRing: 52,
  glow: 60,
  arrow: 24,
} as const;

/** 0xRRGGBB, used for the badge and every effect belonging to that pickup. */
export const PICKUP_COLORS: Record<PickupKind, number> = {
  heal: 0xf4fff8,
  magnet: 0x3d7bff,
  surge: 0xffd21f,
  bomb: 0xff7a1a,
  stasis: 0xa8f0ff,
};

/** Thickness in atlas pixels of the bright core of the `line` texture, and its drawn length. */
export const LINE_CORE = 6;
export const LINE_LENGTH = 64;
export const SOLID_SIZE = 16;
/** Atlas pixels between the centres of neighbouring digits. */
export const DIGIT_ADVANCE = 24;

export interface EnemyTextures {
  normal: Texture;
  /** Hit flash. */
  flash: Texture;
  /** Hit flash with flashing disabled. */
  soft: Texture;
  /** Frozen by stasis. */
  ice: Texture;
}

export type PartKind = "drifter" | "bulwark" | "spitter" | "herald" | "siphon";

export interface Atlas {
  base: Texture;
  drifter: EnemyTextures;
  dart: EnemyTextures;
  bulwark: EnemyTextures;
  boss: EnemyTextures;
  spitter: EnemyTextures;
  cluster: EnemyTextures;
  shard: EnemyTextures;
  herald: EnemyTextures;
  blinker: EnemyTextures;
  burster: EnemyTextures;
  siphon: EnemyTextures;
  sunderer: EnemyTextures;
  sundererCore: Texture;
  /** Turns against the boss hull. */
  bossCore: Texture;
  matriarch: EnemyTextures;
  matriarchCore: Texture;
  ships: Record<ShipId, Texture>;
  /** Each drifter, bulwark, herald and siphon without its moving part, a spitter without its jaws. */
  shells: Record<PartKind, EnemyTextures>;
  /** The moving parts, drawn over the shells; the spitter's is one jaw, mirrored for the other. */
  parts: Record<PartKind, EnemyTextures>;
  halo: Texture;
  gem: Texture;
  gemBig: Texture;
  shot: Texture;
  shotIce: Texture;
  pickups: Record<PickupKind, Texture>;
  /** White; tinted per pickup. */
  pickupRing: Texture;
  glow: Texture;
  arrow: Texture;
  blade: Texture;
  /** Maelstrom's blade. */
  stormBlade: Texture;
  /** Grinder's saw tooth. */
  grinderBlade: Texture;
  spark: Texture;
  line: Texture;
  solid: Texture;
  /** 0 to 9 and then '!', white with a dark outline so they read over anything. */
  digits: Texture[];
  disc: Texture;
  /** An elite's reward, lying on the ground. */
  /** By size: bronze, silver, gold. */
  chests: Texture[];
}

type Ctx = CanvasRenderingContext2D;
type Path = (ctx: Ctx, r: number) => void;

const WIDTH = 2048;
const HEIGHT = 3072;
const PAD = 4;

function polygon(ctx: Ctx, points: readonly number[], r: number): void {
  ctx.beginPath();
  for (let i = 0; i < points.length; i += 2) {
    const x = points[i] * r;
    const y = points[i + 1] * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function regular(sides: number, inner = 1, turn = 0): number[] {
  const points: number[] = [];
  const n = inner === 1 ? sides : sides * 2;
  for (let i = 0; i < n; i++) {
    const a = turn + (i / n) * Math.PI * 2;
    const d = inner !== 1 && i % 2 === 1 ? inner : 1;
    points.push(Math.cos(a) * d, Math.sin(a) * d);
  }
  return points;
}

function glowShape(ctx: Ctx, path: Path, r: number, stroke: string, fill: string, width: number): void {
  path(ctx, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineJoin = "round";
  ctx.lineWidth = width;
  ctx.strokeStyle = stroke;
  ctx.shadowColor = stroke;
  ctx.shadowBlur = r * 0.45;
  ctx.stroke();
  ctx.stroke();
  ctx.shadowBlur = 0;
}

function dot(ctx: Ctx, r: number, color: string): void {
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

export function createAtlas(): Atlas {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");

  const source = new CanvasSource({ resource: canvas, scaleMode: "linear" });
  let shelfX = PAD;
  let shelfY = PAD;
  let shelfH = 0;

  /** Shelf packer; draw() gets the origin at the centre of the cell. */
  function bake(w: number, h: number, draw: (ctx: Ctx) => void): Texture {
    if (shelfX + w + PAD > WIDTH) {
      shelfX = PAD;
      shelfY += shelfH + PAD;
      shelfH = 0;
    }
    if (shelfY + h + PAD > HEIGHT) throw new Error("texture atlas full");
    const x = shelfX;
    const y = shelfY;
    shelfX += w + PAD;
    shelfH = Math.max(shelfH, h);
    ctx!.save();
    ctx!.beginPath();
    ctx!.rect(x, y, w, h);
    ctx!.clip();
    ctx!.translate(x + w / 2, y + h / 2);
    draw(ctx!);
    ctx!.restore();
    return new Texture({ source, frame: new Rectangle(x, y, w, h) });
  }

  function enemy(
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

  function strokePath(c: Ctx, points: readonly number[], r: number, color: string, width: number): void {
    polygon(c, points, r);
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  }

  /** A moving part in the four states of an enemy; `fill` is its dark body colour. */
  function part(color: string, dark: string, draw: (ctx: Ctx, color: string, fill: string) => void): EnemyTextures {
    const make = (stroke: string, fill: string): Texture => bake(96, 96, (c) => draw(c, stroke, fill));
    return {
      normal: make(color, dark),
      flash: make("#ffffff", "#ffe9d6"),
      soft: make("#ffd9bd", dark),
      ice: make("#d6f6ff", "#0d2c4a"),
    };
  }

  const shells = {} as Record<PartKind, EnemyTextures>;
  const parts = {} as Record<PartKind, EnemyTextures>;
  /** Bakes a kind whose inner detail moves: whole, without the part, and the part alone. */
  function jointed(
    kind: PartKind,
    path: Path,
    color: string,
    dark: string,
    still: (ctx: Ctx, color: string) => void,
    moving: (ctx: Ctx, color: string) => void,
  ): EnemyTextures {
    shells[kind] = enemy(96, BASE.enemy, path, color, dark, still);
    parts[kind] = part(color, dark, moving);
    return enemy(96, BASE.enemy, path, color, dark, (c, inner) => {
      still(c, inner);
      moving(c, inner);
    });
  }
  const nothing = (): void => {};

  const bossPoints = regular(12, 0.7);
  const boss = enemy(
    336,
    BASE.boss,
    (c, r) => polygon(c, bossPoints, r),
    "#ff2d5e",
    "#2a0614",
    (c, color) => {
      strokePath(c, regular(24), BASE.boss * 0.6, color, 5);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        c.save();
        c.translate(Math.cos(a) * BASE.boss * 0.8, Math.sin(a) * BASE.boss * 0.8);
        dot(c, 7, color);
        c.restore();
      }
    },
  );
  const bossCore = bake(160, 160, (c) => {
    const r = BASE.boss * 0.5;
    glowShape(c, (g, rr) => polygon(g, regular(3, 0.45), rr), r, "#ff2d5e", "#4a0a20", 8);
    dot(c, r * 0.3, "#ffb13d");
    dot(c, r * 0.12, "#2a0614");
  });

  const petals = regular(18, 0.82);
  const matriarch = enemy(
    336,
    BASE.boss,
    (c, r) => polygon(c, petals, r),
    "#b44dff",
    "#1c0630",
    (c, color) => {
      strokePath(c, regular(6), BASE.boss * 0.55, color, 6);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        c.save();
        c.translate(Math.cos(a) * BASE.boss * 0.68, Math.sin(a) * BASE.boss * 0.68);
        dot(c, 11, color);
        c.restore();
      }
    },
  );
  const matriarchCore = bake(160, 160, (c) => {
    const r = BASE.boss * 0.45;
    glowShape(c, (g, rr) => polygon(g, regular(5, 0.5), rr), r, "#b44dff", "#30084a", 8);
    dot(c, r * 0.3, "#ff8df0");
    dot(c, r * 0.12, "#1c0630");
  });

  const hex = regular(6);
  const drifter = jointed(
    "drifter",
    (c, r) => polygon(c, hex, r),
    "#ff6a3d",
    "#2b0d08",
    nothing,
    (c, color) => {
      strokePath(c, regular(3), BASE.enemy * 0.62, color, 3.5);
      dot(c, BASE.enemy * 0.2, color);
    },
  );
  // Points along +x so rotation = heading.
  const arrowShape = [1.35, 0, -0.15, 0.45, -1, 0.95, -0.55, 0, -1, -0.95, -0.15, -0.45];
  const dart = enemy(
    112,
    BASE.enemy,
    (c, r) => polygon(c, arrowShape, r),
    "#ffc21f",
    "#2b1d02",
    (c, color) => {
      polygon(c, [0.7, 0, -0.2, 0.18, -0.2, -0.18], BASE.enemy);
      c.fillStyle = color;
      c.fill();
    },
  );
  const slab = [0.6, 1, -0.6, 1, -1, 0.6, -1, -0.6, -0.6, -1, 0.6, -1, 1, -0.6, 1, 0.6];
  const bulwark = jointed(
    "bulwark",
    (c, r) => polygon(c, slab, r),
    "#e8305a",
    "#300a18",
    nothing,
    (c, color) => {
      strokePath(c, regular(4), BASE.enemy * 0.68, color, 5);
      polygon(c, regular(4), BASE.enemy * 0.26);
      c.fillStyle = color;
      c.fill();
    },
  );

  // A crescent with its mouth along +x, so rotation = aim.
  const jaws = [
    1.1, 0.55, 0.35, 1, -0.6, 0.85, -1.05, 0, -0.6, -0.85, 0.35, -1, 1.1, -0.55, 0.25, -0.38, -0.05, 0, 0.25, 0.38,
  ];
  const throat = (c: Ctx, color: string): void => {
    c.save();
    c.translate(-BASE.enemy * 0.5, 0);
    dot(c, BASE.enemy * 0.22, color);
    c.restore();
  };
  const spitter = enemy(96, BASE.enemy, (c, r) => polygon(c, jaws, r), "#e45cff", "#26062e", throat);
  // The crescent with its horns cut off, and one horn to put back on each side.
  const stump = [
    0.5, 0.9, 0.35, 1, -0.6, 0.85, -1.05, 0, -0.6, -0.85, 0.35, -1, 0.5, -0.9, 0.25, -0.38, -0.05, 0, 0.25, 0.38,
  ];
  shells.spitter = enemy(96, BASE.enemy, (c, r) => polygon(c, stump, r), "#e45cff", "#26062e", throat);
  parts.spitter = part("#e45cff", "#26062e", (c, color, fill) =>
    glowShape(c, (g, r) => polygon(g, [0.3, 0.98, 1.1, 0.55, 0.25, 0.38], r), BASE.enemy, color, fill, 4),
  );
  // Three fused cells: what it breaks into.
  const lobes: Path = (c, r) => {
    c.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const x = Math.cos(a) * r * 0.48;
      const y = Math.sin(a) * r * 0.48;
      c.arc(x, y, r * 0.56, a - 1.9, a + 1.9);
    }
    c.closePath();
  };
  const cluster = enemy(96, BASE.enemy, lobes, "#35f0c8", "#052a24", (c, color) => {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      c.save();
      c.translate(Math.cos(a) * BASE.enemy * 0.52, Math.sin(a) * BASE.enemy * 0.52);
      dot(c, BASE.enemy * 0.17, color);
      c.restore();
    }
  });
  const shard = enemy(
    96,
    BASE.enemy,
    (c, r) => polygon(c, regular(3), r * 1.15),
    "#35f0c8",
    "#052a24",
    (c, color) => dot(c, BASE.enemy * 0.22, color),
  );
  const herald = jointed(
    "herald",
    (c, r) => polygon(c, regular(4, 0.38), r * 1.25),
    "#e9f2ff",
    "#1b2236",
    nothing,
    (c, color) => {
      strokePath(c, regular(24), BASE.enemy * 0.34, color, 4);
      dot(c, BASE.enemy * 0.13, color);
    },
  );

  // The Rift. A pinwheel of two offset blades: it looks like it is never quite there.
  const blinker = enemy(
    96,
    BASE.enemy,
    (c, r) => polygon(c, [1.3, 0, 0.2, 0.3, 0, 1.3, -0.3, 0.2, -1.3, 0, -0.2, -0.3, 0, -1.3, 0.3, -0.2], r),
    "#8f7bff",
    "#140c34",
    (c, color) => dot(c, BASE.enemy * 0.2, color),
  );
  // A spiked ball around a hot centre.
  const burster = enemy(
    96,
    BASE.enemy,
    (c, r) => polygon(c, regular(9, 0.68), r * 1.1),
    "#ff4fa0",
    "#330720",
    (c, color) => {
      dot(c, BASE.enemy * 0.3, color);
      dot(c, BASE.enemy * 0.12, "#ffffff");
    },
  );
  // A ring within a triangle of hooks, with three motes circling inside.
  const siphon = jointed(
    "siphon",
    (c, r) => polygon(c, regular(3, 0.56), r * 1.2),
    "#4d7dff",
    "#08123a",
    (c, color) => strokePath(c, regular(24), BASE.enemy * 0.42, color, 4),
    (c, color) => {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        c.save();
        c.translate(Math.cos(a) * BASE.enemy * 0.21, Math.sin(a) * BASE.enemy * 0.21);
        dot(c, BASE.enemy * 0.11, color);
        c.restore();
      }
    },
  );
  // A broken crown of long shards.
  const crown = [
    1, 0, 0.42, 0.18, 0.66, 0.66, 0.16, 0.5, 0, 1, -0.3, 0.42, -0.8, 0.6, -0.55, 0.1, -1, -0.1, -0.48, -0.3, -0.66,
    -0.74, -0.14, -0.5, 0.12, -1, 0.28, -0.44, 0.78, -0.58, 0.52, -0.16,
  ];
  const sunderer = enemy(
    336,
    BASE.boss,
    (c, r) => polygon(c, crown, r),
    "#2affc8",
    "#04241e",
    (c, color) => strokePath(c, regular(8), BASE.boss * 0.42, color, 6),
  );
  const sundererCore = bake(160, 160, (c) => {
    const r = BASE.boss * 0.42;
    glowShape(c, (g, rr) => polygon(g, regular(4, 0.3), rr), r, "#2affc8", "#0a4034", 8);
    dot(c, r * 0.3, "#eafff9");
    dot(c, r * 0.12, "#04241e");
  });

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
  };

  const halo = bake(160, 160, (c) => {
    const g = c.createRadialGradient(0, 0, 20, 0, 0, 80);
    g.addColorStop(0, "rgba(90,230,255,0.45)");
    g.addColorStop(1, "rgba(90,230,255,0)");
    c.fillStyle = g;
    c.fillRect(-80, -80, 160, 160);
  });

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
  const fillPoly = (c: Ctx, points: readonly number[], r: number, color: string): void => {
    polygon(c, points, r);
    c.fillStyle = color;
    c.fill();
  };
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

  const digits = Array.from("0123456789!/", (glyph) =>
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

  source.update();
  return {
    base: new Texture({ source }),
    drifter,
    dart,
    bulwark,
    boss,
    spitter,
    cluster,
    shard,
    herald,
    blinker,
    burster,
    siphon,
    sunderer,
    sundererCore,
    bossCore,
    matriarch,
    matriarchCore,
    ships,
    shells,
    parts,
    halo,
    gem,
    gemBig,
    shot,
    shotIce,
    pickups,
    pickupRing,
    glow,
    arrow,
    blade,
    stormBlade,
    grinderBlade,
    spark,
    line,
    solid,
    digits,
    disc,
    chests,
  };
}
