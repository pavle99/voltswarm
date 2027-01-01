import { CanvasSource, Texture } from "pixi.js";

import type { ShipId } from "../../sim/meta/meta.ts";
import type { PickupKind } from "../../sim/types.ts";
import { createBaker, type EnemyTextures, type PartKind } from "./bake.ts";
import { bakeBosses } from "./boss-textures.ts";
import { bakeCoat } from "./coat-texture.ts";
import { bakeCrack } from "./crack-texture.ts";
import { bakeDrones } from "./drone-textures.ts";
import { bakeEffects } from "./effect-textures.ts";
import { bakeEnemies, bakeSunderer } from "./enemy-textures.ts";
import { bakeFoundry } from "./foundry-textures.ts";
import { bakeHarpoons } from "./harpoon-textures.ts";
import { bakeChests, bakeItems } from "./item-textures.ts";
import { bakeKin } from "./kin-textures.ts";
import { BASE } from "./metrics.ts";
import { bakeMines } from "./mine-textures.ts";
import { bakeMythics } from "./mythic-textures.ts";
import { bakeReaver } from "./reaver-textures.ts";
import { bakeShips } from "./ship-textures.ts";
import { bakeTurbine } from "./turbine-textures.ts";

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
  dynamo: EnemyTextures;
  pylon: EnemyTextures;
  stoker: EnemyTextures;
  writher: EnemyTextures;
  skitter: EnemyTextures;
  burrower: EnemyTextures;
  roller: EnemyTextures;
  piston: EnemyTextures;
  anvil: EnemyTextures;
  turbine: EnemyTextures;
  turbineCore: Texture;
  /** White over dark, tinted per stage; and the saw it throws. */
  reaver: EnemyTextures;
  reaverSaw: Texture;
  /** Turns against the boss hull. */
  bossCore: Texture;
  matriarch: EnemyTextures;
  matriarchCore: Texture;
  ships: Record<ShipId, Texture>;
  /** Each jointed kind without its moving part, a spitter without its jaws. */
  shells: Record<PartKind, EnemyTextures>;
  /** The moving parts, drawn over the shells; the spitter's is one jaw, mirrored for the other. */
  parts: Record<PartKind, EnemyTextures>;
  halo: Texture;
  gem: Texture;
  gemBig: Texture;
  /** By what Luck multiplied the gem's XP. */
  luckyGems: Record<2 | 3 | 5, Texture>;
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
  mines: ReturnType<typeof bakeMines>;
  drones: ReturnType<typeof bakeDrones>;
  harpoons: ReturnType<typeof bakeHarpoons>;
  mythics: ReturnType<typeof bakeMythics>;
  crack: Texture;
  /** The shell Shielded puts on an enemy. */
  coat: Texture;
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

const WIDTH = 2048;
const HEIGHT = 3584;

export function createAtlas(): Atlas {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");

  const source = new CanvasSource({ resource: canvas, scaleMode: "linear" });
  const bake = createBaker(ctx, source, WIDTH, HEIGHT);

  // The order of these calls decides where each texture lands in the atlas.
  const bosses = bakeBosses(bake);
  const enemies = bakeEnemies(bake);
  const rift = bakeSunderer(bake);
  const foundry = bakeFoundry(bake);
  const turbine = bakeTurbine(bake);
  const player = bakeShips(bake);
  const items = bakeItems(bake);
  const effects = bakeEffects(bake, source);
  const chests = bakeChests(bake);
  const weapons = { mines: bakeMines(bake), drones: bakeDrones(bake), harpoons: bakeHarpoons(bake) };

  const mythics = bakeMythics(bake);
  const reaver = bakeReaver(bake);
  const kin = bakeKin(bake);
  const crack = bakeCrack(bake, BASE.enemy);
  const coat = bakeCoat(bake, BASE.enemy);

  source.update();
  return {
    base: new Texture({ source }),
    ...bosses,
    ...enemies,
    ...rift,
    ...foundry.kinds,
    ...kin.kinds,
    shells: { ...enemies.shells, ...foundry.shells, ...kin.shells },
    parts: { ...enemies.parts, ...foundry.parts, ...kin.parts },
    ...turbine,
    ...player,
    ...items,
    ...effects,
    chests,
    ...weapons,
    ...reaver,
    mythics,
    crack,
    coat,
  };
}
