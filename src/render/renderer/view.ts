/** Distance of the off-screen arrows from the view edge; vertical also clears the HUD. */
const ARROW_INSET_X = 46;
const ARROW_INSET_Y = 74;

/** The position between the previous tick's value and the current one. */
export function lerp(previous: number, current: number, alpha: number): number {
  return previous + (current - previous) * alpha;
}

/** What every part of the renderer reads about the frame: camera, clocks, options and screen effects. */
export class View {
  /** Visible half extents around the camera, for culling. */
  camX = 0;
  camY = 0;
  halfW = 0;
  halfH = 0;
  /** After a blink the camera starts where it was and catches up. */
  lagX = 0;
  lagY = 0;

  shakeEnabled = true;
  flashEnabled = true;
  numbersEnabled = true;
  barsEnabled = true;
  trauma = 0;
  hurt = 0;
  /** Real seconds left of the boss's arrival. */
  intro = 0;
  clock = 0;
  /** Animation times that stand still during stasis. */
  spin = 0;
  drift = 0;
  lastTime = 0;
  /** Real seconds the world has stood still behind a choice or a finished run. */
  still = 0;

  /** The first value with flashing enabled, the second with it disabled. */
  flashed(full: number, reduced: number): number {
    return this.flashEnabled ? full : reduced;
  }

  jolt(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  visible(x: number, y: number, margin: number): boolean {
    return Math.abs(x - this.camX) < this.halfW + margin && Math.abs(y - this.camY) < this.halfH + margin;
  }

  /** Where the line from the view centre to (x, y) crosses the rectangle the arrows sit on. */
  edgePoint(x: number, y: number): { ax: number; ay: number } {
    const dx = x - this.camX;
    const dy = y - this.camY;
    const k = Math.min(
      (this.halfW - ARROW_INSET_X) / Math.max(1e-3, Math.abs(dx)),
      (this.halfH - ARROW_INSET_Y) / Math.max(1e-3, Math.abs(dy)),
      1,
    );
    return { ax: this.camX + dx * k, ay: this.camY + dy * k };
  }
}
