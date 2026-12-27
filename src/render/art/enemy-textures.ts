import { bakeEnemy, bakePart, type Bake, type EnemyTextures, type PartKind } from "./bake.ts";
import { dot, dotRing, glowShape, polygon, regular, strokePath, type Ctx, type Path } from "./draw.ts";
import type { FoundryKind } from "./foundry-textures.ts";
import type { KinPartKind } from "./kin-textures.ts";
import { BASE } from "./metrics.ts";

/** The Foundry and the stages' own breeds bake theirs. */
type RiftOrGrid = Exclude<PartKind, FoundryKind | KinPartKind>;

/** Every ordinary enemy of the Grid and the Rift, with the shells and moving parts of those that have them. */
export function bakeEnemies(bake: Bake) {
  const shells = {} as Record<RiftOrGrid, EnemyTextures>;
  const parts = {} as Record<RiftOrGrid, EnemyTextures>;
  /** Bakes a kind whose inner detail moves: whole, without the part, and the part alone. */
  function jointed(
    kind: RiftOrGrid,
    path: Path,
    color: string,
    dark: string,
    still: (ctx: Ctx, color: string) => void,
    moving: (ctx: Ctx, color: string) => void,
  ): EnemyTextures {
    shells[kind] = bakeEnemy(bake, 96, BASE.enemy, path, color, dark, still);
    parts[kind] = bakePart(bake, color, dark, moving);
    return bakeEnemy(bake, 96, BASE.enemy, path, color, dark, (c, inner) => {
      still(c, inner);
      moving(c, inner);
    });
  }
  const nothing = (): void => {};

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
  const dart = bakeEnemy(
    bake,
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
  const spitter = bakeEnemy(bake, 96, BASE.enemy, (c, r) => polygon(c, jaws, r), "#e45cff", "#26062e", throat);
  // The crescent with its horns cut off, and one horn to put back on each side.
  const stump = [
    0.5, 0.9, 0.35, 1, -0.6, 0.85, -1.05, 0, -0.6, -0.85, 0.35, -1, 0.5, -0.9, 0.25, -0.38, -0.05, 0, 0.25, 0.38,
  ];
  shells.spitter = bakeEnemy(bake, 96, BASE.enemy, (c, r) => polygon(c, stump, r), "#e45cff", "#26062e", throat);
  parts.spitter = bakePart(bake, "#e45cff", "#26062e", (c, color, fill) =>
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
  const cluster = bakeEnemy(bake, 96, BASE.enemy, lobes, "#35f0c8", "#052a24", (c, color) =>
    dotRing(c, 3, BASE.enemy, 0.52, BASE.enemy * 0.17, color),
  );
  const shard = bakeEnemy(
    bake,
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
  const blinker = bakeEnemy(
    bake,
    96,
    BASE.enemy,
    (c, r) => polygon(c, [1.3, 0, 0.2, 0.3, 0, 1.3, -0.3, 0.2, -1.3, 0, -0.2, -0.3, 0, -1.3, 0.3, -0.2], r),
    "#8f7bff",
    "#140c34",
    (c, color) => dot(c, BASE.enemy * 0.2, color),
  );
  // A spiked ball around a hot centre.
  const burster = bakeEnemy(
    bake,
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
      dotRing(c, 3, BASE.enemy, 0.21, BASE.enemy * 0.11, color);
    },
  );

  return { drifter, dart, bulwark, spitter, cluster, shard, herald, blinker, burster, siphon, shells, parts };
}

/** The Rift boss. */
export function bakeSunderer(bake: Bake) {
  // A broken crown of long shards.
  const crown = [
    1, 0, 0.42, 0.18, 0.66, 0.66, 0.16, 0.5, 0, 1, -0.3, 0.42, -0.8, 0.6, -0.55, 0.1, -1, -0.1, -0.48, -0.3, -0.66,
    -0.74, -0.14, -0.5, 0.12, -1, 0.28, -0.44, 0.78, -0.58, 0.52, -0.16,
  ];
  const sunderer = bakeEnemy(
    bake,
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

  return { sunderer, sundererCore };
}
