import type { Renderer } from "../render/renderer/renderer.ts";
import { DT } from "../sim/constants.ts";
import type { World } from "../sim/types.ts";
import type { Ui } from "../ui/types.ts";

/** Frame rate and timings for the F3 overlay. */
export class Meter {
  private debug = false;
  private frames = 0;
  private fpsTime = 0;
  private worstFrame = 0;
  private simMs = 0;
  private drawMs = 0;

  toggle(ui: Ui): void {
    this.debug = !this.debug;
    if (!this.debug) ui.setDebug(null);
  }

  sim(ms: number): void {
    this.simMs += (ms - this.simMs) * 0.05;
  }

  draw(ms: number): void {
    this.drawMs += (ms - this.drawMs) * 0.05;
  }

  frame(frameDt: number, world: World, renderer: Renderer, ui: Ui): void {
    this.frames++;
    this.fpsTime += frameDt;
    this.worstFrame = Math.max(this.worstFrame, frameDt);
    if (this.fpsTime < 0.5) return;
    if (this.debug) ui.setDebug(this.report(world, renderer));
    this.frames = 0;
    this.fpsTime = 0;
    this.worstFrame = 0;
  }

  private report(world: World, renderer: Renderer): string {
    return (
      `FPS ${(this.frames / this.fpsTime).toFixed(0)}  worst ${(this.worstFrame * 1000).toFixed(1)} ms\n` +
      `sim ${this.simMs.toFixed(2)} ms / ${(DT * 1000).toFixed(1)} ms tick\n` +
      `draw ${this.drawMs.toFixed(2)} ms cpu  canvas ${renderer.canvasSize()}\n` +
      `enemies ${world.enemies.count}  gems ${world.gems.count}  shots ${world.shots.count}\n` +
      `seed ${world.seed}${world.godMode ? "  GOD MODE" : ""}`
    );
  }
}
