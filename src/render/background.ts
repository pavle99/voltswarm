import { Graphics } from 'pixi.js';
import { ARENA_HALF } from '../sim/constants.ts';

const GRID = 100;

/** Arena floor, grid and border. Built once; only the camera moves it. */
export function createBackground(): Graphics {
  const g = new Graphics();
  g.rect(-ARENA_HALF, -ARENA_HALF, ARENA_HALF * 2, ARENA_HALF * 2).fill(0x080b18);

  for (let v = -ARENA_HALF + GRID; v < ARENA_HALF; v += GRID) {
    g.moveTo(v, -ARENA_HALF).lineTo(v, ARENA_HALF);
    g.moveTo(-ARENA_HALF, v).lineTo(ARENA_HALF, v);
  }
  g.stroke({ width: 2, color: 0x18213f });

  const border = [
    [44, 0.05],
    [24, 0.1],
    [12, 0.3],
    [4, 1],
  ] as const;
  for (const [width, alpha] of border) {
    g.rect(-ARENA_HALF, -ARENA_HALF, ARENA_HALF * 2, ARENA_HALF * 2).stroke({ width, color: 0x8a6bff, alpha });
  }
  return g;
}
