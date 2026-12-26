/** Effects that outlive the frame that started them. */
export const TRAIL_POINTS = 18;
/** Afterimages left by a dash or blink. */
export const GHOSTS = 16;
export const GHOST_LIFE = 0.35;

/** What the ship leaves behind: its trail and its afterimages. */
export class Wake {
  /** Recent player positions, newest at trailHead. */
  readonly trail = new Float32Array(TRAIL_POINTS * 2);
  trailHead = 0;
  trailTimer = 0;
  trailStale = true;
  readonly ghosts = Array.from({ length: GHOSTS }, () => ({ x: 0, y: 0, angle: 0, life: 0, color: 0 }));
  private nextGhost = 0;

  ghost(x: number, y: number, angle: number, life: number, color: number): void {
    const g = this.ghosts[this.nextGhost];
    this.nextGhost = (this.nextGhost + 1) % GHOSTS;
    g.x = x;
    g.y = y;
    g.angle = angle;
    g.life = life;
    g.color = color;
  }

  reset(): void {
    for (const g of this.ghosts) g.life = 0;
    this.trailStale = true;
  }
}

/** The explosions still due after the boss's death. */
export interface Aftershocks {
  left: number;
  /** Seconds until the next one. */
  timer: number;
  x: number;
  y: number;
}
